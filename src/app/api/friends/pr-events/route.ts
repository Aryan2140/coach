import { jsonNoStore, requireAuthUser } from '@/lib/apiHelpers';
import {
  computeFriendE1RM,
  normalizeExerciseKey,
  RECENT_PR_WINDOW_HOURS,
} from '@/lib/friends';
import {
  NOTIFICATION_BADGE_URL,
  NOTIFICATION_ICON_URL,
} from '@/lib/notifications';
import { createAdminClient } from '@/lib/supabase/admin';
import { formatMassString } from '@/lib/units';
import { isWebPushConfigured, sendPushToUserSubscriptions } from '@/lib/webPushServer';
import type {
  FriendPrEvent,
  FriendSettings,
  Friendship,
  NotificationPreferences,
  Profile,
  UserPreferences,
} from '@/types/database';

export async function POST(request: Request) {
  try {
    const auth = await requireAuthUser('Please sign in to record PR events.');
    if (!auth.ok) return auth.response;
    const { user, supabase } = auth;
    const db = createAdminClient() ?? supabase;

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonNoStore({ error: 'Invalid request body.' }, { status: 400 });
    }
    const obj = body as Record<string, unknown>;

    const exerciseId = typeof obj.exerciseId === 'string' && obj.exerciseId.trim() ? obj.exerciseId.trim() : null;
    const exerciseName = typeof obj.exerciseName === 'string' ? obj.exerciseName.trim().slice(0, 100) : '';
    const weightKg = Number(obj.weightKg);
    const reps = Math.round(Number(obj.reps));

    if (!exerciseName || !Number.isFinite(weightKg) || weightKg <= 0 || !Number.isFinite(reps) || reps < 1 || reps > 200) {
      return jsonNoStore({ error: 'Valid exerciseName, weightKg, and reps are required.' }, { status: 400 });
    }

    const exerciseKey = normalizeExerciseKey(exerciseName);
    const e1rmKg = computeFriendE1RM(weightKg, reps);
    if (!exerciseKey || e1rmKg <= 0) {
      return jsonNoStore({ error: 'Invalid lift metrics.' }, { status: 400 });
    }

    // Check user's own show_prs setting
    const { data: mySettings } = await db
      .from('friend_settings')
      .select('show_prs')
      .eq('user_id', user.id)
      .maybeSingle<Pick<FriendSettings, 'show_prs'>>();

    if (mySettings && mySettings.show_prs === false) {
      return jsonNoStore({ ok: true, skipped: 'sharing_disabled' }, { status: 200 });
    }

    // Check accepted friends to see if this set beats a friend's recent PR (within 48h)
    const { data: friendships } = await db
      .from('friendships')
      .select('requester_id, addressee_id')
      .eq('status', 'accepted')
      .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`);

    const friendIds = ((friendships as Array<Pick<Friendship, 'requester_id' | 'addressee_id'>> | null) ?? []).map(
      (f) => (f.requester_id === user.id ? f.addressee_id : f.requester_id)
    );

    let beatsUserId: string | null = null;
    let beatsEventId: string | null = null;
    let previousE1rmKg: number | null = null;
    let beatenUsername: string | null = null;

    if (friendIds.length > 0) {
      const recentCutoffIso = new Date(
        Date.now() - RECENT_PR_WINDOW_HOURS * 3_600_000
      ).toISOString();

      const { data: recentFriendPrs } = await db
        .from('friend_pr_events')
        .select('*')
        .in('user_id', friendIds)
        .eq('exercise_key', exerciseKey)
        .gte('created_at', recentCutoffIso)
        .order('e1rm_kg', { ascending: false })
        .limit(10);

      const candidates = (recentFriendPrs as FriendPrEvent[] | null) ?? [];
      // Pick highest friend PR that this set actually beats
      const beaten = candidates.find(
        (ev) =>
          e1rmKg > Number(ev.e1rm_kg) + 0.05 ||
          (weightKg > Number(ev.weight_kg) && reps >= Number(ev.reps)) ||
          (Math.abs(weightKg - Number(ev.weight_kg)) < 0.01 && reps > Number(ev.reps))
      );

      if (beaten) {
        beatsUserId = beaten.user_id;
        beatsEventId = beaten.id;
        previousE1rmKg = Number(beaten.e1rm_kg);
      }
    }

    // Avoid duplicate spam if the exact same or stronger PR event was already logged in the last 30 mins
    const recentSelfCutoff = new Date(Date.now() - 30 * 60_000).toISOString();
    const { data: recentSelf } = await db
      .from('friend_pr_events')
      .select('id, e1rm_kg')
      .eq('user_id', user.id)
      .eq('exercise_key', exerciseKey)
      .gte('created_at', recentSelfCutoff)
      .order('e1rm_kg', { ascending: false })
      .limit(1);

    const latestSelf = ((recentSelf as Array<{ id: string; e1rm_kg: number }> | null) ?? [])[0];
    if (latestSelf && Number(latestSelf.e1rm_kg) >= e1rmKg - 0.05) {
      return jsonNoStore({ ok: true, skipped: 'duplicate_recent_pr' }, { status: 200 });
    }

    const { data: inserted, error: insertErr } = await db
      .from('friend_pr_events')
      .insert({
        user_id: user.id,
        exercise_id: exerciseId,
        exercise_name: exerciseName,
        exercise_key: exerciseKey,
        weight_kg: weightKg,
        reps,
        e1rm_kg: e1rmKg,
        beats_user_id: beatsUserId,
        beats_event_id: beatsEventId,
        previous_e1rm_kg: previousE1rmKg,
      })
      .select('*')
      .single<FriendPrEvent>();

    if (insertErr) {
      console.error('[api/friends/pr-events POST] insert error:', insertErr.message);
      return jsonNoStore({ error: 'Failed to save PR event.' }, { status: 500 });
    }

    // If the user beat a friend's recent PR, optionally send a short playful push alert to that friend
    if (beatsUserId) {
      const [
        myProfRes,
        friendProfRes,
        friendSettingsRes,
        friendNotifRes,
        friendUserPrefsRes,
        friendMuteRes,
      ] = await Promise.all([
        db
          .from('profiles')
          .select('username')
          .eq('id', user.id)
          .maybeSingle<Pick<Profile, 'username'>>(),
        db
          .from('profiles')
          .select('username')
          .eq('id', beatsUserId)
          .maybeSingle<Pick<Profile, 'username'>>(),
        db
          .from('friend_settings')
          .select('pr_beat_alerts_enabled')
          .eq('user_id', beatsUserId)
          .maybeSingle<Pick<FriendSettings, 'pr_beat_alerts_enabled'>>(),
        db
          .from('notification_preferences')
          .select('enabled')
          .eq('user_id', beatsUserId)
          .maybeSingle<Pick<NotificationPreferences, 'enabled'>>(),
        db
          .from('user_preferences')
          .select('show_kg, show_lbs, primary_mass_unit')
          .eq('user_id', beatsUserId)
          .maybeSingle<Pick<UserPreferences, 'show_kg' | 'show_lbs' | 'primary_mass_unit'>>(),
        db
          .from('friend_mutes')
          .select('muted_user_id')
          .eq('user_id', beatsUserId)
          .eq('muted_user_id', user.id)
          .maybeSingle<{ muted_user_id: string }>(),
      ]);

      beatenUsername = friendProfRes.data?.username ?? null;
      const myUsername = myProfRes.data?.username ?? 'A friend';
      const isMutedByFriend = Boolean(friendMuteRes.data);
      const friendAllowsAlert =
        !isMutedByFriend &&
        (friendSettingsRes.data?.pr_beat_alerts_enabled ?? true) &&
        Boolean(friendNotifRes.data?.enabled);

      if (friendAllowsAlert && isWebPushConfigured()) {
        const unitPrefs = friendUserPrefsRes.data ?? {
          show_kg: true,
          show_lbs: false,
          primary_mass_unit: 'kg' as const,
        };
        const setStr = `${formatMassString(weightKg, unitPrefs, 1)} x ${reps}`;
        await sendPushToUserSubscriptions({
          supabase: db,
          userId: beatsUserId,
          notificationType: 'friend_pr_beat',
          eventKey: `friend_pr_beat:${inserted.id}`,
          payload: {
            title: `${exerciseName} PR Taken`,
            body: `@${myUsername} just hit ${setStr}. Your move.`,
            url: '/workout',
            tag: `coach-pr-${exerciseKey.slice(0, 18)}`,
            type: 'friend_pr_beat',
            icon: NOTIFICATION_ICON_URL,
            badge: NOTIFICATION_BADGE_URL,
            renotify: true,
          },
        }).catch((pushErr) => {
          console.error('[api/friends/pr-events POST] push error:', pushErr);
        });
      }
    }

    return jsonNoStore(
      {
        ok: true,
        event: inserted,
        beatFriend: beatsUserId
          ? { userId: beatsUserId, username: beatenUsername }
          : null,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('[api/friends/pr-events POST]', err);
    return jsonNoStore({ error: 'Failed to record PR event.' }, { status: 500 });
  }
}
