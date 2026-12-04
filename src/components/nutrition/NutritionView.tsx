'use client';

import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Clock,
  Edit3,
  Flame,
  Package,
  Plus,
  RotateCcw,
  Search,
  Share2,
  SlidersHorizontal,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { AppShell } from '@/components/shell/AppShell';
import { useAppData } from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { useQuickActions } from '@/components/providers/QuickActionProvider';
import { FoodItemModal } from '@/components/nutrition/FoodItemModal';
import { MealBuilderModal } from '@/components/nutrition/MealBuilderModal';
import { EditNutritionLogModal } from '@/components/nutrition/EditNutritionLogModal';
import { NutritionAdherenceChart } from '@/components/nutrition/NutritionAdherenceChart';
import { NutritionSettingsPanel } from '@/components/nutrition/NutritionSettingsPanel';
import { NutritionShareModal } from '@/components/nutrition/NutritionShareModal';
import { NumericInput } from '@/components/ui/NumericInput';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import { accentColorVar } from '@/lib/accentColors';
import { createClient } from '@/lib/supabase/client';
import { useUndoToast } from '@/lib/useUndoToast';
import {
  aggregateDailyNutrition,
  computeMealTotals,
  formatTimeShort,
  getResolvedMacroTargets,
  getScheduledMealsForDate,
  MEAL_SLOT_LABELS,
  type ScheduledMealItem,
} from '@/lib/nutrition';
import {
  deleteFoodItem,
  deleteMeal,
  deleteNutritionLog,
  logCustomNutritionEntry,
  logScheduledMeal,
} from '@/lib/nutritionMutations';
import { getTodayIsoDate } from '@/lib/schedule';
import { kjToKcal } from '@/lib/units';
import type { FoodItem, Meal, NutritionLog } from '@/types/database';

type MealPlanSubTab = 'today' | 'meals' | 'ingredients';

export function NutritionView() {
  const { preferences } = usePreferences();
  const { openLogMacros } = useQuickActions();
  const {
    userId,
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
  const [ingSearch, setIngSearch] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  // Modals
  const [foodModalOpen, setFoodModalOpen] = useState(false);
  const [editingFood, setEditingFood] = useState<FoodItem | null>(null);
  const [mealModalOpen, setMealModalOpen] = useState(false);
  const [editingMeal, setEditingMeal] = useState<Meal | null>(null);
  const [editingLog, setEditingLog] = useState<NutritionLog | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shareState, setShareState] = useState<{
    open: boolean;
    tab: 'import' | 'export' | 'ai';
    singleMealId?: string;
  }>({ open: false, tab: 'import' });

  // Mode B inline fast logger state
  const [entryMode, setEntryMode] = useState<'meal' | 'totals'>('meal');
  const [quickLabel, setQuickLabel] = useState('');
  const [quickEnergy, setQuickEnergy] = useState(500);
  const [quickProtein, setQuickProtein] = useState(40);
  const [quickCarbs, setQuickCarbs] = useState(50);
  const [quickFat, setQuickFat] = useState(15);
  const [quickMicros, setQuickMicros] = useState<Record<string, number>>({});
  const [quickEstimated, setQuickEstimated] = useState(false);
  const [savingQuick, setSavingQuick] = useState(false);

  const { undoState, showUndo, clearUndo } = useUndoToast();

  const todayStr = getTodayIsoDate();

  const foodById = useMemo(() => new Map(foodItems.map((f) => [f.id, f])), [foodItems]);

  const todayLogs = useMemo(
    () => logs.filter((l) => l.logged_date === todayStr),
    [logs, todayStr]
  );

  const totals = useMemo(() => aggregateDailyNutrition(todayLogs), [todayLogs]);

  const scheduledMeals = useMemo(
    () =>
      getScheduledMealsForDate(
        meals,
        mealIngredients,
        foodById,
        mealSchedules,
        todayLogs,
        todayStr
      ),
    [foodById, mealIngredients, mealSchedules, meals, todayLogs, todayStr]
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
        ingredients: ings,
        schedule,
        totals: computeMealTotals(resolved),
      };
    });
  }, [foodById, mealIngredients, mealSchedules, meals]);

  const filteredIngredients = useMemo(() => {
    const q = ingSearch.trim().toLowerCase();
    if (!q) return foodItems;
    return foodItems.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        (f.brand ?? '').toLowerCase().includes(q)
    );
  }, [foodItems, ingSearch]);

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

  const handleQuickOverallSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingQuick(true);
    setActionError(null);
    try {
      const supabase = createClient();
      const rawEnergy = Math.max(0, quickEnergy || 0);
      const baseKcal =
        preferences.primary_energy_unit === 'kj' ? kjToKcal(rawEnergy) : rawEnergy;

      const micros: Record<string, number> = {};
      for (const def of preferences.custom_nutrients ?? []) {
        const val = quickMicros[def.key];
        if (Number.isFinite(val) && val > 0) micros[def.key] = val;
      }

      const created = await logCustomNutritionEntry(supabase, userId, {
        logged_date: todayStr,
        entry_type: 'macro_log',
        label:
          entryMode === 'totals'
            ? 'Daily Macro Adjustment'
            : quickLabel.trim() || 'Quick Meal Entry',
        energy_kcal: Number(baseKcal.toFixed(2)),
        protein_g: Math.max(0, quickProtein || 0),
        carbs_g: Math.max(0, quickCarbs || 0),
        fat_g: Math.max(0, quickFat || 0),
        micros,
        is_estimated: quickEstimated,
      });

      upsertNutritionLog(created);
      setQuickLabel('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to log entry.');
    } finally {
      setSavingQuick(false);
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

  const resolvedTargets = useMemo(
    () => getResolvedMacroTargets(preferences, todayStr),
    [preferences, todayStr]
  );

  const energyPct =
    resolvedTargets.energy_kcal > 0
      ? Math.min(100, Math.round((totals.energy_kcal / resolvedTargets.energy_kcal) * 100))
      : 0;

  return (
    <AppShell
      title="Nutrition"
      subtitle={
        preferences.nutrition_mode === 'meal_plan' ? 'Meal Plan' : 'Macro Tracking'
      }
      rightSlot={
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShareState({ open: true, tab: 'import' })}
            aria-label="Import or export meals JSON"
            className="h-9 px-2.5 rounded-xl bg-surface border border-line text-ink text-[11px] font-mono font-medium inline-flex items-center gap-1.5 hover:border-line-strong"
          >
            <Share2 className="w-3.5 h-3.5 text-positive" />
            <span>JSON</span>
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Nutrition Settings"
            className="h-9 px-2.5 rounded-xl bg-surface border border-line text-ink text-[11px] font-mono font-medium inline-flex items-center gap-1.5 hover:border-line-strong"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-accent" />
            <span>Targets</span>
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {actionError && (
          <div className="rounded-xl bg-danger/10 border border-danger/35 px-3 py-2 text-[12px] text-danger">
            {actionError}
          </div>
        )}

        {/* Daily Intake Summary */}
        <section className="rounded-2xl bg-surface border border-line p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Flame className="w-4 h-4 text-danger shrink-0" />
              <span className="text-[12px] font-mono uppercase tracking-wider text-muted">
                Today&apos;s Intake
              </span>
            </div>
            <span className="text-[11px] font-mono text-positive shrink-0">
              Target{' '}
              <UnitDisplay
                type="energy"
                value={resolvedTargets.energy_kcal}
                className="text-[11px]"
              />
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="px-2.5 py-1 rounded-lg bg-canvas border border-line text-[10px] font-mono uppercase hover:border-line-strong"
              style={{
                color: resolvedTargets.profileName
                  ? accentColorVar(resolvedTargets.profileColor)
                  : 'var(--text-muted)',
              }}
            >
              {resolvedTargets.profileName ?? 'Default Targets'} · Edit
            </button>

            <button
              type="button"
              onClick={openLogMacros}
              className="h-8 px-2.5 rounded-lg bg-danger/15 border border-danger/40 text-danger text-[11px] font-mono font-medium inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Log</span>
            </button>
          </div>

          <div className="flex items-baseline justify-between">
            <UnitDisplay
              type="energy"
              value={totals.energy_kcal}
              primaryClassName="text-2xl font-mono font-semibold text-ink tabular-nums"
              secondaryClassName="text-sm font-mono text-muted tabular-nums"
            />
            <span className="text-[12px] font-mono text-muted">{energyPct}%</span>
          </div>

          <div className="h-1.5 rounded-full bg-canvas overflow-hidden border border-line">
            <div
              className="h-full rounded-full bg-positive transition-all duration-300"
              style={{ width: `${energyPct}%` }}
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[
              {
                label: 'Protein',
                val: totals.protein_g,
                target: resolvedTargets.protein_g,
                color: 'var(--accent-cyan)',
              },
              {
                label: 'Carbs',
                val: totals.carbs_g,
                target: resolvedTargets.carbs_g,
                color: 'var(--accent-lime)',
              },
              {
                label: 'Fat',
                val: totals.fat_g,
                target: resolvedTargets.fat_g,
                color: 'var(--accent-coral)',
              },
            ].map((m) => {
              const pct =
                m.target > 0 ? Math.min(100, Math.round((m.val / m.target) * 100)) : 0;
              return (
                <div
                  key={m.label}
                  className="rounded-xl bg-canvas border border-line p-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[10px] font-mono uppercase">
                    <span style={{ color: m.color }}>{m.label}</span>
                    <span className="text-muted">{pct}%</span>
                  </div>
                  <div className="text-[13px] font-mono font-semibold text-ink tabular-nums">
                    {Math.round(m.val)}/{Math.round(m.target)}g
                  </div>
                  <div className="h-1 rounded-full bg-surface overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${pct}%`, backgroundColor: m.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {(preferences.custom_nutrients ?? []).length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-0.5">
              {preferences.custom_nutrients.map((def) => {
                const val = totals.micros[def.key] ?? 0;
                const dayTarget = resolvedTargets.custom_targets[def.key] ?? def.target;
                const pct =
                  dayTarget > 0 ? Math.min(100, Math.round((val / dayTarget) * 100)) : 0;
                const hex = accentColorVar(def.color);
                return (
                  <div
                    key={def.key}
                    className="rounded-xl bg-canvas border border-line px-2.5 py-2 space-y-1"
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono">
                      <span className="text-muted truncate">{def.label}</span>
                      <span className="text-ink tabular-nums">
                        {Math.round(val)}/{Math.round(dayTarget)}
                        {def.unit}
                      </span>
                    </div>
                    <div className="h-1 rounded-full bg-surface overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, backgroundColor: hex }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* MODE A: DAILY MEAL & INGREDIENT BUILDER */}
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
                    className={`h-9 rounded-xl text-[12px] font-medium flex items-center justify-center gap-1.5 transition-colors ${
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
              <div className="space-y-4">
                {/* Next Meal Highlight Card with Swipe & 4s Undo */}
                <section className="relative overflow-hidden rounded-2xl bg-surface border border-line p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-positive">
                      Next Scheduled Meal
                    </span>
                    {nextMeal?.schedule.scheduled_time && (
                      <span className="text-[11px] font-mono text-muted">
                        {formatTimeShort(nextMeal.schedule.scheduled_time)}
                      </span>
                    )}
                  </div>

                  {nextMeal ? (
                    <motion.div
                      drag="x"
                      dragConstraints={{ left: 0, right: 120 }}
                      dragElastic={0.2}
                      onDragEnd={(_e, info) => {
                        if (info.offset.x > 70) {
                          void handleCompleteScheduledMeal(nextMeal);
                        }
                      }}
                      className="rounded-xl bg-canvas border border-line p-3.5 space-y-2.5 cursor-grab active:cursor-grabbing"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-[15px] font-semibold text-ink">
                            {nextMeal.meal.name}
                          </div>
                          <div className="text-[11px] font-mono text-muted mt-0.5">
                            {MEAL_SLOT_LABELS[nextMeal.meal.meal_slot]} · P{' '}
                            {Math.round(nextMeal.totals.protein_g)}g · C{' '}
                            {Math.round(nextMeal.totals.carbs_g)}g · F{' '}
                            {Math.round(nextMeal.totals.fat_g)}g
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleCompleteScheduledMeal(nextMeal)}
                          className="h-9 px-3 rounded-xl bg-positive text-on-positive text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Complete</span>
                        </button>
                      </div>

                      <div className="flex items-center justify-between text-[11px] font-mono pt-1 border-t border-line">
                        <span className="text-muted truncate">
                          {nextMeal.ingredients
                            .map((i) => `${i.quantity}× ${i.foodItem.name}`)
                            .join(', ')}
                        </span>
                        <UnitDisplay
                          type="energy"
                          value={nextMeal.totals.energy_kcal}
                          className="text-[12px] shrink-0"
                        />
                      </div>
                    </motion.div>
                  ) : (
                    <div className="rounded-xl bg-canvas border border-dashed border-line-strong p-3.5 flex items-center justify-between gap-3">
                      <span className="text-[12px] text-muted">
                        {scheduledMeals.length > 0
                          ? 'All scheduled meals completed today.'
                          : 'No meals scheduled for today.'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMeal(null);
                          setMealModalOpen(true);
                        }}
                        className="text-[11px] font-mono text-positive"
                      >
                        + Build Meal
                      </button>
                    </div>
                  )}

                  {/* 4s Slide-Up Undo Bar */}
                  <AnimatePresence>
                    {undoState && (
                      <motion.div
                        initial={{ y: '100%', opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: '100%', opacity: 0 }}
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-x-0 bottom-0 bg-elevated border-t border-positive/45 px-4 py-2.5 flex items-center justify-between gap-2"
                      >
                        <span className="text-[12px] font-mono text-ink truncate">
                          Logged {undoState.mealName}
                        </span>
                        <button
                          type="button"
                          onClick={handleUndoMeal}
                          className="px-2.5 py-1 rounded-lg bg-positive text-on-positive text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Undo</span>
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </section>

                {/* Chronological Schedule */}
                {scheduledMeals.length > 0 && (
                  <section className="rounded-2xl bg-surface border border-line p-4 space-y-2.5">
                    <span className="block text-[12px] font-mono uppercase tracking-wider text-muted">
                      Today&apos;s Schedule ({scheduledMeals.filter((m) => m.isCompleted).length}/
                      {scheduledMeals.length})
                    </span>

                    <div className="space-y-2">
                      {scheduledMeals.map((item) => (
                        <motion.div
                          key={item.meal.id}
                          drag={item.isCompleted ? false : 'x'}
                          dragConstraints={{ left: 0, right: 90 }}
                          dragElastic={0.2}
                          onDragEnd={(_e, info) => {
                            if (info.offset.x > 65 && !item.isCompleted) {
                              void handleCompleteScheduledMeal(item);
                            }
                          }}
                          className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-3 ${
                            item.isCompleted
                              ? 'bg-canvas/60 border-positive/25 opacity-75'
                              : 'bg-canvas border-line'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              {item.schedule.scheduled_time && (
                                <span className="text-[10px] font-mono text-accent">
                                  {formatTimeShort(item.schedule.scheduled_time)}
                                </span>
                              )}
                              <span className="text-[14px] font-medium text-ink truncate">
                                {item.meal.name}
                              </span>
                            </div>
                            <div className="text-[11px] font-mono text-muted">
                              P {Math.round(item.totals.protein_g)}g · C{' '}
                              {Math.round(item.totals.carbs_g)}g · F{' '}
                              {Math.round(item.totals.fat_g)}g
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <UnitDisplay
                              type="energy"
                              value={item.totals.energy_kcal}
                              className="text-[12px]"
                            />
                            {item.isCompleted && item.completedLog ? (
                              <button
                                type="button"
                                onClick={() => handleUnlogScheduledMeal(item.completedLog!.id)}
                                aria-label={`Undo ${item.meal.name}`}
                                className="w-8 h-8 rounded-lg bg-positive/15 border border-positive/45 text-positive flex items-center justify-center"
                              >
                                <Check className="w-4 h-4" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleCompleteScheduledMeal(item)}
                                aria-label={`Complete ${item.meal.name}`}
                                className="w-8 h-8 rounded-lg bg-surface border border-line-strong text-muted hover:text-positive flex items-center justify-center"
                              >
                                <Check className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}

            {subTab === 'meals' && (
              <section className="rounded-2xl bg-surface border border-line p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[12px] font-mono uppercase tracking-wider text-muted">
                    Saved Meals ({allMealsWithMeta.length})
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShareState({ open: true, tab: 'import' })}
                      className="h-9 px-3 rounded-lg bg-canvas border border-line-strong text-ink text-[11px] font-mono inline-flex items-center gap-1.5"
                    >
                      <Share2 className="w-3.5 h-3.5 text-positive" />
                      <span>Import / Export</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingMeal(null);
                        setMealModalOpen(true);
                      }}
                      className="h-9 px-3 rounded-lg bg-positive text-on-positive text-[12px] font-semibold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>New Meal</span>
                    </button>
                  </div>
                </div>

                {allMealsWithMeta.length === 0 ? (
                  <div className="rounded-xl bg-canvas border border-dashed border-line-strong p-4 text-[12px] text-muted text-center">
                    Combine saved ingredients into recurring meals, or import from an AI spreadsheet prompt.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {allMealsWithMeta.map(({ meal, schedule, totals: mTotals }) => (
                      <div
                        key={meal.id}
                        className="rounded-xl bg-canvas border border-line p-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-[14px] font-semibold text-ink truncate">
                            {meal.name}
                          </div>
                          <div className="text-[11px] font-mono text-muted mt-0.5">
                            {MEAL_SLOT_LABELS[meal.meal_slot]}
                            {schedule?.scheduled_time
                              ? ` · ${formatTimeShort(schedule.scheduled_time)}`
                              : ''}{' '}
                            · P {Math.round(mTotals.protein_g)}g C {Math.round(mTotals.carbs_g)}g F{' '}
                            {Math.round(mTotals.fat_g)}g
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <UnitDisplay
                            type="energy"
                            value={mTotals.energy_kcal}
                            className="text-[12px] mr-0.5"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setShareState({
                                open: true,
                                tab: 'export',
                                singleMealId: meal.id,
                              })
                            }
                            aria-label={`Export ${meal.name}`}
                            className="w-9 h-9 rounded-lg bg-surface border border-line flex items-center justify-center text-muted hover:text-positive"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMeal(meal);
                              setMealModalOpen(true);
                            }}
                            aria-label={`Edit ${meal.name}`}
                            className="w-9 h-9 rounded-lg bg-surface border border-line flex items-center justify-center text-muted hover:text-ink"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteMeal(meal.id)}
                            aria-label={`Delete ${meal.name}`}
                            className="w-9 h-9 rounded-lg bg-surface border border-line flex items-center justify-center text-muted hover:text-danger"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {subTab === 'ingredients' && (
              <section className="rounded-2xl bg-surface border border-line p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[12px] font-mono uppercase tracking-wider text-muted">
                    Ingredient Library ({foodItems.length})
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShareState({ open: true, tab: 'import' })}
                      className="h-9 px-3 rounded-lg bg-canvas border border-line-strong text-ink text-[11px] font-mono inline-flex items-center gap-1.5"
                    >
                      <Share2 className="w-3.5 h-3.5 text-positive" />
                      <span>Import / Export</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingFood(null);
                        setFoodModalOpen(true);
                      }}
                      className="h-9 px-3 rounded-lg bg-accent text-on-accent text-[12px] font-semibold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Ingredient</span>
                    </button>
                  </div>
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={ingSearch}
                    onChange={(e) => setIngSearch(e.target.value)}
                    placeholder="Search saved food items…"
                    className="w-full h-10 pl-9 pr-3 rounded-xl bg-canvas border border-line text-[13px] text-ink placeholder:text-muted/60 focus:outline-none focus:border-accent/50"
                  />
                </div>

                {filteredIngredients.length === 0 ? (
                  <div className="rounded-xl bg-canvas border border-dashed border-line-strong p-4 text-[12px] text-muted text-center">
                    No saved ingredients yet.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {filteredIngredients.map((fi) => (
                      <div
                        key={fi.id}
                        className="rounded-xl bg-canvas border border-line px-3 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-[13px] font-medium text-ink truncate">
                            {fi.name}
                            {fi.brand ? (
                              <span className="text-muted font-normal"> · {fi.brand}</span>
                            ) : null}
                          </div>
                          <div className="text-[11px] font-mono text-muted">
                            {fi.serving_size}
                            {fi.serving_unit} · P {Math.round(fi.protein_g)}g C{' '}
                            {Math.round(fi.carbs_g)}g F {Math.round(fi.fat_g)}g
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <UnitDisplay
                            type="energy"
                            value={Number(fi.energy_kcal)}
                            className="text-[12px] mr-0.5"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setEditingFood(fi);
                              setFoodModalOpen(true);
                            }}
                            aria-label={`Edit ${fi.name}`}
                            className="w-9 h-9 rounded-lg bg-surface border border-line flex items-center justify-center text-muted hover:text-ink"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteIngredient(fi.id)}
                            aria-label={`Delete ${fi.name}`}
                            className="w-9 h-9 rounded-lg bg-surface border border-line flex items-center justify-center text-muted hover:text-danger"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        ) : (
          /* MODE B: OVERALL MACROS ONLY FAST LOGGER */
          <section className="rounded-2xl bg-surface border border-line p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-mono uppercase tracking-wider text-muted">
                Fast Macro Logger
              </span>
              <div className="inline-flex rounded-lg bg-canvas border border-line p-0.5">
                <button
                  type="button"
                  onClick={() => setEntryMode('meal')}
                  className={`px-2.5 py-1 rounded-md text-[10px] font-mono ${
                    entryMode === 'meal'
                      ? 'bg-danger text-on-danger font-semibold'
                      : 'text-muted'
                  }`}
                >
                  Quick Meal
                </button>
                <button
                  type="button"
                  onClick={() => setEntryMode('totals')}
                  className={`px-2.5 py-1 rounded-md text-[10px] font-mono ${
                    entryMode === 'totals'
                      ? 'bg-positive text-on-positive font-semibold'
                      : 'text-muted'
                  }`}
                >
                  Add Totals
                </button>
              </div>
            </div>

            <form onSubmit={handleQuickOverallSubmit} className="space-y-2.5">
              {entryMode === 'meal' && (
                <input
                  type="text"
                  value={quickLabel}
                  onChange={(e) => setQuickLabel(e.target.value)}
                  placeholder="Meal name (e.g. Steak & Potatoes)"
                  className="w-full h-10 px-3 rounded-xl bg-canvas border border-line text-[13px] text-ink placeholder:text-muted/60 focus:outline-none focus:border-danger"
                />
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="rounded-xl bg-canvas border border-line p-2.5">
                  <label className="block text-[10px] font-mono uppercase text-muted">
                    Energy ({preferences.primary_energy_unit === 'kj' ? 'kJ' : 'kcal'})
                  </label>
                  <NumericInput
                    integer
                    min={0}
                    max={50000}
                    value={quickEnergy}
                    fallback={quickEnergy}
                    aria-label="Fast energy"
                    onLiveChange={setQuickEnergy}
                    onCommit={setQuickEnergy}
                    className="w-full bg-transparent text-[15px] font-mono font-semibold text-ink focus:outline-none tabular-nums"
                  />
                </div>
                <div className="rounded-xl bg-canvas border border-line p-2.5">
                  <label className="block text-[10px] font-mono uppercase text-accent">
                    Protein (g)
                  </label>
                  <NumericInput
                    min={0}
                    max={1000}
                    decimals={1}
                    value={quickProtein}
                    fallback={quickProtein}
                    aria-label="Fast protein"
                    onLiveChange={setQuickProtein}
                    onCommit={setQuickProtein}
                    className="w-full bg-transparent text-[15px] font-mono font-semibold text-ink focus:outline-none tabular-nums"
                  />
                </div>
                <div className="rounded-xl bg-canvas border border-line p-2.5">
                  <label className="block text-[10px] font-mono uppercase text-positive">
                    Carbs (g)
                  </label>
                  <NumericInput
                    min={0}
                    max={2000}
                    decimals={1}
                    value={quickCarbs}
                    fallback={quickCarbs}
                    aria-label="Fast carbs"
                    onLiveChange={setQuickCarbs}
                    onCommit={setQuickCarbs}
                    className="w-full bg-transparent text-[15px] font-mono font-semibold text-ink focus:outline-none tabular-nums"
                  />
                </div>
                <div className="rounded-xl bg-canvas border border-line p-2.5">
                  <label className="block text-[10px] font-mono uppercase text-danger">
                    Fat (g)
                  </label>
                  <NumericInput
                    min={0}
                    max={1000}
                    decimals={1}
                    value={quickFat}
                    fallback={quickFat}
                    aria-label="Fast fat"
                    onLiveChange={setQuickFat}
                    onCommit={setQuickFat}
                    className="w-full bg-transparent text-[15px] font-mono font-semibold text-ink focus:outline-none tabular-nums"
                  />
                </div>
              </div>

              {(preferences.custom_nutrients ?? []).length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {preferences.custom_nutrients.map((def) => {
                    const val = quickMicros[def.key] ?? 0;
                    return (
                      <div
                        key={def.key}
                        className="rounded-xl bg-canvas border border-line p-2.5"
                      >
                        <label className="block text-[10px] font-mono uppercase text-muted">
                          {def.label} ({def.unit})
                        </label>
                        <NumericInput
                          min={0}
                          max={10000}
                          decimals={1}
                          value={val}
                          fallback={val}
                          placeholder="0"
                          aria-label={`Fast ${def.label}`}
                          onLiveChange={(v) =>
                            setQuickMicros((prev) => ({ ...prev, [def.key]: v }))
                          }
                          onCommit={(v) =>
                            setQuickMicros((prev) => ({ ...prev, [def.key]: v }))
                          }
                          className="w-full bg-transparent text-[14px] font-mono font-semibold text-ink focus:outline-none tabular-nums"
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setQuickEstimated((p) => !p)}
                  className={`h-10 px-3 rounded-xl border text-[11px] font-mono ${
                    quickEstimated
                      ? 'bg-positive/10 border-positive/45 text-positive'
                      : 'bg-canvas border-line text-muted'
                  }`}
                >
                  {quickEstimated ? 'Estimated' : 'Exact'}
                </button>
                <button
                  type="submit"
                  disabled={savingQuick}
                  className="flex-1 h-10 rounded-xl bg-danger text-on-danger text-[13px] font-semibold"
                >
                  {savingQuick ? 'Logging…' : 'Log Entry'}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Logged Entries (Editable & Deletable across both modes) */}
        <section className="rounded-2xl bg-surface border border-line p-4 space-y-2.5">
          <span className="block text-[12px] font-mono uppercase tracking-wider text-muted">
            Logged Today ({todayLogs.length})
          </span>

          {todayLogs.length === 0 ? (
            <div className="rounded-xl bg-canvas border border-dashed border-line-strong p-3.5 text-[12px] text-muted text-center">
              No nutrition entries logged today.
            </div>
          ) : (
            <div className="space-y-2">
              {todayLogs.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl bg-canvas border border-line px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-ink truncate">
                      {item.label}
                    </div>
                    <div className="text-[11px] font-mono text-muted">
                      P {Math.round(item.protein_g)}g · C {Math.round(item.carbs_g)}g · F{' '}
                      {Math.round(item.fat_g)}g{item.is_estimated ? ' · EST' : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <UnitDisplay
                      type="energy"
                      value={Number(item.energy_kcal)}
                      className="text-[12px]"
                    />
                    <button
                      type="button"
                      onClick={() => setEditingLog(item)}
                      aria-label={`Edit ${item.label}`}
                      className="w-8 h-8 rounded-lg bg-surface border border-line flex items-center justify-center text-muted hover:text-accent"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 7/14/30-Day Adherence Analytics Chart */}
        <NutritionAdherenceChart logs={logs} />
      </div>

      {/* Ingredient Modal */}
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

      {/* Meal Builder Modal */}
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

      {/* Edit / Delete Nutrition Log Modal */}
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

      {/* Nutrition Settings & Day-Specific Macro Profiles Modal */}
      <AnimatePresence>
        {settingsOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSettingsOpen(false)}
            className="fixed inset-0 z-[60] bg-[var(--bg-overlay)] backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4"
          >
            <motion.div
              initial={{ y: 36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl max-h-[90dvh] rounded-2xl bg-canvas border border-line-strong flex flex-col overflow-hidden"
            >
              <div className="px-4 py-3 border-b border-line bg-surface flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-accent" />
                  <h2 className="text-[15px] font-semibold text-ink">
                    Nutrition Settings &amp; Day Macros
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  aria-label="Close nutrition settings"
                  className="text-muted hover:text-ink"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-3.5">
                <NutritionSettingsPanel />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Nutrition Meals & Ingredients Import / Export / AI Prompt Modal */}
      {shareState.open && (
        <NutritionShareModal
          isOpen={shareState.open}
          initialTab={shareState.tab}
          singleMealId={shareState.singleMealId}
          onClose={() => setShareState({ open: false, tab: 'import' })}
        />
      )}
    </AppShell>
  );
}
