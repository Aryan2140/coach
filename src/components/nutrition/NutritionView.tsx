'use client';

import React, { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  Apple,
  Calculator,
  Calendar,
  Clock,
  RotateCcw,
  Settings,
  Share2,
  SlidersHorizontal,
  Utensils,
} from 'lucide-react';
import { DailyIntakeSummary } from '@/components/nutrition/DailyIntakeSummary';
import { DailyMealExecution } from '@/components/nutrition/DailyMealExecution';
import { IngredientLibraryTab } from '@/components/nutrition/IngredientLibraryTab';
import { OverallMacroQuickLogger } from '@/components/nutrition/OverallMacroQuickLogger';
import { SavedMealsTab } from '@/components/nutrition/SavedMealsTab';
import { TodayNutritionLogsCard } from '@/components/nutrition/TodayNutritionLogsCard';
import { useAppData } from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { useQuickActions } from '@/components/providers/QuickActionProvider';
import { AppShell } from '@/components/shell/AppShell';
import { FeatureTipBanner } from '@/components/ui/FeatureTipBanner';

const ChartCardSkeleton = () => (
  <div className="rounded-2xl bg-surface border border-line p-4 space-y-3 animate-pulse">
    <div className="h-4 w-36 rounded bg-elevated" />
    <div className="h-28 w-full rounded-xl bg-elevated" />
  </div>
);

const EditNutritionLogModal = dynamic(
  () =>
    import('@/components/nutrition/EditNutritionLogModal').then(
      (m) => m.EditNutritionLogModal
    ),
  { ssr: false }
);
const FoodItemModal = dynamic(
  () =>
    import('@/components/nutrition/FoodItemModal').then(
      (m) => m.FoodItemModal
    ),
  { ssr: false }
);
const MealBuilderModal = dynamic(
  () =>
    import('@/components/nutrition/MealBuilderModal').then(
      (m) => m.MealBuilderModal
    ),
  { ssr: false }
);
const NutritionAdherenceChart = dynamic(
  () =>
    import('@/components/nutrition/NutritionAdherenceChart').then(
      (m) => m.NutritionAdherenceChart
    ),
  { ssr: false, loading: ChartCardSkeleton }
);
const EndOfPhaseModal = dynamic(
  () =>
    import('@/components/nutrition/NutritionPhaseModals').then(
      (m) => m.EndOfPhaseModal
    ),
  { ssr: false }
);
const PhaseQuickActionSheet = dynamic(
  () =>
    import('@/components/nutrition/NutritionPhaseModals').then(
      (m) => m.PhaseQuickActionSheet
    ),
  { ssr: false }
);
const PhaseSetupModal = dynamic(
  () =>
    import('@/components/nutrition/NutritionPhaseModals').then(
      (m) => m.PhaseSetupModal
    ),
  { ssr: false }
);
const NutritionSettingsPanel = dynamic(
  () =>
    import('@/components/nutrition/NutritionSettingsPanel').then(
      (m) => m.NutritionSettingsPanel
    ),
  { ssr: false, loading: ChartCardSkeleton }
);
const NutritionShareModal = dynamic(
  () =>
    import('@/components/nutrition/NutritionShareModal').then(
      (m) => m.NutritionShareModal
    ),
  { ssr: false }
);
const TdeeSetupModal = dynamic(
  () =>
    import('@/components/nutrition/TdeeSetupModal').then(
      (m) => m.TdeeSetupModal
    ),
  { ssr: false }
);

function getTdeeDismissStorageKey(userId: string): string {
  return `coach_tdee_onboarding_dismissed_${userId}`;
}
import { ModalSheet } from '@/components/ui/ModalSheet';
import { OverflowMenu } from '@/components/ui/OverflowMenu';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import {
  aggregateDailyNutrition,
  computeMealTotals,
  computeTodayLogAdjustmentsForFoodEdit,
  computeTodayLogAdjustmentsForMealEdit,
  getResolvedMacroTargets,
  getScheduledMealsForDate,
  type ScheduledMealItem,
  type TodayLogAdjustment,
} from '@/lib/nutrition';
import {
  detectStalledExercises,
  evaluateStallFuelFeedback,
  formatPhasePillText,
} from '@/lib/nutritionCoach';
import {
  deleteFoodItem,
  deleteMeal,
  deleteNutritionLog,
  logScheduledMeal,
  updateNutritionLog,
} from '@/lib/nutritionMutations';
import { getTodayIsoDate } from '@/lib/schedule';
import { createClient } from '@/lib/supabase/client';
import { needsInitialMacroSetup } from '@/lib/tdeeCalculator';
import { useNutritionPhase } from '@/lib/useNutritionPhase';
import { useUndoToast } from '@/lib/useUndoToast';
import type { FoodItem, Meal, NutritionLog } from '@/types/database';

type MealPlanSubTab = 'today' | 'meals' | 'ingredients';

export function NutritionView() {
  const { preferences, updatePreferences } = usePreferences();
  const { openLogMacros } = useQuickActions();
  const {
    userId,
    exercises,
    splitExercises,
    historyByExercise,
    foodItems,
    meals,
    mealIngredients,
    mealSchedules,
    nutritionLogs: logs,
    upsertNutritionLog,
    removeNutritionLog,
    upsertFoodItem,
    removeFoodItem,
    upsertMeal,
    removeMeal,
  } = useAppData();

  const [subTab, setSubTab] = useState<MealPlanSubTab>('today');
  const [actionError, setActionError] = useState<string | null>(null);

  const [foodModalOpen, setFoodModalOpen] = useState(false);
  const [editingFood, setEditingFood] = useState<FoodItem | null>(null);
  const [mealModalOpen, setMealModalOpen] = useState(false);
  const [editingMeal, setEditingMeal] = useState<Meal | null>(null);
  const [editingLog, setEditingLog] = useState<NutritionLog | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tdeeModalOpen, setTdeeModalOpen] = useState(false);
  const [tdeePromptDismissed, setTdeePromptDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !userId) return false;
    try {
      return window.localStorage.getItem(getTdeeDismissStorageKey(userId)) === '1';
    } catch {
      return false;
    }
  });
  const [phaseSetupOpen, setPhaseSetupOpen] = useState(false);
  const [phaseQuickOpen, setPhaseQuickOpen] = useState(false);
  const [endPhaseOpen, setEndPhaseOpen] = useState(false);
  const [endPromptDismissed, setEndPromptDismissed] = useState(false);
  const [stallDismissed, setStallDismissed] = useState(false);
  const [applyingStall, setApplyingStall] = useState(false);
  const [pendingMacroSync, setPendingMacroSync] = useState<{
    sourceName: string;
    adjustments: TodayLogAdjustment[];
    reverting: boolean;
  } | null>(null);
  const [shareState, setShareState] = useState<{
    open: boolean;
    tab: 'import' | 'export' | 'ai';
    singleMealId?: string;
  }>({ open: false, tab: 'import' });

  const dismissTdeePrompt = () => {
    setTdeePromptDismissed(true);
    if (typeof window !== 'undefined' && userId) {
      try {
        window.localStorage.setItem(getTdeeDismissStorageKey(userId), '1');
      } catch {
        // ignore storage quota errors
      }
    }
  };

  const showTdeeOnboarding =
    !tdeePromptDismissed && needsInitialMacroSetup(preferences);

  const {
    activePhase,
    templates: phaseTemplates,
    progress: phaseProgress,
    busy: phaseBusy,
    todayIso: phaseTodayIso,
    startPhase,
    togglePausePhase,
    extendPhaseWeeks,
    updatePhaseTargets,
    startQueuedPhase,
  } = useNutritionPhase(userId);

  const { undoState, showUndo, clearUndo } = useUndoToast();
  const todayStr = getTodayIsoDate();

  const foodById = useMemo(() => new Map(foodItems.map((f) => [f.id, f])), [foodItems]);
  const todayLogs = useMemo(
    () => logs.filter((l) => l.logged_date === todayStr),
    [logs, todayStr]
  );
  const totals = useMemo(() => aggregateDailyNutrition(todayLogs), [todayLogs]);
  const resolvedTargets = useMemo(
    () => getResolvedMacroTargets(preferences, todayStr),
    [preferences, todayStr]
  );

  const stalledInfo = useMemo(
    () =>
      detectStalledExercises({
        exercises,
        splitExercises,
        historyByExercise,
      }),
    [exercises, splitExercises, historyByExercise]
  );

  const stallFeedback = useMemo(
    () =>
      evaluateStallFuelFeedback({
        exercises,
        splitExercises,
        historyByExercise,
        nutritionLogs: logs,
        targetKcal: resolvedTargets.energy_kcal,
        targetProteinG: resolvedTargets.protein_g,
        todayIso: todayStr,
      }),
    [
      exercises,
      historyByExercise,
      logs,
      resolvedTargets.energy_kcal,
      resolvedTargets.protein_g,
      splitExercises,
      todayStr,
    ]
  );

  const handleApplyStallFeedback = async () => {
    if (!stallFeedback || applyingStall) return;
    setApplyingStall(true);
    setActionError(null);
    try {
      const nextKcal = Math.round(
        (preferences.daily_energy_target_kcal || 2400) + stallFeedback.deltaKcal
      );
      const nextProtein = Math.round(
        (preferences.daily_protein_target_g || 180) + stallFeedback.deltaProteinG
      );
      const nextCarbs = Math.round(
        (preferences.daily_carbs_target_g || 250) + stallFeedback.deltaCarbsG
      );
      const nextFat = Math.round(preferences.daily_fat_target_g || 70);

      if (activePhase) {
        await updatePhaseTargets({
          target_kcal: nextKcal,
          target_protein_g: nextProtein,
          target_carbs_g: nextCarbs,
          target_fat_g: nextFat,
        });
      } else {
        await updatePreferences({
          daily_energy_target_kcal: nextKcal,
          daily_protein_target_g: nextProtein,
          daily_carbs_target_g: nextCarbs,
          daily_fat_target_g: nextFat,
        });
      }
      setStallDismissed(true);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to apply nutrition adjustment.'
      );
    } finally {
      setApplyingStall(false);
    }
  };

  const scheduledMeals = useMemo(
    () =>
      getScheduledMealsForDate(
        meals,
        mealIngredients,
        foodById,
        mealSchedules,
        todayLogs,
        todayStr,
        resolvedTargets.profileId
      ),
    [
      foodById,
      mealIngredients,
      mealSchedules,
      meals,
      resolvedTargets.profileId,
      todayLogs,
      todayStr,
    ]
  );

  const nextMeal = useMemo(
    () => scheduledMeals.find((m) => !m.isCompleted) ?? null,
    [scheduledMeals]
  );

  const allMealsWithMeta = useMemo(() => {
    return meals.map((meal) => {
      const ings = mealIngredients
        .filter((i) => i.meal_id === meal.id)
        .sort((a, b) => a.sort_order - b.sort_order);
      const resolved = ings
        .map((i) => ({
          quantity: Number(i.quantity) || 1,
          foodItem: foodById.get(i.food_item_id)!,
        }))
        .filter((r) => Boolean(r.foodItem));
      const schedule = mealSchedules.find((s) => s.meal_id === meal.id) ?? null;
      return {
        meal,
        schedule,
        totals: computeMealTotals(resolved),
      };
    });
  }, [foodById, mealIngredients, mealSchedules, meals]);

  const handleCompleteScheduledMeal = async (item: ScheduledMealItem) => {
    if (item.isCompleted) return;
    setActionError(null);
    try {
      const supabase = createClient();
      const created = await logScheduledMeal(supabase, userId, item, todayStr);
      upsertNutritionLog(created);
      showUndo(created.id, item.meal.name);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to complete meal.');
    }
  };

  const handleUndoMeal = async () => {
    if (!undoState) return;
    const targetId = undoState.logId;
    clearUndo();
    removeNutritionLog(targetId);

    try {
      const supabase = createClient();
      await deleteNutritionLog(supabase, userId, targetId);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to undo meal.');
    }
  };

  const handleUnlogScheduledMeal = async (logId: string) => {
    removeNutritionLog(logId);
    try {
      const supabase = createClient();
      await deleteNutritionLog(supabase, userId, logId);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to remove meal log.');
    }
  };

  const handleDeleteIngredient = async (id: string) => {
    try {
      const supabase = createClient();
      await deleteFoodItem(supabase, userId, id);
      removeFoodItem(id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to delete ingredient.');
    }
  };

  const handleDeleteMeal = async (id: string) => {
    try {
      const supabase = createClient();
      await deleteMeal(supabase, userId, id);
      removeMeal(id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to delete meal.');
    }
  };

  const applyTodayAdjustments = async (
    sourceName: string,
    adjustments: TodayLogAdjustment[]
  ) => {
    if (adjustments.length === 0) return;

    for (const adj of adjustments) {
      upsertNutritionLog(adj.updatedLog);
    }
    setPendingMacroSync({ sourceName, adjustments, reverting: false });

    try {
      const supabase = createClient();
      await Promise.all(
        adjustments.map((adj) =>
          updateNutritionLog(supabase, userId, adj.updatedLog.id, {
            label: adj.after.label,
            energy_kcal: adj.after.energy_kcal,
            protein_g: adj.after.protein_g,
            carbs_g: adj.after.carbs_g,
            fat_g: adj.after.fat_g,
            micros: adj.after.micros,
          })
        )
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to sync updated macros.'
      );
    }
  };

  const handleRevertTodayAdjustments = async () => {
    if (!pendingMacroSync || pendingMacroSync.reverting) return;
    const { adjustments } = pendingMacroSync;
    setPendingMacroSync((prev) => (prev ? { ...prev, reverting: true } : null));

    for (const adj of adjustments) {
      upsertNutritionLog({
        ...adj.updatedLog,
        label: adj.before.label,
        energy_kcal: adj.before.energy_kcal,
        protein_g: adj.before.protein_g,
        carbs_g: adj.before.carbs_g,
        fat_g: adj.before.fat_g,
        micros: adj.before.micros,
      });
    }

    try {
      const supabase = createClient();
      await Promise.all(
        adjustments.map((adj) =>
          updateNutritionLog(supabase, userId, adj.updatedLog.id, {
            label: adj.before.label,
            energy_kcal: adj.before.energy_kcal,
            protein_g: adj.before.protein_g,
            carbs_g: adj.before.carbs_g,
            fat_g: adj.before.fat_g,
            micros: adj.before.micros,
          })
        )
      );
      setPendingMacroSync(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to revert to old macros.'
      );
      setPendingMacroSync((prev) => (prev ? { ...prev, reverting: false } : null));
    }
  };

  return (
    <AppShell
      title="Nutrition"
      rightSlot={
        <Link
          href="/settings?section=nutrition"
          aria-label="Nutrition Settings"
          className="w-9 h-9 min-w-9 min-h-9 rounded-xl bg-control border border-line flex items-center justify-center text-muted hover:text-ink hover:border-line-strong transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Settings className="w-4 h-4" aria-hidden="true" />
        </Link>
      }
    >
      <div className="space-y-3">
        <FeatureTipBanner tipId="nutrition" />
        {actionError && (
          <div
            role="alert"
            className="rounded-xl bg-danger/10 border border-danger/35 px-3 py-2 text-[12px] text-danger"
          >
            {actionError}
          </div>
        )}

        {/* Unified Sub-Header Action Row: Phase + Targets + Import/Export */}
        <div className="flex items-center gap-2">
          {activePhase ? (
            <button
              type="button"
              onClick={() => {
                if (phaseProgress?.isEnded) {
                  setEndPhaseOpen(true);
                } else {
                  setPhaseQuickOpen(true);
                }
              }}
              className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-control border border-line hover:border-line-strong text-[12px] font-medium text-ink inline-flex items-center gap-1.5 tabular-nums transition-colors truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Calendar className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
              <span className="truncate">
                {formatPhasePillText(activePhase, phaseTodayIso)}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setPhaseSetupOpen(true)}
              className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-control border border-line hover:border-accent/45 text-[12px] font-medium text-ink inline-flex items-center gap-1.5 transition-colors truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Calendar className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
              <span className="truncate">Set Nutrition Phase</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Macro Targets"
            className="h-10 px-3 rounded-xl bg-control border border-line hover:border-accent/45 text-ink text-[12px] font-medium inline-flex items-center gap-1.5 shrink-0 transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
            <span>Targets</span>
          </button>

          <OverflowMenu
            ariaLabel="Nutrition options"
            buttonClassName="w-10 h-10 min-w-10 min-h-10 rounded-xl bg-control border border-line flex items-center justify-center text-muted hover:text-ink hover:border-line-strong transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            items={[
              ...(activePhase
                ? [
                    {
                      id: 'new-phase',
                      label: 'New Nutrition Phase',
                      icon: <Calendar className="w-3.5 h-3.5 text-muted" />,
                      onSelect: () => setPhaseSetupOpen(true),
                    },
                  ]
                : []),
              {
                id: 'import',
                label: 'Import JSON / AI',
                icon: <Share2 className="w-3.5 h-3.5 text-muted" />,
                onSelect: () => setShareState({ open: true, tab: 'import' }),
              },
              {
                id: 'export',
                label: 'Export Library',
                icon: <Share2 className="w-3.5 h-3.5 text-muted" />,
                onSelect: () => setShareState({ open: true, tab: 'export' }),
              },
            ]}
          />
        </div>

        {/* End-of-Phase Prompt Banner */}
        {activePhase && phaseProgress?.isEnded && !endPromptDismissed && (
          <div className="rounded-2xl bg-surface border border-line p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-ink truncate">
                {activePhase.name} complete
              </p>
              <p className="text-[12px] text-muted">
                Continue this phase, switch plans, or ramp to maintenance.
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setEndPromptDismissed(true)}
                className="h-9 px-2.5 rounded-xl text-[12px] font-medium text-muted hover:text-ink transition-colors"
              >
                Later
              </button>
              <button
                type="button"
                onClick={() => setEndPhaseOpen(true)}
                className="h-9 px-3 rounded-xl bg-control border border-line hover:border-line-strong text-ink text-[12px] font-semibold transition-colors"
              >
                Next Step
              </button>
            </div>
          </div>
        )}

        {/* Stall & Fuel Feedback Banner */}
        {stallFeedback && !stallDismissed && (
          <div className="rounded-2xl bg-surface border border-line p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-ink tabular-nums">
                {stallFeedback.headline}
              </p>
              <p className="text-[12px] text-muted tabular-nums">
                {stallFeedback.detail}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setStallDismissed(true)}
                className="h-9 px-2.5 rounded-xl text-[12px] font-medium text-muted hover:text-ink transition-colors"
              >
                Dismiss
              </button>
              <button
                type="button"
                disabled={applyingStall}
                onClick={() => void handleApplyStallFeedback()}
                className="h-9 px-3 rounded-xl bg-control border border-line hover:border-line-strong text-ink text-[12px] font-semibold transition-colors disabled:opacity-60"
              >
                {applyingStall ? 'Applying…' : 'Apply'}
              </button>
            </div>
          </div>
        )}

        {showTdeeOnboarding && (
          <section
            data-testid="tdee-onboarding-card"
            className="rounded-2xl bg-accent-tint border border-accent/35 p-4 flex items-center justify-between gap-3"
          >
            <div className="min-w-0 space-y-0.5">
              <div className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-accent">
                <Calculator className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Set Up Your Macros</span>
              </div>
              <p className="text-[12px] text-ink">
                Personalise your daily targets from your body weight, muscle mass, and activity.
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={dismissTdeePrompt}
                className="h-9 px-2.5 rounded-xl text-[12px] font-medium text-muted hover:text-ink transition-colors"
              >
                Skip
              </button>
              <button
                type="button"
                onClick={() => setTdeeModalOpen(true)}
                className="h-9 px-3 rounded-xl bg-accent text-on-accent text-[12px] font-semibold hover:brightness-105 transition-transform active:scale-[0.98]"
              >
                Calculate
              </button>
            </div>
          </section>
        )}

        <DailyIntakeSummary
          totals={totals}
          resolvedTargets={resolvedTargets}
          customNutrients={preferences.custom_nutrients ?? []}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenQuickLog={openLogMacros}
        />

        {preferences.nutrition_mode === 'meal_plan' ? (
          <>
            <div
              role="tablist"
              aria-label="Nutrition sections"
              onKeyDown={(e) => {
                if (
                  e.key !== 'ArrowRight' &&
                  e.key !== 'ArrowLeft' &&
                  e.key !== 'Home' &&
                  e.key !== 'End'
                ) {
                  return;
                }
                e.preventDefault();
                const ids = ['today', 'meals', 'ingredients'] as const;
                const idx = ids.indexOf(subTab);
                const nextIdx =
                  e.key === 'Home'
                    ? 0
                    : e.key === 'End'
                    ? ids.length - 1
                    : e.key === 'ArrowRight'
                    ? (idx + 1) % ids.length
                    : (idx - 1 + ids.length) % ids.length;
                const nextId = ids[nextIdx];
                setSubTab(nextId);
                const tabEl = e.currentTarget.querySelector<HTMLButtonElement>(
                  `#nutrition-tab-${nextId}`
                );
                tabEl?.focus();
              }}
              className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-control border border-line"
            >
              {(
                [
                  { id: 'today', label: 'Today', icon: Clock },
                  { id: 'meals', label: 'Meals', icon: Utensils },
                  { id: 'ingredients', label: 'Ingredients', icon: Apple },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                const active = subTab === t.id;
                return (
                  <button
                    key={t.id}
                    id={`nutrition-tab-${t.id}`}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-controls={`nutrition-panel-${t.id}`}
                    tabIndex={active ? 0 : -1}
                    onClick={() => setSubTab(t.id)}
                    className={`h-10 rounded-[10px] text-[12px] flex items-center justify-center gap-1.5 transition-colors touch-manipulation tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      active
                        ? 'bg-surface border border-accent/40 text-accent font-semibold'
                        : 'border border-transparent text-muted font-medium hover:text-ink'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="truncate">{t.label}</span>
                  </button>
                );
              })}
            </div>

            <div
              id={`nutrition-panel-${subTab}`}
              role="tabpanel"
              aria-labelledby={`nutrition-tab-${subTab}`}
            >
            {subTab === 'today' && (
              <DailyMealExecution
                scheduledMeals={scheduledMeals}
                nextMeal={nextMeal}
                hasAnyMeals={meals.length > 0}
                undoState={undoState}
                onCompleteMeal={handleCompleteScheduledMeal}
                onUndoMeal={handleUndoMeal}
                onUnlogMeal={handleUnlogScheduledMeal}
                onBuildMeal={() => {
                  setEditingMeal(null);
                  setMealModalOpen(true);
                }}
                onImportJson={() => setShareState({ open: true, tab: 'import' })}
              />
            )}

            {subTab === 'meals' && (
              <SavedMealsTab
                mealsWithMeta={allMealsWithMeta}
                macroProfiles={preferences.macro_schedule?.profiles ?? []}
                onNewMeal={() => {
                  setEditingMeal(null);
                  setMealModalOpen(true);
                }}
                onEditMeal={(meal) => {
                  setEditingMeal(meal);
                  setMealModalOpen(true);
                }}
                onDeleteMeal={handleDeleteMeal}
                onExportMeal={(mealId) =>
                  setShareState({ open: true, tab: 'export', singleMealId: mealId })
                }
                onOpenImport={() => setShareState({ open: true, tab: 'import' })}
              />
            )}

            {subTab === 'ingredients' && (
              <IngredientLibraryTab
                foodItems={foodItems}
                onNewIngredient={() => {
                  setEditingFood(null);
                  setFoodModalOpen(true);
                }}
                onEditIngredient={(fi) => {
                  setEditingFood(fi);
                  setFoodModalOpen(true);
                }}
                onDeleteIngredient={handleDeleteIngredient}
                onOpenImport={() => setShareState({ open: true, tab: 'import' })}
              />
            )}
            </div>
          </>
        ) : (
          <OverallMacroQuickLogger
            userId={userId}
            todayStr={todayStr}
            onLogged={upsertNutritionLog}
            onError={setActionError}
          />
        )}

        <TodayNutritionLogsCard todayLogs={todayLogs} onEditLog={setEditingLog} />

        <NutritionAdherenceChart logs={logs} />
      </div>

      {foodModalOpen && (
        <FoodItemModal
          isOpen={foodModalOpen}
          editingItem={editingFood}
          onClose={() => {
            setFoodModalOpen(false);
            setEditingFood(null);
          }}
          onSaved={(saved) => {
            const prevFood = editingFood ?? foodById.get(saved.id) ?? null;
            upsertFoodItem(saved);
            setFoodModalOpen(false);
            setEditingFood(null);

            if (prevFood) {
              const adjustments = computeTodayLogAdjustmentsForFoodEdit({
                prevFood,
                nextFood: saved,
                todayLogs,
                mealIngredients,
              });
              void applyTodayAdjustments(saved.name, adjustments);
            }
          }}
        />
      )}

      {mealModalOpen && (
        <MealBuilderModal
          isOpen={mealModalOpen}
          editingMeal={editingMeal}
          existingIngredients={
            editingMeal ? mealIngredients.filter((i) => i.meal_id === editingMeal.id) : []
          }
          existingSchedule={
            editingMeal
              ? mealSchedules.find((s) => s.meal_id === editingMeal.id) ?? null
              : null
          }
          foodItems={foodItems}
          onClose={() => {
            setMealModalOpen(false);
            setEditingMeal(null);
          }}
          onOpenNewIngredient={() => {
            setEditingFood(null);
            setFoodModalOpen(true);
          }}
          onSaved={({ meal, ingredients, schedule }) => {
            const prevMeta = editingMeal
              ? allMealsWithMeta.find((m) => m.meal.id === editingMeal.id)
              : null;
            const nextResolved = ingredients
              .map((i) => ({
                quantity: Number(i.quantity) || 1,
                foodItem: foodById.get(i.food_item_id)!,
              }))
              .filter((r) => Boolean(r.foodItem));
            const nextTotals = computeMealTotals(nextResolved);

            upsertMeal(meal, ingredients, schedule);
            setMealModalOpen(false);
            setEditingMeal(null);

            if (prevMeta) {
              const adjustments = computeTodayLogAdjustmentsForMealEdit({
                mealId: meal.id,
                nextMealName: meal.name,
                prevTotals: prevMeta.totals,
                nextTotals,
                todayLogs,
              });
              void applyTodayAdjustments(meal.name, adjustments);
            }
          }}
        />
      )}

      <ModalSheet
        isOpen={Boolean(pendingMacroSync)}
        onClose={() => setPendingMacroSync(null)}
        title="Today's Macros Adjusted"
        subtitle={
          pendingMacroSync
            ? `${pendingMacroSync.sourceName} is already logged today`
            : undefined
        }
        icon={<RotateCcw className="w-4 h-4 text-accent shrink-0" />}
        closeLabel="Keep adjusted macros"
      >
        {pendingMacroSync && (
          <div className="space-y-4">
            <p className="text-[13px] text-muted">
              Updated today&apos;s logged totals to match your saved changes. Want to keep the new totals or revert back to what was already logged?
            </p>

            <div className="space-y-2">
              {pendingMacroSync.adjustments.map((adj) => (
                <div
                  key={adj.before.id}
                  className="rounded-xl bg-control border border-line p-3 space-y-1.5 tabular-nums"
                >
                  <div className="text-[13px] font-semibold text-ink truncate">
                    {adj.after.label}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[12px] text-muted">
                    <span>Old logged</span>
                    <span>
                      <UnitDisplay
                        type="energy"
                        value={adj.before.energy_kcal}
                        primaryClassName="font-medium text-muted tabular-nums"
                        secondaryClassName="hidden"
                      />{' '}
                      · P {Math.round(adj.before.protein_g)}g · C{' '}
                      {Math.round(adj.before.carbs_g)}g · F{' '}
                      {Math.round(adj.before.fat_g)}g
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[12px] text-ink">
                    <span className="text-accent font-medium">Adjusted</span>
                    <span className="font-semibold">
                      <UnitDisplay
                        type="energy"
                        value={adj.after.energy_kcal}
                        primaryClassName="font-semibold text-ink tabular-nums"
                        secondaryClassName="hidden"
                      />{' '}
                      · P {Math.round(adj.after.protein_g)}g · C{' '}
                      {Math.round(adj.after.carbs_g)}g · F{' '}
                      {Math.round(adj.after.fat_g)}g
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={pendingMacroSync.reverting}
                onClick={() => void handleRevertTodayAdjustments()}
                className="h-12 px-3 rounded-xl bg-control border border-line hover:border-line-strong text-ink text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {pendingMacroSync.reverting ? 'Reverting…' : 'Keep Old Macros'}
                </span>
              </button>
              <button
                type="button"
                disabled={pendingMacroSync.reverting}
                onClick={() => setPendingMacroSync(null)}
                className="h-12 px-3 rounded-xl bg-accent text-on-accent text-[13px] font-semibold hover:brightness-105 transition-transform active:scale-[0.98] disabled:opacity-60"
              >
                Keep Adjusted
              </button>
            </div>
          </div>
        )}
      </ModalSheet>

      {editingLog && (
        <EditNutritionLogModal
          log={editingLog}
          onClose={() => setEditingLog(null)}
          onUpdated={(updated) => {
            upsertNutritionLog(updated);
            setEditingLog(null);
          }}
          onDeleted={(deletedId) => {
            removeNutritionLog(deletedId);
            setEditingLog(null);
          }}
        />
      )}

      <ModalSheet
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Targets & Macro Modes"
        icon={<SlidersHorizontal className="w-4 h-4 text-accent shrink-0" />}
        closeLabel="Close nutrition settings"
        maxWidthClass="max-w-xl"
        surfaceClass="bg-canvas"
        bodyClassName="flex-1 overflow-y-auto p-3.5"
      >
        <NutritionSettingsPanel />
      </ModalSheet>

      <TdeeSetupModal
        isOpen={tdeeModalOpen}
        onClose={() => setTdeeModalOpen(false)}
        onSaved={dismissTdeePrompt}
        onStartPhase={async (input) => {
          await startPhase(input);
          setEndPromptDismissed(false);
        }}
      />

      {shareState.open && (
        <NutritionShareModal
          isOpen={shareState.open}
          initialTab={shareState.tab}
          singleMealId={shareState.singleMealId}
          onClose={() => setShareState({ open: false, tab: 'import' })}
        />
      )}

      <PhaseSetupModal
        isOpen={phaseSetupOpen}
        onClose={() => setPhaseSetupOpen(false)}
        templates={phaseTemplates}
        busy={phaseBusy}
        nutritionLogs={logs}
        stalledCount={stalledInfo.stalledCount}
        todayIso={phaseTodayIso}
        onSave={async (input) => {
          await startPhase(input);
          setPhaseSetupOpen(false);
          setEndPromptDismissed(false);
        }}
      />

      <PhaseQuickActionSheet
        isOpen={phaseQuickOpen}
        onClose={() => setPhaseQuickOpen(false)}
        phase={activePhase}
        todayIso={phaseTodayIso}
        busy={phaseBusy}
        onTogglePause={togglePausePhase}
        onAdjustWeeks={extendPhaseWeeks}
        onUpdateTargets={updatePhaseTargets}
        onSwitchPhase={() => {
          setPhaseQuickOpen(false);
          setPhaseSetupOpen(true);
        }}
        onOpenEndFlow={() => {
          setPhaseQuickOpen(false);
          setEndPhaseOpen(true);
        }}
      />

      <EndOfPhaseModal
        isOpen={endPhaseOpen}
        onClose={() => setEndPhaseOpen(false)}
        phase={activePhase}
        busy={phaseBusy}
        onExtendWeeks={async (weeks) => {
          await extendPhaseWeeks(weeks);
          setEndPhaseOpen(false);
        }}
        onSwitchToSetup={() => {
          setEndPhaseOpen(false);
          setPhaseSetupOpen(true);
        }}
        onStartRamp={async (input) => {
          await startPhase(input);
          setEndPhaseOpen(false);
          setEndPromptDismissed(false);
        }}
        onStartQueued={async () => {
          await startQueuedPhase();
          setEndPhaseOpen(false);
          setEndPromptDismissed(false);
        }}
      />
    </AppShell>
  );
}
