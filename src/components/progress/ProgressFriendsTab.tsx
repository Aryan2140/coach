'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  Copy,
  Flame,
  Plus,
  Search,
  Settings,
  Swords,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { FeatureTipBanner } from '@/components/ui/FeatureTipBanner';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { copyTextSafe } from '@/lib/clipboard';
import {
  CHALLENGE_METRIC_LABELS,
  REACTION_EMOJI_DISPLAY,
  sortExerciseComparisonRows,
} from '@/lib/friends';
import { formatMassString } from '@/lib/units';
import { emitFriendsUpdated, useFriendsOverview } from '@/lib/useFriendsOverview';
import type {
  FriendChallengeMetric,
  FriendComparisonMode,
  FriendReactionEmoji,
} from '@/types/database';

const COMPARISON_MODES: Array<{ id: FriendComparisonMode; label: string }> = [
  { id: 'e1rm', label: 'Top e1RM' },
  { id: 'progress_12w', label: '12W Gain %' },
  { id: 'strength_ratio', label: 'Strength / BW' },
];

const REACTION_KEYS: FriendReactionEmoji[] = ['fire', 'muscle', 'bolt'];

const CHALLENGE_METRICS: FriendChallengeMetric[] = [
  'sessions',
  'cardio_minutes',
  'prs',
];

function formatShortAge(iso: string): string {
  const diffMs = Math.max(0, Date.now() - new Date(iso).getTime());
  const hrs = diffMs / 3_600_000;
  if (hrs < 1) return 'Just now';
  if (hrs < 24) return `${Math.round(hrs)}h ago`;
  const days = Math.round(hrs / 24);
  return days === 1 ? 'Yesterday' : `${days}d ago`;
}

export function ProgressFriendsTab() {
  const { preferences } = usePreferences();
  const { data, loading, error, refresh } = useFriendsOverview(true);

  const [exerciseQuery, setExerciseQuery] = useState('');
  const [selectedExerciseKey, setSelectedExerciseKey] = useState<string>('');
  const [modeOverride, setModeOverride] = useState<FriendComparisonMode | null>(null);

  // Quick Add Friend modal
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [handleInput, setHandleInput] = useState('');
  const [requestBusy, setRequestBusy] = useState(false);
  const [requestFeedback, setRequestFeedback] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [copiedHandle, setCopiedHandle] = useState(false);

  // Weekly Challenge modal
  const [challengeModalOpen, setChallengeModalOpen] = useState(false);
  const [challengeFriendId, setChallengeFriendId] = useState('');
  const [challengeMetric, setChallengeMetric] =
    useState<FriendChallengeMetric>('sessions');
  const [challengeBusy, setChallengeBusy] = useState(false);
  const [challengeError, setChallengeError] = useState<string | null>(null);

  const [reactingId, setReactingId] = useState<string | null>(null);

  const comparisonMode: FriendComparisonMode =
    modeOverride ?? data?.settings.default_comparison_mode ?? 'e1rm';

  const unitPrefs = useMemo(
    () => ({
      show_kg: preferences.show_kg,
      show_lbs: preferences.show_lbs,
      primary_mass_unit: preferences.primary_mass_unit,
    }),
    [preferences.show_kg, preferences.show_lbs, preferences.primary_mass_unit]
  );

  const searchableExercises = useMemo(
    () => data?.searchableExercises ?? [],
    [data]
  );

  const filteredExercises = useMemo(() => {
    const q = exerciseQuery.trim().toLowerCase();
    if (!q) return searchableExercises.slice(0, 8);
    return searchableExercises
      .filter((ex) => ex.exerciseName.toLowerCase().includes(q))
      .slice(0, 10);
  }, [searchableExercises, exerciseQuery]);

  const activeExerciseKey = useMemo(() => {
    if (
      selectedExerciseKey &&
      data?.comparisonsByExerciseKey[selectedExerciseKey]
    ) {
      return selectedExerciseKey;
    }
    return searchableExercises[0]?.exerciseKey ?? '';
  }, [selectedExerciseKey, data, searchableExercises]);

  const activeExerciseName = useMemo(() => {
    return (
      searchableExercises.find((e) => e.exerciseKey === activeExerciseKey)
        ?.exerciseName ?? ''
    );
  }, [searchableExercises, activeExerciseKey]);

  const rankedRows = useMemo(() => {
    if (!data || !activeExerciseKey) return [];
    const rows = data.comparisonsByExerciseKey[activeExerciseKey] ?? [];
    return sortExerciseComparisonRows(rows, comparisonMode);
  }, [data, activeExerciseKey, comparisonMode]);

  const handleSendRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = handleInput.trim();
    if (!cleaned) return;
    setRequestBusy(true);
    setRequestFeedback(null);
    try {
      const res = await fetch('/api/friends/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: cleaned }),
      });
      const json = (await res.json().catch(() => null)) as {
        error?: string;
        message?: string;
      } | null;
      if (!res.ok) {
        setRequestFeedback({
          tone: 'err',
          text: json?.error || 'Could not send request.',
        });
        return;
      }
      setHandleInput('');
      setRequestFeedback({
        tone: 'ok',
        text: json?.message || 'Friend request sent.',
      });
      emitFriendsUpdated();
    } catch {
      setRequestFeedback({
        tone: 'err',
        text: 'Network error. Please try again.',
      });
    } finally {
      setRequestBusy(false);
    }
  };

  const handleRespondRequest = async (
    friendshipId: string,
    action: 'accept' | 'decline'
  ) => {
    await fetch('/api/friends/request', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ friendshipId, action }),
    });
    emitFriendsUpdated();
  };

  const handleReact = async (
    targetType: 'pr_event' | 'workout_log',
    targetId: string,
    recipientId: string,
    emoji: FriendReactionEmoji
  ) => {
    setReactingId(`${targetType}:${targetId}:${emoji}`);
    try {
      await fetch('/api/friends/reactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetType, targetId, recipientId, emoji }),
      });
      emitFriendsUpdated();
    } finally {
      setReactingId(null);
    }
  };

  const handleCreateChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    const opponentId = challengeFriendId || data?.friends[0]?.user.id || '';
    if (!opponentId) return;
    setChallengeBusy(true);
    setChallengeError(null);
    try {
      const res = await fetch('/api/friends/challenges', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ opponentId, metric: challengeMetric }),
      });
      const json = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!res.ok) {
        setChallengeError(json?.error || 'Could not create challenge.');
        return;
      }
      setChallengeModalOpen(false);
      emitFriendsUpdated();
    } finally {
      setChallengeBusy(false);
    }
  };

  const handleDeleteChallenge = async (challengeId: string) => {
    await fetch('/api/friends/challenges', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeId }),
    });
    emitFriendsUpdated();
  };

  if (loading && !data) {
    return (
      <div className="space-y-3 animate-pulse">
        <div className="h-12 rounded-2xl bg-surface border border-line" />
        <div className="h-48 rounded-2xl bg-surface border border-line" />
        <div className="h-36 rounded-2xl bg-surface border border-line" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="rounded-2xl bg-surface border border-line p-5 text-center space-y-2.5">
        <p className="text-[13px] font-medium text-ink">{error}</p>
        <button
          type="button"
          onClick={refresh}
          className="h-9 px-4 rounded-xl bg-control border border-line text-[12px] font-semibold text-accent"
        >
          Retry
        </button>
      </div>
    );
  }

  const pendingIncoming = data?.incomingRequests ?? [];
  const friends = data?.friends ?? [];
  const recentPrs = (data?.recentPrEvents ?? []).slice(0, 8);
  const challenges = data?.challenges ?? [];
  const myUsername = data?.me.username ?? 'athlete';

  return (
    <div className="space-y-3" data-testid="progress-friends-tab">
      <FeatureTipBanner tipId="friends" />

      {/* Top Action Row: Squad count + Quick Add Friend + Friends Settings */}
      <div className="rounded-2xl bg-surface border border-line px-3.5 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-accent-tint border border-accent/30 flex items-center justify-center text-accent shrink-0">
            <Users className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-ink truncate">
              {friends.length === 0
                ? 'No friends added yet'
                : `${friends.length} ${friends.length === 1 ? 'Friend' : 'Friends'}`}
            </div>
            <div className="text-[11px] text-muted truncate">
              Your handle: <span className="text-ink font-medium">@{myUsername}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="quick-add-friend-btn"
            onClick={() => {
              setRequestFeedback(null);
              setAddModalOpen(true);
            }}
            className="relative h-9 px-3 rounded-xl bg-accent text-on-accent text-[12px] font-semibold inline-flex items-center gap-1.5 hover:brightness-105 transition-all touch-manipulation"
          >
            <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Friend</span>
            {pendingIncoming.length > 0 && (
              <span className="ml-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-surface text-accent text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                {pendingIncoming.length}
              </span>
            )}
          </button>
          <Link
            href="/settings?section=friends"
            aria-label="Friends settings"
            className="w-9 h-9 rounded-xl bg-control border border-line flex items-center justify-center text-muted hover:text-ink hover:border-line-strong transition-colors"
          >
            <Settings className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* Inline Pending Incoming Requests */}
      {pendingIncoming.length > 0 && (
        <section className="rounded-2xl bg-accent-tint/70 border border-accent/35 p-3.5 space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-accent">
            Friend Requests ({pendingIncoming.length})
          </div>
          <div className="space-y-1.5">
            {pendingIncoming.map((req) => (
              <div
                key={req.friendshipId}
                className="rounded-xl bg-surface border border-line px-3 py-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-ink truncate">
                    {req.user.displayName}
                  </div>
                  <div className="text-[11px] text-muted truncate">
                    @{req.user.username}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleRespondRequest(req.friendshipId, 'decline')}
                    aria-label={`Decline @${req.user.username}`}
                    className="h-8 w-8 rounded-lg bg-control border border-line text-muted hover:text-danger flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRespondRequest(req.friendshipId, 'accept')}
                    aria-label={`Accept @${req.user.username}`}
                    className="h-8 px-3 rounded-lg bg-accent text-on-accent text-[12px] font-semibold inline-flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Accept</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 1. Searchable Exercise Weight Comparison (PR Leaderboard) */}
      <section className="rounded-2xl bg-surface border border-line p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Trophy className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
            <h2 className="text-[14px] font-semibold text-ink truncate">
              Exercise Comparison
            </h2>
          </div>
          {activeExerciseName && (
            <span className="text-[11px] font-medium text-muted truncate max-w-[140px]">
              {activeExerciseName}
            </span>
          )}
        </div>

        {/* Search Exercise Input */}
        <div className="relative">
          <Search
            className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={exerciseQuery}
            onChange={(e) => setExerciseQuery(e.target.value)}
            placeholder="Search any exercise (e.g. Bench Press, Squat)..."
            aria-label="Search exercise to compare"
            className="w-full h-10 pl-8.5 pr-8 rounded-xl bg-control border border-line text-[13px] text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent"
          />
          {exerciseQuery && (
            <button
              type="button"
              onClick={() => setExerciseQuery('')}
              aria-label="Clear exercise search"
              className="w-7 h-7 rounded-lg absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center justify-center text-muted hover:text-ink"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Matching Exercise Chips */}
        {filteredExercises.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {filteredExercises.map((ex) => {
              const selected = ex.exerciseKey === activeExerciseKey;
              return (
                <button
                  key={ex.exerciseKey}
                  type="button"
                  onClick={() => setSelectedExerciseKey(ex.exerciseKey)}
                  className={`h-8 px-2.5 rounded-lg text-[11.5px] shrink-0 transition-colors border ${
                    selected
                      ? 'bg-accent-tint border-accent/45 text-accent font-semibold'
                      : 'bg-control border-line text-muted hover:text-ink font-medium'
                  }`}
                >
                  {ex.exerciseName}
                  {ex.participantCount > 1 ? ` (${ex.participantCount})` : ''}
                </button>
              );
            })}
          </div>
        )}

        {/* Metric Mode Selector */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-control border border-line">
          {COMPARISON_MODES.map((m) => {
            const active = comparisonMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={active}
                onClick={() => setModeOverride(m.id)}
                className={`h-8 rounded-lg text-[11.5px] transition-colors ${
                  active
                    ? 'bg-surface border border-accent/40 text-accent font-semibold'
                    : 'border border-transparent text-muted font-medium hover:text-ink'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        {/* Ranked Comparison Rows */}
        {rankedRows.length === 0 ? (
          <p className="text-[12.5px] text-muted text-center py-4">
            {searchableExercises.length === 0
              ? 'Log sets or add a friend to start comparing lifts.'
              : 'No matching lifts found for that search.'}
          </p>
        ) : (
          <div className="space-y-1.5">
            {rankedRows.map((row, idx) => {
              const primaryValue =
                comparisonMode === 'progress_12w'
                  ? row.progress12wPct !== null
                    ? `${row.progress12wPct >= 0 ? '+' : ''}${row.progress12wPct}%`
                    : 'No 12W data'
                  : comparisonMode === 'strength_ratio'
                  ? row.strengthRatio !== null
                    ? `${row.strengthRatio.toFixed(2)}x BW`
                    : 'BW private'
                  : `${formatMassString(row.bestE1rmKg, unitPrefs, 1)} e1RM`;

              const setLine = `${formatMassString(row.bestWeightKg, unitPrefs, 1)} x ${row.bestReps}`;

              return (
                <div
                  key={row.userId}
                  className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 tabular-nums ${
                    row.isSelf
                      ? 'bg-accent-tint/75 border-accent/40'
                      : 'bg-elevated border-line'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-lg text-[11px] font-bold flex items-center justify-center shrink-0 ${
                        idx === 0
                          ? 'bg-accent text-on-accent'
                          : 'bg-control border border-line text-muted'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[13px] font-semibold text-ink truncate">
                          {row.isSelf ? 'You' : row.displayName}
                        </span>
                        <span className="text-[11px] text-muted truncate">
                          @{row.username}
                        </span>
                      </div>
                      <div className="text-[11px] text-muted">
                        Best set: {setLine}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[13px] font-semibold text-ink">
                      {primaryValue}
                    </div>
                    {comparisonMode === 'e1rm' && row.progress12wPct !== null && (
                      <div
                        className={`text-[10.5px] font-medium ${
                          row.progress12wPct >= 0 ? 'text-positive' : 'text-muted'
                        }`}
                      >
                        {row.progress12wPct >= 0 ? '+' : ''}
                        {row.progress12wPct}% (12W)
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. Weekly Head-to-Head Challenges */}
      <section className="rounded-2xl bg-surface border border-line p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Swords className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
            <div>
              <h2 className="text-[14px] font-semibold text-ink">
                Weekly Challenges
              </h2>
              <p className="text-[11px] text-muted">
                Opt-in 1-metric head-to-head. Resets every Monday.
              </p>
            </div>
          </div>
          {friends.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setChallengeError(null);
                setChallengeFriendId(friends[0]?.user.id ?? '');
                setChallengeModalOpen(true);
              }}
              className="h-8 px-2.5 rounded-lg bg-control border border-line text-[11.5px] font-semibold text-accent hover:border-accent/45 inline-flex items-center gap-1 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Challenge</span>
            </button>
          )}
        </div>

        {challenges.length === 0 ? (
          <p className="text-[12.5px] text-muted py-2">
            {friends.length === 0
              ? 'Add a friend first to start a weekly workout, cardio, or PR battle.'
              : 'No active challenge this week. Start one to race until Sunday night.'}
          </p>
        ) : (
          <div className="space-y-2">
            {challenges.map((ch) => {
              const meta = CHALLENGE_METRIC_LABELS[ch.metric];
              const total = Math.max(1, ch.myScore + ch.opponentScore);
              const myPct = Math.round((ch.myScore / total) * 100);
              const statusText =
                ch.myScore > ch.opponentScore
                  ? 'Leading'
                  : ch.myScore < ch.opponentScore
                  ? 'Trailing'
                  : 'Tied';
              return (
                <div
                  key={ch.id}
                  className="rounded-xl bg-elevated border border-line p-3 space-y-2 tabular-nums"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-semibold text-ink truncate">
                        {meta.label} vs @{ch.opponent.username}
                      </div>
                      <div className="text-[11px] text-muted">
                        You {ch.myScore} vs {ch.opponentScore} {meta.unit} · {statusText}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteChallenge(ch.id)}
                      aria-label={`Leave challenge with @${ch.opponent.username}`}
                      className="w-8 h-8 rounded-lg bg-surface border border-line text-muted hover:text-danger flex items-center justify-center shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="h-2 rounded-full bg-control border border-line overflow-hidden flex">
                    <div
                      className="h-full bg-accent transition-all"
                      style={{ width: `${ch.myScore === 0 && ch.opponentScore === 0 ? 50 : myPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Recent PRs & Silent Reactions */}
      <section className="rounded-2xl bg-surface border border-line p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Flame className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
          <div>
            <h2 className="text-[14px] font-semibold text-ink">
              Recent PRs &amp; Nudges
            </h2>
            <p className="text-[11px] text-muted">
              Tap a quick reaction. PRs from the last 2 days appear as chase pills in Workout.
            </p>
          </div>
        </div>

        {recentPrs.length === 0 ? (
          <p className="text-[12.5px] text-muted py-2">
            No PRs logged in the last 7 days yet. Hit a new best in Workout to put a target on the board.
          </p>
        ) : (
          <div className="space-y-2">
            {recentPrs.map((ev) => {
              const setStr = `${formatMassString(ev.weightKg, unitPrefs, 1)} x ${ev.reps}`;
              const canReact =
                ev.allowReactions &&
                (data?.settings.allow_reactions ?? true);
              return (
                <div
                  key={ev.id}
                  className="rounded-xl bg-elevated border border-line p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[13px] font-semibold text-ink">
                          {ev.isSelf ? 'You' : `@${ev.username}`}
                        </span>
                        <span className="text-[12px] text-muted">hit</span>
                        <span className="text-[13px] font-semibold text-accent tabular-nums">
                          {setStr}
                        </span>
                        {ev.beatsUsername && (
                          <span className="rounded-full bg-accent-tint border border-accent/35 px-2 py-0.5 text-[10px] font-semibold text-accent">
                            Beat @{ev.beatsUsername}
                          </span>
                        )}
                      </div>
                      <div className="text-[11.5px] text-muted mt-0.5 tabular-nums">
                        {ev.exerciseName} · {formatMassString(ev.e1rmKg, unitPrefs, 1)} e1RM · {formatShortAge(ev.createdAt)}
                      </div>
                    </div>
                  </div>

                  {canReact && (
                    <div className="flex items-center gap-1.5">
                      {REACTION_KEYS.map((emoji) => {
                        const info = REACTION_EMOJI_DISPLAY[emoji];
                        const count = ev.reactions[emoji] ?? 0;
                        const active = ev.myReaction === emoji;
                        const busy = reactingId === `pr_event:${ev.id}:${emoji}`;
                        return (
                          <button
                            key={emoji}
                            type="button"
                            disabled={busy}
                            aria-pressed={active}
                            aria-label={`${info.label} reaction (${count})`}
                            onClick={() =>
                              void handleReact('pr_event', ev.id, ev.userId, emoji)
                            }
                            className={`h-7 px-2 rounded-lg text-[11.5px] border inline-flex items-center gap-1 transition-colors tabular-nums ${
                              active
                                ? 'bg-accent-tint border-accent/45 text-accent font-semibold'
                                : 'bg-surface border-line text-muted hover:text-ink'
                            }`}
                          >
                            <span aria-hidden="true">{info.glyph}</span>
                            {count > 0 && <span>{count}</span>}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Quick Add Friend Modal */}
      <ModalSheet
        isOpen={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Add Friend"
        subtitle="Connect by @handle"
        icon={<UserPlus className="w-4 h-4 text-accent shrink-0" />}
        bodyClassName="flex-1 overflow-y-auto p-4 space-y-4"
      >
        <div className="rounded-xl bg-elevated border border-line px-3 py-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10.5px] font-medium text-muted">Your Handle</div>
            <div className="text-[14px] font-semibold text-accent truncate">
              @{myUsername}
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              await copyTextSafe(`@${myUsername}`);
              setCopiedHandle(true);
              window.setTimeout(() => setCopiedHandle(false), 1800);
            }}
            className="h-8 px-2.5 rounded-lg bg-surface border border-line text-[11.5px] font-medium text-ink inline-flex items-center gap-1 shrink-0"
          >
            {copiedHandle ? (
              <Check className="w-3.5 h-3.5 text-positive" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-muted" />
            )}
            <span>{copiedHandle ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        <form onSubmit={handleSendRequest} className="space-y-2.5">
          <label
            htmlFor="quick-add-friend-handle"
            className="block text-[12px] font-medium text-muted"
          >
            Friend&apos;s @handle
          </label>
          <div className="flex items-center gap-2">
            <input
              id="quick-add-friend-handle"
              type="text"
              value={handleInput}
              onChange={(e) => setHandleInput(e.target.value)}
              placeholder="@alex"
              autoCapitalize="none"
              autoCorrect="off"
              className="flex-1 h-11 px-3 rounded-xl bg-control border border-line text-[14px] text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent"
            />
            <button
              type="submit"
              disabled={requestBusy || !handleInput.trim()}
              className="h-11 px-4 rounded-xl bg-accent text-on-accent text-[13px] font-semibold disabled:opacity-50"
            >
              {requestBusy ? 'Sending...' : 'Send'}
            </button>
          </div>
          {requestFeedback && (
            <p
              className={`text-[12px] ${
                requestFeedback.tone === 'ok' ? 'text-positive' : 'text-danger'
              }`}
            >
              {requestFeedback.text}
            </p>
          )}
        </form>

        {(data?.outgoingRequests.length ?? 0) > 0 && (
          <div className="space-y-1.5 pt-2 border-t border-line">
            <div className="text-[11px] font-semibold text-muted uppercase tracking-wider">
              Pending Sent
            </div>
            {data!.outgoingRequests.map((req) => (
              <div
                key={req.friendshipId}
                className="rounded-xl bg-elevated border border-line px-3 py-2 flex items-center justify-between gap-2 text-[12.5px]"
              >
                <span className="text-ink font-medium truncate">
                  @{req.user.username}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch('/api/friends/request', {
                      method: 'DELETE',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ friendshipId: req.friendshipId }),
                    });
                    emitFriendsUpdated();
                  }}
                  className="text-[11.5px] font-medium text-muted hover:text-danger"
                >
                  Cancel
                </button>
              </div>
            ))}
          </div>
        )}
      </ModalSheet>

      {/* New Weekly Challenge Modal */}
      <ModalSheet
        isOpen={challengeModalOpen}
        onClose={() => setChallengeModalOpen(false)}
        title="Start Weekly Challenge"
        subtitle="Runs until Sunday night, resets Monday"
        icon={<Swords className="w-4 h-4 text-accent shrink-0" />}
        bodyClassName="flex-1 overflow-y-auto p-4 space-y-4"
      >
        <form onSubmit={handleCreateChallenge} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-[12px] font-medium text-muted">
              Pick a Friend
            </label>
            <div className="space-y-1.5">
              {friends.map((f) => {
                const selected = (challengeFriendId || friends[0]?.user.id) === f.user.id;
                return (
                  <button
                    key={f.user.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setChallengeFriendId(f.user.id)}
                    className={`w-full h-11 px-3 rounded-xl border text-left flex items-center justify-between text-[13px] ${
                      selected
                        ? 'bg-accent-tint border-accent/45 text-ink font-semibold'
                        : 'bg-elevated border-line text-muted hover:text-ink'
                    }`}
                  >
                    <span>
                      {f.user.displayName}{' '}
                      <span className="text-[11.5px] text-muted">@{f.user.username}</span>
                    </span>
                    {selected && <Check className="w-4 h-4 text-accent" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[12px] font-medium text-muted">
              Challenge Metric
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {CHALLENGE_METRICS.map((m) => {
                const selected = challengeMetric === m;
                return (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setChallengeMetric(m)}
                    className={`h-10 rounded-xl border text-[12px] font-semibold transition-colors ${
                      selected
                        ? 'bg-accent text-on-accent border-accent'
                        : 'bg-elevated border-line text-muted hover:text-ink'
                    }`}
                  >
                    {CHALLENGE_METRIC_LABELS[m].label}
                  </button>
                );
              })}
            </div>
          </div>

          {challengeError && (
            <p className="text-[12px] text-danger">{challengeError}</p>
          )}

          <button
            type="submit"
            disabled={challengeBusy}
            className="w-full h-11 rounded-xl bg-accent text-on-accent text-[13px] font-semibold disabled:opacity-50"
          >
            {challengeBusy ? 'Starting...' : 'Start Challenge'}
          </button>
        </form>
      </ModalSheet>
    </div>
  );
}
