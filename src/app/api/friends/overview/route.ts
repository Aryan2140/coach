import { jsonNoStore, requireAuthUser } from '@/lib/apiHelpers';
import {
  computeCrownHistoryMap,
  computeFriendE1RM,
  getMondayWeekStartIso,
  isWithinRecentPrWindow,
  normalizeExerciseKey,
  normalizeFriendSettings,
  RECENT_PR_WINDOW_HOURS,
  type AcceptedFriendView,
  type FriendChallengeView,
  type FriendExerciseStat,
  type FriendPrFeedItem,
  type FriendPublicProfile,
  type FriendRequestView,
  type FriendsOverviewPayload,
  type FriendTodayMealLogItem,
  type FriendTodayWorkoutItem,
} from '@/lib/friends';
import { createAdminClient } from '@/lib/supabase/admin';
import type {
  FriendChallenge,
  FriendPrEvent,
  FriendReaction,
  FriendReactionEmoji,
  FriendSettings,
  Friendship,
  Profile,
} from '@/types/database';

interface RawSetRow {
  user_id: string;
  weight_kg: number;
  reps: number;
  logged_at: string;
  is_warmup: boolean;
  exercises: { id: string; name: string } | { id: string; name: string }[] | null;
}

interface RawWorkoutLogRow {
  id: string;
  user_id: string;
  started_at: string;
  splits: { name: string } | { name: string }[] | null;
}

interface RawBodyweightRow {
  user_id: string;
  weight_kg: number;
  logged_date: string;
}

interface RawCardioRow {
  user_id: string;
  duration_seconds: number;
  logged_date: string;
}

interface RawNutritionLogRow {
  id: string;
  user_id: string;
  label: string;
  energy_kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  logged_at: string;
  logged_date: string;
}

function emptyReactions(): Record<FriendReactionEmoji, number> {
  return { fire: 0, muscle: 0, bolt: 0 };
}

function firstRelation<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

function toPublicProfile(p: Pick<Profile, 'id' | 'username' | 'display_name'> | undefined, fallbackId: string): FriendPublicProfile {
  return {
    id: p?.id ?? fallbackId,
    username: p?.username ?? 'athlete',
    displayName: p?.display_name?.trim() || p?.username || 'Athlete',
  };
}

export async function GET() {
  try {
    const auth = await requireAuthUser('Please sign in to view Friends.');
    if (!auth.ok) return auth.response;
    const { user, supabase } = auth;
    const db = createAdminClient() ?? supabase;

    // 1. Load current user's profile, settings, friendships, and private mute list
    const [myProfileRes, mySettingsRes, friendshipsRes, mutesRes] = await Promise.all([
      db
        .from('profiles')
        .select('id, username, display_name')
        .eq('id', user.id)
        .maybeSingle<Pick<Profile, 'id' | 'username' | 'display_name'>>(),
      db
        .from('friend_settings')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle<FriendSettings>(),
      db
        .from('friendships')
        .select('*')
        .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)
        .order('created_at', { ascending: false }),
      db
        .from('friend_mutes')
        .select('muted_user_id')
        .eq('user_id', user.id),
    ]);

    if (friendshipsRes.error) {
      console.error('[api/friends/overview] friendships error:', friendshipsRes.error.message);
      return jsonNoStore({ error: 'Failed to load friends.' }, { status: 500 });
    }

    const me = toPublicProfile(myProfileRes.data ?? undefined, user.id);
    const settings = normalizeFriendSettings(mySettingsRes.data, user.id);
    const friendships = (friendshipsRes.data as Friendship[] | null) ?? [];
    const mutedSet = new Set<string>(
      ((mutesRes.data as Array<{ muted_user_id: string }> | null) ?? []).map((r) => r.muted_user_id)
    );

    const relatedUserIds = new Set<string>([user.id]);
    const acceptedFriendIds: string[] = [];

    for (const f of friendships) {
      const otherId = f.requester_id === user.id ? f.addressee_id : f.requester_id;
      relatedUserIds.add(otherId);
      if (f.status === 'accepted') {
        acceptedFriendIds.push(otherId);
      }
    }

    const allUserIds = Array.from(relatedUserIds);
    const [profilesRes, friendSettingsRes] = await Promise.all([
      db
        .from('profiles')
        .select('id, username, display_name')
        .in('id', allUserIds),
      allUserIds.length > 0
        ? db.from('friend_settings').select('*').in('user_id', allUserIds)
        : Promise.resolve({ data: [] as FriendSettings[], error: null }),
    ]);

    const profileMap = new Map<string, FriendPublicProfile>();
    for (const row of (profilesRes.data as Array<Pick<Profile, 'id' | 'username' | 'display_name'>> | null) ?? []) {
      profileMap.set(row.id, toPublicProfile(row, row.id));
    }

    const settingsMap = new Map<string, FriendSettings>();
    for (const uid of allUserIds) {
      settingsMap.set(uid, normalizeFriendSettings(null, uid));
    }
    for (const row of (friendSettingsRes.data as FriendSettings[] | null) ?? []) {
      settingsMap.set(row.user_id, normalizeFriendSettings(row, row.user_id));
    }
    settingsMap.set(user.id, settings);

    const friends: AcceptedFriendView[] = [];
    const incomingRequests: FriendRequestView[] = [];
    const outgoingRequests: FriendRequestView[] = [];

    for (const f of friendships) {
      if (f.status === 'blocked') continue;
      const otherId = f.requester_id === user.id ? f.addressee_id : f.requester_id;
      const otherProfile = profileMap.get(otherId) ?? toPublicProfile(undefined, otherId);
      const otherSettings = settingsMap.get(otherId) ?? normalizeFriendSettings(null, otherId);

      if (f.status === 'accepted') {
        friends.push({
          friendshipId: f.id,
          user: otherProfile,
          sharesPrs: otherSettings.show_prs,
          sharesCardio: otherSettings.show_cardio,
          sharesBodyweight: otherSettings.show_bodyweight,
          sharesWorkouts: otherSettings.show_workout_completions,
          sharesSplits: otherSettings.show_splits,
          sharesDiet: otherSettings.show_diet,
          sharesFoodLogs: otherSettings.share_food_logs,
          allowReactions: otherSettings.allow_reactions,
          isMuted: mutedSet.has(otherId),
        });
      } else if (f.status === 'pending') {
        if (f.addressee_id === user.id) {
          incomingRequests.push({
            friendshipId: f.id,
            user: otherProfile,
            createdAt: f.created_at,
          });
        } else {
          outgoingRequests.push({
            friendshipId: f.id,
            user: otherProfile,
            createdAt: f.created_at,
          });
        }
      }
    }

    // Users whose PRs / bodyweight / workouts / cardio / food can be aggregated
    const prAllowedUserIds = [
      user.id,
      ...acceptedFriendIds.filter((id) => settingsMap.get(id)?.show_prs !== false),
    ];
    const bwAllowedUserIds = [
      user.id,
      ...acceptedFriendIds.filter((id) => settingsMap.get(id)?.show_bodyweight === true),
    ];
    const workoutAllowedFriendIds = acceptedFriendIds.filter(
      (id) => settingsMap.get(id)?.show_workout_completions !== false
    );
    const foodAllowedFriendIds =
      settings.home_friends_widget_enabled && settings.view_friend_food_logs
        ? acceptedFriendIds.filter((id) => {
            const fs = settingsMap.get(id);
            return fs?.home_friends_widget_enabled !== false && fs?.share_food_logs === true;
          })
        : [];
    const challengeParticipantIds = [user.id, ...acceptedFriendIds];

    const now = new Date();
    const nowMs = now.getTime();
    const weekStartIso = getMondayWeekStartIso(now);
    const weekStartDateIso = `${weekStartIso}T00:00:00.000Z`;
    const lookback180Iso = new Date(nowMs - 180 * 86_400_000).toISOString();
    const lookback12wMs = nowMs - 84 * 86_400_000;
    const lookback7dIso = new Date(nowMs - 7 * 86_400_000).toISOString();
    const todayCutoffIso = new Date(nowMs - 24 * 3_600_000).toISOString();
    const lookback2dDate = new Date(nowMs - 48 * 3_600_000).toISOString().slice(0, 10);
    const todayUtcDate = now.toISOString().slice(0, 10);

    const [
      setsRes,
      bwRes,
      prEventsRes,
      rivalryEventsRes,
      workoutsRes,
      cardioRes,
      challengesRes,
      reactionsRes,
      nutritionLogsRes,
    ] = await Promise.all([
      db
        .from('set_logs')
        .select('user_id, weight_kg, reps, logged_at, is_warmup, exercises(id, name)')
        .in('user_id', prAllowedUserIds)
        .eq('is_warmup', false)
        .neq('weight_mode', 'plate')
        .gte('logged_at', lookback180Iso)
        .order('logged_at', { ascending: false })
        .limit(3000),
      bwAllowedUserIds.length > 0
        ? db
            .from('bodyweight_logs')
            .select('user_id, weight_kg, logged_date')
            .in('user_id', bwAllowedUserIds)
            .order('logged_date', { ascending: false })
            .limit(200)
        : Promise.resolve({ data: [] as RawBodyweightRow[], error: null }),
      db
        .from('friend_pr_events')
        .select('*')
        .in('user_id', prAllowedUserIds)
        .gte('created_at', lookback7dIso)
        .order('created_at', { ascending: false })
        .limit(80),
      acceptedFriendIds.length > 0
        ? db
            .from('friend_pr_events')
            .select('user_id, beats_user_id, exercise_key')
            .not('beats_user_id', 'is', null)
            .or(`user_id.eq.${user.id},beats_user_id.eq.${user.id}`)
            .order('created_at', { ascending: false })
            .limit(500)
        : Promise.resolve({
            data: [] as Array<Pick<FriendPrEvent, 'user_id' | 'beats_user_id' | 'exercise_key'>>,
            error: null,
          }),
      db
        .from('workout_logs')
        .select('id, user_id, started_at, splits(name)')
        .in('user_id', challengeParticipantIds)
        .gte('started_at', weekStartDateIso)
        .order('started_at', { ascending: false })
        .limit(300),
      db
        .from('cardio_logs')
        .select('user_id, duration_seconds, logged_date')
        .in('user_id', challengeParticipantIds)
        .gte('logged_date', weekStartIso)
        .limit(300),
      db
        .from('friend_challenges')
        .select('*')
        .eq('week_start_iso', weekStartIso)
        .eq('status', 'active')
        .or(`creator_id.eq.${user.id},opponent_id.eq.${user.id}`)
        .order('created_at', { ascending: false }),
      db
        .from('friend_reactions')
        .select('*')
        .or(
          `sender_id.in.(${challengeParticipantIds.join(',')}),recipient_id.in.(${challengeParticipantIds.join(',')})`
        )
        .gte('created_at', lookback7dIso)
        .limit(300),
      foodAllowedFriendIds.length > 0
        ? db
            .from('nutrition_logs')
            .select(
              'id, user_id, label, energy_kcal, protein_g, carbs_g, fat_g, logged_at, logged_date'
            )
            .in('user_id', foodAllowedFriendIds)
            .gte('logged_date', lookback2dDate)
            .gte('logged_at', todayCutoffIso)
            .order('logged_at', { ascending: false })
            .limit(25)
        : Promise.resolve({ data: [] as RawNutritionLogRow[], error: null }),
    ]);

    // Latest bodyweight per allowed user
    const latestBwByUser = new Map<string, number>();
    for (const row of (bwRes.data as RawBodyweightRow[] | null) ?? []) {
      if (!latestBwByUser.has(row.user_id) && Number(row.weight_kg) > 0) {
        latestBwByUser.set(row.user_id, Number(row.weight_kg));
      }
    }

    // Aggregate per-exercise per-user stats for searchable PR leaderboard
    interface UserExAcc {
      exerciseName: string;
      bestWeightKg: number;
      bestReps: number;
      bestE1rmKg: number;
      baseline12wE1rmKg: number | null;
      baselineTs: number;
      recentBestE1rmKg: number;
      lastLoggedAt: string;
    }

    const exerciseNameByKey = new Map<string, string>();
    const accByKeyAndUser = new Map<string, Map<string, UserExAcc>>();
    const workoutSetCountByLog = new Map<string, number>();

    for (const row of (setsRes.data as unknown as RawSetRow[] | null) ?? []) {
      const ex = firstRelation(row.exercises);
      if (!ex?.name) continue;
      const weightKg = Number(row.weight_kg);
      const reps = Number(row.reps);
      const e1rm = computeFriendE1RM(weightKg, reps);
      if (e1rm <= 0) continue;

      const key = normalizeExerciseKey(ex.name);
      if (!key) continue;
      if (!exerciseNameByKey.has(key)) {
        exerciseNameByKey.set(key, ex.name);
      }

      let byUser = accByKeyAndUser.get(key);
      if (!byUser) {
        byUser = new Map();
        accByKeyAndUser.set(key, byUser);
      }

      const ts = new Date(row.logged_at).getTime();
      let acc = byUser.get(row.user_id);
      if (!acc) {
        acc = {
          exerciseName: ex.name,
          bestWeightKg: weightKg,
          bestReps: reps,
          bestE1rmKg: e1rm,
          baseline12wE1rmKg: null,
          baselineTs: Infinity,
          recentBestE1rmKg: 0,
          lastLoggedAt: row.logged_at,
        };
        byUser.set(row.user_id, acc);
      }

      if (e1rm > acc.bestE1rmKg) {
        acc.bestE1rmKg = e1rm;
        acc.bestWeightKg = weightKg;
        acc.bestReps = reps;
      }
      if (row.logged_at > acc.lastLoggedAt) {
        acc.lastLoggedAt = row.logged_at;
      }

      // 12-week progress baseline: earliest logged set inside the last 12 weeks vs recent peak
      if (ts >= lookback12wMs) {
        if (e1rm > acc.recentBestE1rmKg) {
          acc.recentBestE1rmKg = e1rm;
        }
        if (ts < acc.baselineTs) {
          acc.baselineTs = ts;
          acc.baseline12wE1rmKg = e1rm;
        } else if (Math.abs(ts - acc.baselineTs) < 2 * 3_600_000 && (acc.baseline12wE1rmKg ?? 0) < e1rm) {
          acc.baseline12wE1rmKg = e1rm;
        }
      }
    }

    const comparisonsByExerciseKey: Record<string, FriendExerciseStat[]> = {};
    const searchableExercises: FriendsOverviewPayload['searchableExercises'] = [];

    for (const [key, byUser] of accByKeyAndUser.entries()) {
      const stats: FriendExerciseStat[] = [];
      for (const [uid, acc] of byUser.entries()) {
        const prof = profileMap.get(uid) ?? toPublicProfile(undefined, uid);
        const bw = latestBwByUser.get(uid);
        const strengthRatio =
          bw && bw > 20 ? Math.round((acc.bestE1rmKg / bw) * 100) / 100 : null;
        const progress12wPct =
          acc.baseline12wE1rmKg && acc.baseline12wE1rmKg > 0 && acc.recentBestE1rmKg > 0
            ? Math.round(
                ((acc.recentBestE1rmKg - acc.baseline12wE1rmKg) / acc.baseline12wE1rmKg) * 1000
              ) / 10
            : null;

        stats.push({
          userId: uid,
          username: prof.username,
          displayName: prof.displayName,
          isSelf: uid === user.id,
          bestWeightKg: Math.round(acc.bestWeightKg * 100) / 100,
          bestReps: acc.bestReps,
          bestE1rmKg: Math.round(acc.bestE1rmKg * 10) / 10,
          progress12wPct,
          strengthRatio,
          lastLoggedAt: acc.lastLoggedAt,
        });
      }

      if (stats.length > 0) {
        comparisonsByExerciseKey[key] = stats;
        searchableExercises.push({
          exerciseKey: key,
          exerciseName: exerciseNameByKey.get(key) ?? key,
          participantCount: stats.length,
        });
      }
    }

    searchableExercises.sort((a, b) => {
      if (b.participantCount !== a.participantCount) {
        return b.participantCount - a.participantCount;
      }
      return a.exerciseName.localeCompare(b.exerciseName);
    });

    // Reactions map by `${targetType}:${targetId}`
    const reactionsByTarget = new Map<
      string,
      { counts: Record<FriendReactionEmoji, number>; myReaction: FriendReactionEmoji | null }
    >();
    for (const rx of (reactionsRes.data as FriendReaction[] | null) ?? []) {
      const k = `${rx.target_type}:${rx.target_id}`;
      let entry = reactionsByTarget.get(k);
      if (!entry) {
        entry = { counts: emptyReactions(), myReaction: null };
        reactionsByTarget.set(k, entry);
      }
      if (rx.emoji === 'fire' || rx.emoji === 'muscle' || rx.emoji === 'bolt') {
        entry.counts[rx.emoji] += 1;
        if (rx.sender_id === user.id) {
          entry.myReaction = rx.emoji;
        }
      }
    }

    // Recent PR events feed
    const rawPrEvents = (prEventsRes.data as FriendPrEvent[] | null) ?? [];
    const recentPrEvents: FriendPrFeedItem[] = rawPrEvents.map((ev) => {
      const prof = profileMap.get(ev.user_id) ?? toPublicProfile(undefined, ev.user_id);
      const beatsProf = ev.beats_user_id ? profileMap.get(ev.beats_user_id) : undefined;
      const rx = reactionsByTarget.get(`pr_event:${ev.id}`);
      const ownerSettings = settingsMap.get(ev.user_id);
      return {
        id: ev.id,
        userId: ev.user_id,
        username: prof.username,
        displayName: prof.displayName,
        isSelf: ev.user_id === user.id,
        exerciseName: ev.exercise_name,
        exerciseKey: ev.exercise_key,
        weightKg: Number(ev.weight_kg),
        reps: Number(ev.reps),
        e1rmKg: Number(ev.e1rm_kg),
        beatsUserId: ev.beats_user_id,
        beatsUsername: beatsProf?.username ?? null,
        previousE1rmKg: ev.previous_e1rm_kg !== null ? Number(ev.previous_e1rm_kg) : null,
        createdAt: ev.created_at,
        isWithin48h: isWithinRecentPrWindow(ev.created_at, nowMs, RECENT_PR_WINDOW_HOURS),
        reactions: rx?.counts ?? emptyReactions(),
        myReaction: rx?.myReaction ?? null,
        allowReactions: ownerSettings?.allow_reactions !== false,
      };
    });

    // Weekly workouts & today's completed workouts
    const workoutRows = (workoutsRes.data as unknown as RawWorkoutLogRow[] | null) ?? [];
    const sessionsThisWeekByUser = new Map<string, number>();
    let userWorkedOutToday = false;
    const todayFriendWorkouts: FriendTodayWorkoutItem[] = [];
    const seenTodayFriend = new Set<string>();

    for (const wl of workoutRows) {
      sessionsThisWeekByUser.set(
        wl.user_id,
        (sessionsThisWeekByUser.get(wl.user_id) ?? 0) + 1
      );
      const isToday = wl.started_at >= todayCutoffIso && wl.started_at.slice(0, 10) === todayUtcDate;
      if (isToday && wl.user_id === user.id) {
        userWorkedOutToday = true;
      }
      if (
        isToday &&
        wl.user_id !== user.id &&
        workoutAllowedFriendIds.includes(wl.user_id) &&
        !seenTodayFriend.has(wl.user_id)
      ) {
        seenTodayFriend.add(wl.user_id);
        const prof = profileMap.get(wl.user_id) ?? toPublicProfile(undefined, wl.user_id);
        const split = firstRelation(wl.splits);
        const rx = reactionsByTarget.get(`workout_log:${wl.id}`);
        const ownerSettings = settingsMap.get(wl.user_id);
        todayFriendWorkouts.push({
          workoutLogId: wl.id,
          userId: wl.user_id,
          username: prof.username,
          displayName: prof.displayName,
          splitName: split?.name || 'a workout',
          startedAt: wl.started_at,
          setCount: workoutSetCountByLog.get(wl.id) ?? 0,
          reactions: rx?.counts ?? emptyReactions(),
          myReaction: rx?.myReaction ?? null,
          allowReactions: ownerSettings?.allow_reactions !== false,
        });
      }
    }

    // Cardio minutes & PRs this week for challenges
    const cardioMinutesThisWeekByUser = new Map<string, number>();
    for (const c of (cardioRes.data as RawCardioRow[] | null) ?? []) {
      const mins = Math.round((Number(c.duration_seconds) || 0) / 60);
      cardioMinutesThisWeekByUser.set(
        c.user_id,
        (cardioMinutesThisWeekByUser.get(c.user_id) ?? 0) + mins
      );
    }

    const prsThisWeekByUser = new Map<string, number>();
    for (const ev of rawPrEvents) {
      if (ev.created_at >= weekStartDateIso) {
        prsThisWeekByUser.set(ev.user_id, (prsThisWeekByUser.get(ev.user_id) ?? 0) + 1);
      }
    }

    const scoreForMetric = (uid: string, metric: FriendChallenge['metric']): number => {
      if (metric === 'sessions') return sessionsThisWeekByUser.get(uid) ?? 0;
      if (metric === 'cardio_minutes') {
        if (uid !== user.id && settingsMap.get(uid)?.show_cardio === false) return 0;
        return cardioMinutesThisWeekByUser.get(uid) ?? 0;
      }
      if (uid !== user.id && settingsMap.get(uid)?.show_prs === false) return 0;
      return prsThisWeekByUser.get(uid) ?? 0;
    };

    const acceptedSet = new Set(acceptedFriendIds);
    const challenges: FriendChallengeView[] = (
      (challengesRes.data as FriendChallenge[] | null) ?? []
    )
      .filter((ch) => {
        const otherId = ch.creator_id === user.id ? ch.opponent_id : ch.creator_id;
        return acceptedSet.has(otherId);
      })
      .map((ch) => {
        const otherId = ch.creator_id === user.id ? ch.opponent_id : ch.creator_id;
        return {
          id: ch.id,
          metric: ch.metric,
          weekStartIso: ch.week_start_iso,
          opponent: profileMap.get(otherId) ?? toPublicProfile(undefined, otherId),
          myScore: scoreForMetric(user.id, ch.metric),
          opponentScore: scoreForMetric(otherId, ch.metric),
        };
      });

    const rivalryAllowedFriendIds = new Set(prAllowedUserIds.filter((id) => id !== user.id));
    const rivalryByExerciseAndFriend = computeCrownHistoryMap(
      (rivalryEventsRes.data as Array<
        Pick<FriendPrEvent, 'user_id' | 'beats_user_id' | 'exercise_key'>
      > | null) ?? [],
      user.id,
      rivalryAllowedFriendIds
    );
    const mutedFriendIds = acceptedFriendIds.filter((id) => mutedSet.has(id));

    if (nutritionLogsRes.error) {
      console.error(
        '[api/friends/overview] nutrition_logs error:',
        nutritionLogsRes.error.message
      );
    }
    const todayFriendMeals: FriendTodayMealLogItem[] = (
      (nutritionLogsRes.data as RawNutritionLogRow[] | null) ?? []
    )
      .slice(0, 10)
      .map((nl) => {
        const prof = profileMap.get(nl.user_id) ?? toPublicProfile(undefined, nl.user_id);
        const rx = reactionsByTarget.get(`nutrition_log:${nl.id}`);
        const ownerSettings = settingsMap.get(nl.user_id);
        return {
          id: nl.id,
          userId: nl.user_id,
          username: prof.username,
          displayName: prof.displayName,
          label: nl.label?.trim() || 'a meal',
          energyKcal: Number(nl.energy_kcal) || 0,
          proteinG: Number(nl.protein_g) || 0,
          carbsG: Number(nl.carbs_g) || 0,
          fatG: Number(nl.fat_g) || 0,
          loggedAt: nl.logged_at,
          reactions: rx?.counts ?? emptyReactions(),
          myReaction: rx?.myReaction ?? null,
          allowReactions: ownerSettings?.allow_reactions !== false,
        };
      });

    const payload: FriendsOverviewPayload = {
      me,
      settings,
      friends,
      incomingRequests,
      outgoingRequests,
      searchableExercises,
      comparisonsByExerciseKey,
      recentPrEvents,
      todayFriendWorkouts,
      todayFriendMeals,
      userWorkedOutToday,
      challenges,
      mutedFriendIds,
      rivalryByExerciseAndFriend,
    };

    return jsonNoStore(payload, { status: 200 });
  } catch (err) {
    console.error('[api/friends/overview GET]', err);
    return jsonNoStore({ error: 'Failed to load friends data.' }, { status: 500 });
  }
}
