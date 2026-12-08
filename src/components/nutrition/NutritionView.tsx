'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Calendar,
  Clock,
  Package,
  Settings,
  Share2,
  SlidersHorizontal,
  Utensils,
} from 'lucide-react';
import { DailyIntakeSummary } from '@/components/nutrition/DailyIntakeSummary';
import { DailyMealExecution } from '@/components/nutrition/DailyMealExecution';
import { EditNutritionLogModal } from '@/components/nutrition/EditNutritionLogModal';
import { FoodItemModal } from '@/components/nutrition/FoodItemModal';
import { IngredientLibraryTab } from '@/components/nutrition/IngredientLibraryTab';
import { MealBuilderModal } from '@/components/nutrition/MealBuilderModal';
import { NutritionAdherenceChart } from '@/components/nutrition/NutritionAdherenceChart';
import {
  EndOfPhaseModal,
  PhaseQuickActionSheet,
  PhaseSetupModal,
} from '@/components/nutrition/NutritionPhaseModals';
import { NutritionSettingsPanel } from '@/components/nutrition/NutritionSettingsPanel';
import { NutritionShareModal } from '@/components/nutrition/NutritionShareModal';
import { OverallMacroQuickLogger } from '@/components/nutrition/OverallMacroQuickLogger';
import { SavedMealsTab } from '@/components/nutrition/SavedMealsTab';
import { TodayNutritionLogsCard } from '@/components/nutrition/TodayNutritionLogsCard';
import { useAppData } from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { useQuickActions } from '@/components/providers/QuickActionProvider';
import { AppShell } from '@/components/shell/AppShell';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { OverflowMenu } from '@/components/ui/OverflowMenu';
import {
  aggregateDailyNutrition,
  computeMealTotals,
  getResolvedMacroTargets,
  getScheduledMealsForDate,
  type ScheduledMealItem,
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
} from '@/lib/nutritionMutations';
import { getTodayIsoDate } from '@/lib/schedule';
import { createClient } from '@/lib/supabase/client';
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
  const [phaseSetupOpen, setPhaseSetupOpen] = useState(false);
  const [phaseQuickOpen, setPhaseQuickOpen] = useState(false);
  const [endPhaseOpen, setEndPhaseOpen] = useState(false);
  const [endPromptDismissed, setEndPromptDismissed] = useState(false);
  const [stallDismissed, setStallDismissed] = useState(false);
  const [applyingStall, setApplyingStall] = useState(false);
  const [shareState, setShareState] = useState<{
    open: boolean;
    tab: 'import' | 'export' | 'ai';
    singleMealId?: string;
  }>({ open: false, tab: 'import' });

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

  return (
    <AppShell
      title="Nutrition"
      subtitle={preferences.nutrition_mode === 'meal_plan' ? 'Meal Plan' : 'Macros'}
      rightSlot={
        <div className="flex items-center gap-1.5">
          <OverflowMenu
            ariaLabel="Nutrition JSON import and export"
            items={[
              {
                id: 'import',
                label: 'Import JSON / AI',
                icon: <Share2 className="w-3.5 h-3.5 text-positive" />,
                onSelect: () => setShareState({ open: true, tab: 'import' }),
              },
              {
                id: 'export',
                label: 'Export Library',
                icon: <Share2 className="w-3.5 h-3.5 text-accent" />,
                onSelect: () => setShareState({ open: true, tab: 'export' }),
              },
            ]}
          />
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Macro Targets"
            className="min-h-12 px-3 rounded-xl bg-surface border border-line text-ink text-[12px] font-medium inline-flex items-center gap-1.5 hover:border-line-strong transition-transform active:scale-95"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-accent" />
            <span>Targets</span>
          </button>
          <Link
            href="/settings?section=nutrition"
            aria-label="Nutrition Settings"
            className="w-12 h-12 min-w-12 min-h-12 rounded-xl bg-surface border border-line flex items-center justify-center text-muted hover:text-ink transition-colors"
          >
            <Settings className="w-4 h-4" />
          </Link>
        </div>
      }
    >
      <div className="space-y-4">
        {actionError && (
          <div className="rounded-xl bg-danger/10 border border-danger/35 px-3 py-2 text-[12px] text-danger">
            {actionError}
          </div>
        )}

        {/* Active Nutrition Phase Strip */}
        <div className="flex items-center justify-between gap-2">
          {activePhase ? (
            <>
              <button
                type="button"
                onClick={() => {
                  if (phaseProgress?.isEnded) {
                    setEndPhaseOpen(true);
                  } else {
                    setPhaseQuickOpen(true);
                  }
                }}
                className="min-h-10 max-w-full px-3 py-1.5 rounded-full bg-surface border border-line hover:border-line-strong text-[12px] font-medium text-ink inline-flex items-center gap-1.5 tabular-nums transition-colors truncate"
              >
                <Calendar className="w-3.5 h-3.5 text-accent shrink-0" />
                <span className="truncate">
                  {formatPhasePillText(activePhase, phaseTodayIso)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setPhaseSetupOpen(true)}
                className="min-h-10 px-3 rounded-full bg-surface border border-line hover:border-line-strong text-[12px] font-medium text-muted hover:text-ink shrink-0 transition-colors"
              >
                New Plan
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setPhaseSetupOpen(true)}
              className="min-h-10 px-3.5 py-1.5 rounded-full bg-surface border border-line hover:border-line-strong text-[12px] font-medium text-ink inline-flex items-center gap-1.5 transition-colors"
            >
              <Calendar className="w-3.5 h-3.5 text-accent shrink-0" />
              <span>Set Nutrition Phase</span>
            </button>
          )}
        </div>

        {/* End-of-Phase Prompt Banner */}
        {activePhase && phaseProgress?.isEnded && !endPromptDismissed && (
          <div className="rounded-2xl bg-surface border border-accent/40 p-3.5 flex items-center justify-between gap-3">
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
                className="min-h-10 px-2.5 rounded-xl text-[12px] font-medium text-muted hover:text-ink"
              >
                Later
              </button>
              <button
                type="button"
                onClick={() => setEndPhaseOpen(true)}
                className="min-h-10 px-3 rounded-xl bg-accent text-accent-fg text-[12px] font-semibold"
              >
                Next Step
              </button>
            </div>
          </div>
        )}

        {/* Stall & Fuel Feedback Banner */}
        {stallFeedback && !stallDismissed && (
          <div className="rounded-2xl bg-surface border border-line-strong p-3.5 flex items-center justify-between gap-3">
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
                className="min-h-10 px-2.5 rounded-xl text-[12px] font-medium text-muted hover:text-ink"
              >
                Dismiss
              </button>
              <button
                type="button"
                disabled={applyingStall}
                onClick={() => void handleApplyStallFeedback()}
                className="min-h-10 px-3 rounded-xl bg-accent text-accent-fg text-[12px] font-semibold disabled:opacity-60"
              >
                {applyingStall ? 'Applying...' : 'Apply'}
              </button>
            </div>
          </div>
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
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-surface border border-line">
              {(
                [
                  { id: 'today', label: 'Today', icon: Clock },
                  { id: 'meals', label: `Meals (${meals.length})`, icon: Utensils },
                  { id: 'ingredients', label: `Items (${foodItems.length})`, icon: Package },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                const active = subTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSubTab(t.id)}
                    className={`min-h-12 rounded-xl text-[13px] font-medium flex items-center justify-center gap-1.5 transition-all active:scale-95 ${
                      active
                        ? 'bg-canvas border border-line-strong text-positive font-semibold'
                        : 'text-muted'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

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
            upsertFoodItem(saved);
            setFoodModalOpen(false);
            setEditingFood(null);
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
            upsertMeal(meal, ingredients, schedule);
            setMealModalOpen(false);
            setEditingMeal(null);
          }}
        />
      )}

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
