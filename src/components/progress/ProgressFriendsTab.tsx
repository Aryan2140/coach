'use client';

import React, { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Flame,
  Layers,
  Plus,
  Search,
  Settings,
  Swords,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useAppData } from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { FeatureTipBanner } from '@/components/ui/FeatureTipBanner';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { copyTextSafe } from '@/lib/clipboard';
import {
  CHALLENGE_METRIC_LABELS,
  formatFriendMealMacrosLine,
  REACTION_EMOJI_DISPLAY,
  sortExerciseComparisonRows,
  type FriendSharedMealSummary,
  type FriendSharedSplitSummary,
} from '@/lib/friends';
import { formatTimeShort, MEAL_SLOT_LABELS } from '@/lib/nutrition';
import { formatEnergyString, formatMassString } from '@/lib/units';
import { emitFriendsUpdated, useFriendsOverview } from '@/lib/useFriendsOverview';
import type {
  Exercise,
  FoodItem,
  FriendChallengeMetric,
  FriendComparisonMode,
  FriendReactionEmoji,
  Meal,
  MealIngredient,
  MealSchedule,
  Split,
  SplitExercise,
} from '@/types/database';

const COMPARISON_MODES: Array<{ id: FriendComparisonMode; label: string }> = [
  { id: 'e1rm', label: 'e1RM' },
  { id: 'progress_12w', label: '12W %' },
  { id: 'strength_ratio', label: 'x BW' },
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
  const { userId, upsertSplit, addExercises, addNutritionBatch } = useAppData();
  const { data, loading, error, refresh } = useFriendsOverview(true, userId);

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

  // Copy Friend's Split browser
  const [selectedSplitFriendId, setSelectedSplitFriendId] = useState<string | null>(null);
  const [friendSplits, setFriendSplits] = useState<FriendSharedSplitSummary[]>([]);
  const [friendSplitsAllowed, setFriendSplitsAllowed] = useState(true);
  const [friendSplitsLoading, setFriendSplitsLoading] = useState(false);
  const [friendSplitsError, setFriendSplitsError] = useState<string | null>(null);
  const [expandedSplitId, setExpandedSplitId] = useState<string | null>(null);
  const [cloningSplitId, setCloningSplitId] = useState<string | null>(null);
  const [copiedSplitIds, setCopiedSplitIds] = useState<Record<string, boolean>>({});
  const [cloneFeedback, setCloneFeedback] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);
  const splitReqIdRef = useRef(0);

  // Copy Friend's Diet browser
  const [selectedDietFriendId, setSelectedDietFriendId] = useState<string | null>(null);
  const [friendMeals, setFriendMeals] = useState<FriendSharedMealSummary[]>([]);
  const [friendMealsAllowed, setFriendMealsAllowed] = useState(true);
  const [friendMealsLoading, setFriendMealsLoading] = useState(false);
  const [friendMealsError, setFriendMealsError] = useState<string | null>(null);
  const [expandedMealId, setExpandedMealId] = useState<string | null>(null);
  const [cloningMealId, setCloningMealId] = useState<string | null>(null);
  const [copiedMealIds, setCopiedMealIds] = useState<Record<string, boolean>>({});
  const [dietCloneFeedback, setDietCloneFeedback] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);
  const dietReqIdRef = useRef(0);

  const [reactingId, setReactingId] = useState<string | null>(null);

  const comparisonMode: FriendComparisonMode =
    modeOverride ?? data?.settings.default_comparison_mode ?? 'e1rm';

  const unitPrefs = useMemo(
    () => ({
      show_kg: preferences.show_kg,
      show_lbs: preferences.show_lbs,
      primary_mass_unit: preferences.primary_mass_unit,
      show_kcal: preferences.show_kcal,
      show_kj: preferences.show_kj,
      primary_energy_unit: preferences.primary_energy_unit,
    }),
    [
      preferences.show_kg,
      preferences.show_lbs,
      preferences.primary_mass_unit,
      preferences.show_kcal,
      preferences.show_kj,
      preferences.primary_energy_unit,
    ]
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

  const handleSelectSplitFriend = async (friendId: string) => {
    if (selectedSplitFriendId === friendId) {
      setSelectedSplitFriendId(null);
      setFriendSplits([]);
      setFriendSplitsError(null);
      setCloneFeedback(null);
      return;
    }

    setSelectedSplitFriendId(friendId);
    setExpandedSplitId(null);
    setCloneFeedback(null);
    setFriendSplitsError(null);

    const target = data?.friends.find((f) => f.user.id === friendId);
    if (target && !target.sharesSplits) {
      setFriendSplits([]);
      setFriendSplitsAllowed(false);
      setFriendSplitsLoading(false);
      return;
    }

    const reqId = ++splitReqIdRef.current;
    setFriendSplitsAllowed(true);
    setFriendSplitsLoading(true);
    try {
      const res = await fetch(`/api/friends/splits?friendId=${encodeURIComponent(friendId)}`, {
        cache: 'no-store',
      });
      const json = (await res.json().catch(() => null)) as {
        allowed?: boolean;
        splits?: FriendSharedSplitSummary[];
        error?: string;
      } | null;
      if (reqId !== splitReqIdRef.current) return;
      if (!res.ok) {
        setFriendSplits([]);
        setFriendSplitsError(json?.error || 'Could not load splits.');
        return;
      }
      setFriendSplitsAllowed(json?.allowed !== false);
      setFriendSplits(Array.isArray(json?.splits) ? json.splits : []);
    } catch {
      if (reqId !== splitReqIdRef.current) return;
      setFriendSplits([]);
      setFriendSplitsError('Network error loading splits.');
    } finally {
      if (reqId === splitReqIdRef.current) {
        setFriendSplitsLoading(false);
      }
    }
  };

  const handleCloneSplit = async (friendId: string, splitId: string) => {
    setCloningSplitId(splitId);
    setCloneFeedback(null);
    try {
      const res = await fetch('/api/friends/splits/clone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ friendId, splitId }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        split?: Split;
        splitExercises?: SplitExercise[];
        createdCustomExercises?: Exercise[];
        error?: string;
      } | null;
      if (!res.ok || !json?.split) {
        setCloneFeedback({
          tone: 'err',
          text: json?.error || 'Could not copy split.',
        });
        return;
      }
      if (Array.isArray(json.createdCustomExercises) && json.createdCustomExercises.length > 0) {
        addExercises(json.createdCustomExercises);
      }
      upsertSplit(json.split, json.splitExercises ?? []);
      setCopiedSplitIds((prev) => ({ ...prev, [splitId]: true }));
      setCloneFeedback({
        tone: 'ok',
        text: `Added "${json.split.name}" to your splits.`,
      });
    } catch {
      setCloneFeedback({
        tone: 'err',
        text: 'Network error copying split.',
      });
    } finally {
      setCloningSplitId(null);
    }
  };

  const handleSelectDietFriend = async (friendId: string) => {
    if (selectedDietFriendId === friendId) {
      setSelectedDietFriendId(null);
      setFriendMeals([]);
      setFriendMealsError(null);
      setDietCloneFeedback(null);
      return;
    }

    setSelectedDietFriendId(friendId);
    setExpandedMealId(null);
    setDietCloneFeedback(null);
    setFriendMealsError(null);
    setCopiedMealIds((prev) => (prev.all ? { ...prev, all: false } : prev));

    const target = data?.friends.find((f) => f.user.id === friendId);
    if (target && !target.sharesDiet) {
      setFriendMeals([]);
      setFriendMealsAllowed(false);
      setFriendMealsLoading(false);
      return;
    }

    const reqId = ++dietReqIdRef.current;
    setFriendMealsAllowed(true);
    setFriendMealsLoading(true);
    try {
      const res = await fetch(`/api/friends/diet?friendId=${encodeURIComponent(friendId)}`, {
        cache: 'no-store',
      });
      const json = (await res.json().catch(() => null)) as {
        allowed?: boolean;
        meals?: FriendSharedMealSummary[];
        error?: string;
      } | null;
      if (reqId !== dietReqIdRef.current) return;
      if (!res.ok) {
        setFriendMeals([]);
        setFriendMealsError(json?.error || 'Could not load diet.');
        return;
      }
      setFriendMealsAllowed(json?.allowed !== false);
      setFriendMeals(Array.isArray(json?.meals) ? json.meals : []);
    } catch {
      if (reqId !== dietReqIdRef.current) return;
      setFriendMeals([]);
      setFriendMealsError('Network error loading diet.');
    } finally {
      if (reqId === dietReqIdRef.current) {
        setFriendMealsLoading(false);
      }
    }
  };

  const handleCloneDiet = async (
    friendId: string,
    opts: { mealId?: string; copyAll?: boolean }
  ) => {
    const busyKey = opts.copyAll ? 'all' : (opts.mealId ?? '');
    setCloningMealId(busyKey);
    setDietCloneFeedback(null);
    try {
      const res = await fetch('/api/friends/diet/clone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ friendId, ...opts }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        createdFoods?: FoodItem[];
        importedMeals?: Array<{
          meal: Meal;
          ingredients: MealIngredient[];
          schedule: MealSchedule;
        }>;
        error?: string;
      } | null;
      if (!res.ok || !Array.isArray(json?.importedMeals) || json.importedMeals.length === 0) {
        setDietCloneFeedback({
          tone: 'err',
          text: json?.error || 'Could not copy meals.',
        });
        return;
      }
      const createdFoods = Array.isArray(json.createdFoods) ? json.createdFoods : [];
      addNutritionBatch(createdFoods, json.importedMeals);

      if (opts.copyAll) {
        setCopiedMealIds((prev) => {
          const next: Record<string, boolean> = { ...prev, all: true };
          for (const m of friendMeals) {
            next[m.id] = true;
          }
          return next;
        });
        setDietCloneFeedback({
          tone: 'ok',
          text: `Copied ${json.importedMeals.length} ${json.importedMeals.length === 1 ? 'meal' : 'meals'} and ${createdFoods.length} new ${createdFoods.length === 1 ? 'ingredient' : 'ingredients'}.`,
        });
      } else if (opts.mealId) {
        const mealName = json.importedMeals[0].meal.name;
        setCopiedMealIds((prev) => ({ ...prev, [opts.mealId!]: true }));
        setDietCloneFeedback({
          tone: 'ok',
          text: `Added "${mealName}" to your meals.`,
        });
      }
    } catch {
      setDietCloneFeedback({
        tone: 'err',
        text: 'Network error copying meals.',
      });
    } finally {
      setCloningMealId(null);
    }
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

      {/* Top Action Row: Handle + Friend count + Quick Add + Settings */}
      <div className="rounded-2xl bg-surface border border-line px-3.5 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-control border border-line flex items-center justify-center text-accent shrink-0">
            <Users className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-ink truncate">
              @{myUsername}
            </div>
            <div className="text-[11px] text-muted truncate tabular-nums">
              {friends.length === 0
                ? 'No friends yet'
                : `${friends.length} ${friends.length === 1 ? 'friend' : 'friends'}`}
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
            className="relative h-8.5 px-3 rounded-xl bg-accent text-on-accent text-[12px] font-semibold inline-flex items-center gap-1.5 hover:brightness-105 transition-all touch-manipulation"
          >
            <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add</span>
            {pendingIncoming.length > 0 && (
              <span className="ml-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-surface text-accent text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                {pendingIncoming.length}
              </span>
            )}
          </button>
          <Link
            href="/settings?section=friends"
            aria-label="Friends settings"
            className="w-8.5 h-8.5 rounded-xl bg-control border border-line flex items-center justify-center text-muted hover:text-ink hover:border-line-strong transition-colors"
          >
            <Settings className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* Inline Pending Incoming Requests */}
      {pendingIncoming.length > 0 && (
        <section className="rounded-2xl bg-accent-tint/60 border border-accent/35 p-3.5 space-y-2">
          <div className="text-[12px] font-semibold text-accent">
            Requests ({pendingIncoming.length})
          </div>
          <div className="divide-y divide-line">
            {pendingIncoming.map((req) => (
              <div
                key={req.friendshipId}
                className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2"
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
                    className="h-8 w-8 rounded-lg bg-surface border border-line text-muted hover:text-danger flex items-center justify-center"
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

      {/* 1. Exercise Comparison */}
      <section className="rounded-2xl bg-surface border border-line p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Trophy className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
            <h2 className="text-[14px] font-semibold text-ink truncate">
              Exercise Comparison
            </h2>
          </div>

          {/* Compact Metric Toggle */}
          <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-control border border-line shrink-0">
            {COMPARISON_MODES.map((m) => {
              const active = comparisonMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setModeOverride(m.id)}
                  className={`h-6.5 px-2 rounded-md text-[11px] transition-colors ${
                    active
                      ? 'bg-surface text-accent font-semibold shadow-xs'
                      : 'text-muted font-medium hover:text-ink'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search
            className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={exerciseQuery}
            onChange={(e) => setExerciseQuery(e.target.value)}
            placeholder="Search exercises..."
            aria-label="Search exercise to compare"
            className="w-full h-9 pl-8.5 pr-8 rounded-xl bg-control border border-line text-[13px] text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent"
          />
          {exerciseQuery && (
            <button
              type="button"
              onClick={() => setExerciseQuery('')}
              aria-label="Clear exercise search"
              className="w-7 h-7 rounded-lg absolute right-1 top-1/2 -translate-y-1/2 flex items-center justify-center text-muted hover:text-ink"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Matching Exercise Chips */}
        {filteredExercises.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {filteredExercises.map((ex) => {
              const selected = ex.exerciseKey === activeExerciseKey;
              return (
                <button
                  key={ex.exerciseKey}
                  type="button"
                  onClick={() => setSelectedExerciseKey(ex.exerciseKey)}
                  className={`h-7 px-2.5 rounded-lg text-[11.5px] shrink-0 transition-colors border ${
                    selected
                      ? 'bg-accent-tint border-accent/40 text-accent font-semibold'
                      : 'bg-control border-line text-muted hover:text-ink font-medium'
                  }`}
                >
                  {ex.exerciseName}
                </button>
              );
            })}
          </div>
        )}

        {/* Streamlined Ranked Comparison List */}
        {rankedRows.length === 0 ? (
          <p className="text-[12.5px] text-muted text-center py-3">
            {searchableExercises.length === 0
              ? 'Log sets or add a friend to compare lifts.'
              : 'No matching lifts found.'}
          </p>
        ) : (
          <div className="divide-y divide-line">
            {rankedRows.map((row, idx) => {
              const primaryValue =
                comparisonMode === 'progress_12w'
                  ? row.progress12wPct !== null
                    ? `${row.progress12wPct >= 0 ? '+' : ''}${row.progress12wPct}%`
                    : '--'
                  : comparisonMode === 'strength_ratio'
                  ? row.strengthRatio !== null
                    ? `${row.strengthRatio.toFixed(2)}x`
                    : 'Private'
                  : formatMassString(row.bestE1rmKg, unitPrefs, 1);

              const setLine = `${formatMassString(row.bestWeightKg, unitPrefs, 1)} x ${row.bestReps}`;
              const rivalry = !row.isSelf
                ? data?.rivalryByExerciseAndFriend?.[activeExerciseKey]?.[row.userId]
                : undefined;

              return (
                <div
                  key={row.userId}
                  className={`py-2.5 first:pt-1 last:pb-0 flex items-center justify-between gap-2 tabular-nums ${
                    row.isSelf ? 'bg-accent-tint/45 -mx-2 px-2 rounded-xl border-b-0' : ''
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-5 text-center text-[12px] font-semibold shrink-0 ${
                        idx === 0 ? 'text-accent' : 'text-muted'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[13px] font-semibold text-ink truncate">
                          {row.isSelf ? 'You' : row.displayName}
                        </span>
                        {rivalry && rivalry.myWins + rivalry.friendWins > 0 && (
                          <span
                            data-testid={`comparison-rivalry-${row.userId}`}
                            className="rounded-full bg-accent-tint border border-accent/35 px-1.5 py-0.5 text-[10px] font-semibold text-accent shrink-0 tabular-nums"
                          >
                            {rivalry.myWins}-{rivalry.friendWins}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-muted">{setLine}</div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[13.5px] font-semibold text-ink">
                      {primaryValue}
                    </div>
                    {comparisonMode === 'e1rm' && row.progress12wPct !== null && (
                      <div
                        className={`text-[10.5px] font-medium ${
                          row.progress12wPct >= 0 ? 'text-positive' : 'text-muted'
                        }`}
                      >
                        {row.progress12wPct >= 0 ? '+' : ''}
                        {row.progress12wPct}%
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. Weekly Challenges */}
      <section className="rounded-2xl bg-surface border border-line p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Swords className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
            <h2 className="text-[14px] font-semibold text-ink truncate">
              Weekly Challenges
            </h2>
          </div>
          {friends.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setChallengeError(null);
                setChallengeFriendId(friends[0]?.user.id ?? '');
                setChallengeModalOpen(true);
              }}
              className="h-7.5 px-2.5 rounded-lg bg-control border border-line text-[11.5px] font-semibold text-accent hover:border-accent/45 inline-flex items-center gap-1 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New</span>
            </button>
          )}
        </div>

        {challenges.length === 0 ? (
          <p className="text-[12.5px] text-muted py-1">
            {friends.length === 0
              ? 'Add a friend to start a weekly challenge.'
              : 'No active challenge this week.'}
          </p>
        ) : (
          <div className="divide-y divide-line">
            {challenges.map((ch) => {
              const meta = CHALLENGE_METRIC_LABELS[ch.metric];
              const total = Math.max(1, ch.myScore + ch.opponentScore);
              const myPct = Math.round((ch.myScore / total) * 100);
              return (
                <div
                  key={ch.id}
                  className="py-2.5 first:pt-0 last:pb-0 space-y-2 tabular-nums"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-ink truncate">
                        {meta.label} vs @{ch.opponent.username}
                      </div>
                      <div className="text-[11px] text-muted">
                        You {ch.myScore} vs {ch.opponentScore} {meta.unit}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteChallenge(ch.id)}
                      aria-label={`Leave challenge with @${ch.opponent.username}`}
                      className="w-7.5 h-7.5 rounded-lg bg-control border border-line text-muted hover:text-danger flex items-center justify-center shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="h-1.5 rounded-full bg-control overflow-hidden flex">
                    <div
                      className="h-full bg-accent transition-all"
                      style={{
                        width: `${ch.myScore === 0 && ch.opponentScore === 0 ? 50 : myPct}%`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Copy Friend's Split */}
      {friends.length > 0 && (
        <section
          data-testid="copy-friend-split-section"
          className="rounded-2xl bg-surface border border-line p-4 space-y-3"
        >
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
            <h2 className="text-[14px] font-semibold text-ink">
              Copy Friend&apos;s Split
            </h2>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {friends.map((f) => {
              const selected = selectedSplitFriendId === f.user.id;
              return (
                <button
                  key={f.user.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => void handleSelectSplitFriend(f.user.id)}
                  className={`h-7.5 px-2.5 rounded-lg text-[11.5px] shrink-0 transition-colors border ${
                    selected
                      ? 'bg-accent-tint border-accent/40 text-accent font-semibold'
                      : 'bg-control border-line text-muted hover:text-ink font-medium'
                  }`}
                >
                  @{f.user.username}
                </button>
              );
            })}
          </div>

          {selectedSplitFriendId && (
            <div className="space-y-2">
              {friendSplitsLoading ? (
                <div className="h-10 rounded-xl bg-elevated animate-pulse" />
              ) : !friendSplitsAllowed ? (
                <p className="text-[12px] text-muted py-1">
                  Split sharing is turned off for this friend.
                </p>
              ) : friendSplitsError ? (
                <p className="text-[12px] text-danger py-1">{friendSplitsError}</p>
              ) : friendSplits.length === 0 ? (
                <p className="text-[12px] text-muted py-1">No splits to copy yet.</p>
              ) : (
                <div className="divide-y divide-line">
                  {friendSplits.map((sp) => {
                    const isExpanded = expandedSplitId === sp.id;
                    const isCloning = cloningSplitId === sp.id;
                    const isCopied = Boolean(copiedSplitIds[sp.id]);
                    return (
                      <div key={sp.id} className="py-2.5 first:pt-0 last:pb-0 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSplitId(isExpanded ? null : sp.id)
                            }
                            aria-expanded={isExpanded}
                            className="flex items-center gap-2 min-w-0 text-left flex-1"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="text-[13px] font-semibold text-ink truncate">
                                {sp.name}
                              </div>
                              <div className="text-[11px] text-muted tabular-nums">
                                {sp.exercises.length}{' '}
                                {sp.exercises.length === 1 ? 'exercise' : 'exercises'}
                              </div>
                            </div>
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={isCloning}
                            onClick={() => void handleCloneSplit(selectedSplitFriendId, sp.id)}
                            className={`h-7.5 px-2.5 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors disabled:opacity-50 ${
                              isCopied
                                ? 'bg-positive/15 border border-positive/35 text-positive'
                                : 'bg-accent text-on-accent hover:brightness-105'
                            }`}
                          >
                            {isCopied ? (
                              <>
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{isCloning ? 'Copying...' : 'Copy'}</span>
                              </>
                            )}
                          </button>
                        </div>

                        {isExpanded && (
                          <ol className="pt-1.5 space-y-1 text-[11.5px] text-muted tabular-nums">
                            {sp.exercises.map((ex, exIdx) => (
                              <li
                                key={`${sp.id}-${exIdx}`}
                                className="flex items-center justify-between gap-2"
                              >
                                <span className="truncate text-ink">
                                  {exIdx + 1}. {ex.exerciseName}
                                </span>
                                <span className="shrink-0 text-[11px] text-muted">
                                  {ex.targetSets} {ex.targetSets === 1 ? 'set' : 'sets'}
                                </span>
                              </li>
                            ))}
                          </ol>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {cloneFeedback && (
                <p
                  className={`text-[12px] ${
                    cloneFeedback.tone === 'ok' ? 'text-positive' : 'text-danger'
                  }`}
                >
                  {cloneFeedback.text}
                </p>
              )}
            </div>
          )}
        </section>
      )}

      {/* 3b. Copy Friend's Diet */}
      {friends.length > 0 && (
        <section
          data-testid="copy-friend-diet-section"
          className="rounded-2xl bg-surface border border-line p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <UtensilsCrossed className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
              <h2 className="text-[14px] font-semibold text-ink truncate">
                Copy Friend&apos;s Diet
              </h2>
            </div>

            {selectedDietFriendId && friendMealsAllowed && friendMeals.length > 0 && (
              <button
                type="button"
                disabled={cloningMealId !== null}
                onClick={() =>
                  void handleCloneDiet(selectedDietFriendId, { copyAll: true })
                }
                className={`h-7.5 px-2.5 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors disabled:opacity-50 ${
                  copiedMealIds.all
                    ? 'bg-positive/15 border border-positive/35 text-positive'
                    : 'bg-accent text-on-accent hover:brightness-105'
                }`}
              >
                {copiedMealIds.all ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{cloningMealId === 'all' ? 'Copying...' : 'Copy All'}</span>
                  </>
                )}
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {friends.map((f) => {
              const selected = selectedDietFriendId === f.user.id;
              return (
                <button
                  key={f.user.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => void handleSelectDietFriend(f.user.id)}
                  className={`h-7.5 px-2.5 rounded-lg text-[11.5px] shrink-0 transition-colors border ${
                    selected
                      ? 'bg-accent-tint border-accent/40 text-accent font-semibold'
                      : 'bg-control border-line text-muted hover:text-ink font-medium'
                  }`}
                >
                  @{f.user.username}
                </button>
              );
            })}
          </div>

          {selectedDietFriendId && (
            <div className="space-y-2">
              {friendMealsLoading ? (
                <div className="h-10 rounded-xl bg-elevated animate-pulse" />
              ) : !friendMealsAllowed ? (
                <p className="text-[12px] text-muted py-1">
                  Diet sharing is turned off for this friend.
                </p>
              ) : friendMealsError ? (
                <p className="text-[12px] text-danger py-1">{friendMealsError}</p>
              ) : friendMeals.length === 0 ? (
                <p className="text-[12px] text-muted py-1">No saved meals to copy yet.</p>
              ) : (
                <div className="divide-y divide-line">
                  {friendMeals.map((meal) => {
                    const isExpanded = expandedMealId === meal.id;
                    const isCloning = cloningMealId === meal.id || cloningMealId === 'all';
                    const isCopied = Boolean(copiedMealIds[meal.id]);
                    const slotLabel = MEAL_SLOT_LABELS[meal.mealSlot] ?? 'Meal';
                    const timeStr = formatTimeShort(meal.scheduledTime);
                    return (
                      <div key={meal.id} className="py-2.5 first:pt-0 last:pb-0 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedMealId(isExpanded ? null : meal.id)
                            }
                            aria-expanded={isExpanded}
                            className="flex items-center gap-2 min-w-0 text-left flex-1"
                          >
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="text-[13px] font-semibold text-ink truncate">
                                {meal.name}
                              </div>
                              <div className="text-[11px] text-muted tabular-nums">
                                {slotLabel}
                                {timeStr ? ` · ${timeStr}` : ''}
                              </div>
                              <div className="text-[11px] text-muted tabular-nums">
                                {formatFriendMealMacrosLine(meal, unitPrefs)}
                              </div>
                            </div>
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={isCloning}
                            onClick={() =>
                              void handleCloneDiet(selectedDietFriendId, { mealId: meal.id })
                            }
                            className={`h-7.5 px-2.5 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors disabled:opacity-50 ${
                              isCopied
                                ? 'bg-positive/15 border border-positive/35 text-positive'
                                : 'bg-accent text-on-accent hover:brightness-105'
                            }`}
                          >
                            {isCopied ? (
                              <>
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{cloningMealId === meal.id ? 'Copying...' : 'Copy'}</span>
                              </>
                            )}
                          </button>
                        </div>

                        {isExpanded && meal.ingredients.length > 0 && (
                          <ul className="pt-1.5 space-y-1 text-[11.5px] text-muted tabular-nums">
                            {meal.ingredients.map((ing, ingIdx) => {
                              const portion =
                                Math.round(ing.quantity * ing.servingSize * 10) / 10;
                              return (
                                <li
                                  key={`${meal.id}-${ing.foodItemId}-${ingIdx}`}
                                  className="flex items-center justify-between gap-2"
                                >
                                  <span className="truncate text-ink">
                                    {ing.name}{' '}
                                    <span className="text-muted">
                                      ({portion} {ing.servingUnit})
                                    </span>
                                  </span>
                                  <span className="shrink-0 text-[11px] text-muted">
                                    {formatEnergyString(ing.energyKcal, unitPrefs, 0)} ·{' '}
                                    {Math.round(ing.proteinG)}g P
                                  </span>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {dietCloneFeedback && (
                <p
                  className={`text-[12px] ${
                    dietCloneFeedback.tone === 'ok' ? 'text-positive' : 'text-danger'
                  }`}
                >
                  {dietCloneFeedback.text}
                </p>
              )}
            </div>
          )}
        </section>
      )}

      {/* 4. Recent PRs */}
      <section className="rounded-2xl bg-surface border border-line p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Flame className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
          <h2 className="text-[14px] font-semibold text-ink">Recent PRs</h2>
        </div>

        {recentPrs.length === 0 ? (
          <p className="text-[12.5px] text-muted py-1">
            No PRs logged in the last 7 days.
          </p>
        ) : (
          <div className="divide-y divide-line">
            {recentPrs.map((ev) => {
              const setStr = `${formatMassString(ev.weightKg, unitPrefs, 1)} x ${ev.reps}`;
              const canReact =
                ev.allowReactions &&
                (data?.settings.allow_reactions ?? true);
              return (
                <div
                  key={ev.id}
                  className="py-2.5 first:pt-0 last:pb-0 space-y-1.5"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                      <span className="text-[13px] font-semibold text-ink">
                        {ev.isSelf ? 'You' : `@${ev.username}`}
                      </span>
                      <span className="text-[12.5px] text-muted truncate">
                        {ev.exerciseName}
                      </span>
                      {ev.beatsUsername && (
                        <span className="rounded-full bg-accent-tint border border-accent/35 px-1.5 py-0.5 text-[10px] font-semibold text-accent">
                          Beat @{ev.beatsUsername}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-muted shrink-0 tabular-nums">
                      {formatShortAge(ev.createdAt)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12.5px] font-semibold text-accent tabular-nums">
                      {setStr}
                    </span>

                    {canReact && (
                      <div className="flex items-center gap-1">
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
                              className={`h-6.5 px-1.5 rounded-lg text-[11px] border inline-flex items-center gap-1 transition-colors tabular-nums ${
                                active
                                  ? 'bg-accent-tint border-accent/40 text-accent font-semibold'
                                  : 'bg-control border-line text-muted hover:text-ink'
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
              placeholder="@coach"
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
