'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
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
  SlidersHorizontal,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { AppShell } from '@/components/shell/AppShell';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { useQuickActions } from '@/components/providers/QuickActionProvider';
import { FoodItemModal } from '@/components/nutrition/FoodItemModal';
import { MealBuilderModal } from '@/components/nutrition/MealBuilderModal';
import { EditNutritionLogModal } from '@/components/nutrition/EditNutritionLogModal';
import { NutritionAdherenceChart } from '@/components/nutrition/NutritionAdherenceChart';
import { NutritionSettingsPanel, accentHex } from '@/components/nutrition/NutritionSettingsPanel';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import { createClient } from '@/lib/supabase/client';
import { subscribeAppDataUpdated } from '@/lib/events';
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
import type {
  FoodItem,
  Meal,
  MealIngredient,
  MealSchedule,
  NutritionLog,
} from '@/types/database';

type MealPlanSubTab = 'today' | 'meals' | 'ingredients';

export function NutritionView({
  initialFoodItems,
  initialMeals,
  initialMealIngredients,
  initialMealSchedules,
  initialLogs,
}: {
  initialFoodItems: FoodItem[];
  initialMeals: Meal[];
  initialMealIngredients: MealIngredient[];
  initialMealSchedules: MealSchedule[];
  initialLogs: NutritionLog[];
}) {
  const router = useRouter();
  const { preferences } = usePreferences();
  const { openLogMacros } = useQuickActions();

  const [foodItems, setFoodItems] = useState<FoodItem[]>(initialFoodItems);
  const [meals, setMeals] = useState<Meal[]>(initialMeals);
  const [mealIngredients, setMealIngredients] =
    useState<MealIngredient[]>(initialMealIngredients);
  const [mealSchedules, setMealSchedules] =
    useState<MealSchedule[]>(initialMealSchedules);
  const [logs, setLogs] = useState<NutritionLog[]>(initialLogs);

  const [subTab, setSubTab] = useState<MealPlanSubTab>('today');
  const [ingSearch, setIngSearch] = useState('');

  // Modals
  const [foodModalOpen, setFoodModalOpen] = useState(false);
  const [editingFood, setEditingFood] = useState<FoodItem | null>(null);
  const [mealModalOpen, setMealModalOpen] = useState(false);
  const [editingMeal, setEditingMeal] = useState<Meal | null>(null);
  const [editingLog, setEditingLog] = useState<NutritionLog | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Mode B inline fast logger state
  const [entryMode, setEntryMode] = useState<'meal' | 'totals'>('meal');
  const [quickLabel, setQuickLabel] = useState('');
  const [quickEnergy, setQuickEnergy] = useState('500');
  const [quickProtein, setQuickProtein] = useState('40');
  const [quickCarbs, setQuickCarbs] = useState('50');
  const [quickFat, setQuickFat] = useState('15');
  const [quickMicros, setQuickMicros] = useState<Record<string, string>>({});
  const [quickEstimated, setQuickEstimated] = useState(false);
  const [savingQuick, setSavingQuick] = useState(false);

  // Undo toast state for Next Meal / Scheduled Meal completion
  const [undoState, setUndoState] = useState<{
    logId: string;
    mealName: string;
  } | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  useEffect(() => {
    return subscribeAppDataUpdated((detail) => {
      if (detail.scope !== 'nutrition') return;
      if (detail.nutritionLog) {
        setLogs((prev) =>
          prev.some((l) => l.id === detail.nutritionLog!.id)
            ? prev
            : [detail.nutritionLog!, ...prev]
        );
      }
      if (detail.updatedNutritionLog) {
        setLogs((prev) =>
          prev.map((l) =>
            l.id === detail.updatedNutritionLog!.id ? detail.updatedNutritionLog! : l
          )
        );
      }
      if (detail.deletedNutritionLogId) {
        setLogs((prev) => prev.filter((l) => l.id !== detail.deletedNutritionLogId));
      }
    });
  }, []);

  const todayStr = getTodayIsoDate();

  const foodById = useMemo(
    () => new Map(foodItems.map((f) => [f.id, f])),
    [foodItems]
  );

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

  const triggerUndoToast = (logId: string, mealName: string) => {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setUndoState({ logId, mealName });
    undoTimerRef.current = setTimeout(() => {
      setUndoState(null);
      undoTimerRef.current = null;
    }, 4000);
  };

  const handleCompleteScheduledMeal = async (item: ScheduledMealItem) => {
    if (item.isCompleted) return;
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const created = await logScheduledMeal(supabase, user.id, item, todayStr);
    setLogs((prev) => [created, ...prev]);
    triggerUndoToast(created.id, item.meal.name);
    router.refresh();
  };

  const handleUndoMeal = async () => {
    if (!undoState) return;
    const targetId = undoState.logId;
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoState(null);
    setLogs((prev) => prev.filter((l) => l.id !== targetId));

    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    await deleteNutritionLog(supabase, user.id, targetId);
    router.refresh();
  };

  const handleUnlogScheduledMeal = async (logId: string) => {
    setLogs((prev) => prev.filter((l) => l.id !== logId));
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    await deleteNutritionLog(supabase, user.id, logId);
    router.refresh();
  };

  const handleQuickOverallSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingQuick(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const rawEnergy = Math.max(0, Number(quickEnergy) || 0);
      const baseKcal =
        preferences.primary_energy_unit === 'kj' ? kjToKcal(rawEnergy) : rawEnergy;

      const micros: Record<string, number> = {};
      for (const def of preferences.custom_nutrients ?? []) {
        const val = Number(quickMicros[def.key]);
        if (Number.isFinite(val) && val > 0) micros[def.key] = val;
      }

      const created = await logCustomNutritionEntry(supabase, user.id, {
        logged_date: todayStr,
        entry_type: 'macro_log',
        label:
          entryMode === 'totals'
            ? 'Daily Macro Adjustment'
            : quickLabel.trim() || 'Quick Meal Entry',
        energy_kcal: Number(baseKcal.toFixed(2)),
        protein_g: Math.max(0, Number(quickProtein) || 0),
        carbs_g: Math.max(0, Number(quickCarbs) || 0),
        fat_g: Math.max(0, Number(quickFat) || 0),
        micros,
        is_estimated: quickEstimated,
      });

      setLogs((prev) => [created, ...prev]);
      setQuickLabel('');
      router.refresh();
    } finally {
      setSavingQuick(false);
    }
  };

  const handleDeleteIngredient = async (id: string) => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    await deleteFoodItem(supabase, user.id, id);
    setFoodItems((prev) => prev.filter((f) => f.id !== id));
    setMealIngredients((prev) => prev.filter((i) => i.food_item_id !== id));
    router.refresh();
  };

  const handleDeleteMeal = async (id: string) => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    await deleteMeal(supabase, user.id, id);
    setMeals((prev) => prev.filter((m) => m.id !== id));
    setMealIngredients((prev) => prev.filter((i) => i.meal_id !== id));
    setMealSchedules((prev) => prev.filter((s) => s.meal_id !== id));
    router.refresh();
  };

  const resolvedTargets = useMemo(
    () => getResolvedMacroTargets(preferences, todayStr),
    [preferences, todayStr]
  );

  const energyPct =
    resolvedTargets.energy_kcal > 0
      ? Math.min(
          100,
          Math.round((totals.energy_kcal / resolvedTargets.energy_kcal) * 100)
        )
      : 0;

  return (
    <AppShell
      title="Nutrition"
      subtitle={
        preferences.nutrition_mode === 'meal_plan'
          ? 'Daily Meal Builder'
          : 'Overall Macros Only'
      }
      rightSlot={
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Nutrition Settings"
            className="h-8 px-2.5 rounded-lg bg-[#141418] border border-white/[0.08] text-[#F5F5F7] text-[11px] font-mono font-medium inline-flex items-center gap-1.5 hover:border-white/20"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#00E5FF]" />
            <span>Targets</span>
          </button>
          <button
            type="button"
            onClick={openLogMacros}
            className="h-8 px-2.5 rounded-lg bg-[#FF5A5F]/15 border border-[#FF5A5F]/40 text-[#FF5A5F] text-[11px] font-mono font-medium inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Log</span>
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Daily Intake Summary */}
        <section className="rounded-2xl bg-[#141418] border border-white/[0.08] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Flame className="w-4 h-4 text-[#FF5A5F] shrink-0" />
              <span className="text-[12px] font-mono uppercase tracking-wider text-[#8E8E98]">
                Today&apos;s Intake
              </span>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="px-2 py-0.5 rounded-md bg-[#0A0A0C] border border-white/[0.08] text-[10px] font-mono uppercase truncate"
                style={{
                  color: resolvedTargets.profileName
                    ? accentHex(resolvedTargets.profileColor)
                    : '#8E8E98',
                }}
              >
                {resolvedTargets.profileName ?? 'Default'} · Edit
              </button>
            </div>
            <span className="text-[11px] font-mono text-[#B8FF3B] shrink-0">
              Target{' '}
              <UnitDisplay
                type="energy"
                value={resolvedTargets.energy_kcal}
                className="text-[11px]"
              />
            </span>
          </div>

          <div className="flex items-baseline justify-between">
            <UnitDisplay
              type="energy"
              value={totals.energy_kcal}
              primaryClassName="text-2xl font-mono font-semibold text-[#F5F5F7] tabular-nums"
              secondaryClassName="text-sm font-mono text-[#8E8E98] tabular-nums"
            />
            <span className="text-[12px] font-mono text-[#8E8E98]">{energyPct}%</span>
          </div>

          <div className="h-1.5 rounded-full bg-[#0A0A0C] overflow-hidden border border-white/[0.06]">
            <div
              className="h-full rounded-full bg-[#B8FF3B] transition-all duration-300"
              style={{ width: `${energyPct}%` }}
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[
              {
                label: 'Protein',
                val: totals.protein_g,
                target: resolvedTargets.protein_g,
                color: '#00E5FF',
              },
              {
                label: 'Carbs',
                val: totals.carbs_g,
                target: resolvedTargets.carbs_g,
                color: '#B8FF3B',
              },
              {
                label: 'Fat',
                val: totals.fat_g,
                target: resolvedTargets.fat_g,
                color: '#FF5A5F',
              },
            ].map((m) => {
              const pct =
                m.target > 0 ? Math.min(100, Math.round((m.val / m.target) * 100)) : 0;
              return (
                <div
                  key={m.label}
                  className="rounded-xl bg-[#0A0A0C] border border-white/[0.06] p-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[10px] font-mono uppercase">
                    <span style={{ color: m.color }}>{m.label}</span>
                    <span className="text-[#8E8E98]">{pct}%</span>
                  </div>
                  <div className="text-[13px] font-mono font-semibold text-[#F5F5F7] tabular-nums">
                    {Math.round(m.val)}/{Math.round(m.target)}g
                  </div>
                  <div className="h-1 rounded-full bg-[#141418] overflow-hidden">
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
                const hex = accentHex(def.color);
                return (
                  <div
                    key={def.key}
                    className="rounded-xl bg-[#0A0A0C] border border-white/[0.06] px-2.5 py-2 space-y-1"
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono">
                      <span className="text-[#8E8E98] truncate">{def.label}</span>
                      <span className="text-[#F5F5F7] tabular-nums">
                        {Math.round(val)}/{Math.round(dayTarget)}
                        {def.unit}
                      </span>
                    </div>
                    <div className="h-1 rounded-full bg-[#141418] overflow-hidden">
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
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[#141418] border border-white/[0.08]">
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
                        ? 'bg-[#0A0A0C] border border-white/[0.12] text-[#B8FF3B]'
                        : 'text-[#8E8E98]'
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
                <section className="relative overflow-hidden rounded-2xl bg-[#141418] border border-white/[0.08] p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-[#B8FF3B]">
                      Next Scheduled Meal
                    </span>
                    {nextMeal?.schedule.scheduled_time && (
                      <span className="text-[11px] font-mono text-[#8E8E98]">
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
                      className="rounded-xl bg-[#0A0A0C] border border-white/[0.08] p-3.5 space-y-2.5 cursor-grab active:cursor-grabbing"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-[15px] font-semibold text-[#F5F5F7]">
                            {nextMeal.meal.name}
                          </div>
                          <div className="text-[11px] font-mono text-[#8E8E98] mt-0.5">
                            {MEAL_SLOT_LABELS[nextMeal.meal.meal_slot]} · P{' '}
                            {Math.round(nextMeal.totals.protein_g)}g · C{' '}
                            {Math.round(nextMeal.totals.carbs_g)}g · F{' '}
                            {Math.round(nextMeal.totals.fat_g)}g
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleCompleteScheduledMeal(nextMeal)}
                          className="h-9 px-3 rounded-xl bg-[#B8FF3B] text-[#0A0A0C] text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Complete</span>
                        </button>
                      </div>

                      <div className="flex items-center justify-between text-[11px] font-mono pt-1 border-t border-white/[0.05]">
                        <span className="text-[#8E8E98] truncate">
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
                    <div className="rounded-xl bg-[#0A0A0C] border border-dashed border-white/[0.10] p-3.5 flex items-center justify-between gap-3">
                      <span className="text-[12px] text-[#8E8E98]">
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
                        className="text-[11px] font-mono text-[#B8FF3B]"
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
                        className="absolute inset-x-0 bottom-0 bg-[#1A1A22] border-t border-[#B8FF3B]/45 px-4 py-2.5 flex items-center justify-between gap-2"
                      >
                        <span className="text-[12px] font-mono text-[#F5F5F7] truncate">
                          Logged {undoState.mealName}
                        </span>
                        <button
                          type="button"
                          onClick={handleUndoMeal}
                          className="px-2.5 py-1 rounded-lg bg-[#B8FF3B] text-[#0A0A0C] text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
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
                  <section className="rounded-2xl bg-[#141418] border border-white/[0.08] p-4 space-y-2.5">
                    <span className="block text-[12px] font-mono uppercase tracking-wider text-[#8E8E98]">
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
                              ? 'bg-[#0A0A0C]/60 border-[#B8FF3B]/25 opacity-75'
                              : 'bg-[#0A0A0C] border-white/[0.08]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              {item.schedule.scheduled_time && (
                                <span className="text-[10px] font-mono text-[#00E5FF]">
                                  {formatTimeShort(item.schedule.scheduled_time)}
                                </span>
                              )}
                              <span className="text-[14px] font-medium text-[#F5F5F7] truncate">
                                {item.meal.name}
                              </span>
                            </div>
                            <div className="text-[11px] font-mono text-[#8E8E98]">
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
                                className="w-8 h-8 rounded-lg bg-[#B8FF3B]/15 border border-[#B8FF3B]/45 text-[#B8FF3B] flex items-center justify-center"
                              >
                                <Check className="w-4 h-4" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleCompleteScheduledMeal(item)}
                                aria-label={`Complete ${item.meal.name}`}
                                className="w-8 h-8 rounded-lg bg-[#141418] border border-white/[0.12] text-[#8E8E98] hover:text-[#B8FF3B] flex items-center justify-center"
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
              <section className="rounded-2xl bg-[#141418] border border-white/[0.08] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-mono uppercase tracking-wider text-[#8E8E98]">
                    Saved Meals ({allMealsWithMeta.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMeal(null);
                      setMealModalOpen(true);
                    }}
                    className="h-8 px-3 rounded-lg bg-[#B8FF3B] text-[#0A0A0C] text-[12px] font-semibold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Meal</span>
                  </button>
                </div>

                {allMealsWithMeta.length === 0 ? (
                  <div className="rounded-xl bg-[#0A0A0C] border border-dashed border-white/[0.10] p-4 text-[12px] text-[#8E8E98] text-center">
                    Combine saved ingredients into recurring meals.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {allMealsWithMeta.map(({ meal, schedule, totals: mTotals }) => (
                      <div
                        key={meal.id}
                        className="rounded-xl bg-[#0A0A0C] border border-white/[0.08] p-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-[14px] font-semibold text-[#F5F5F7] truncate">
                            {meal.name}
                          </div>
                          <div className="text-[11px] font-mono text-[#8E8E98] mt-0.5">
                            {MEAL_SLOT_LABELS[meal.meal_slot]}
                            {schedule?.scheduled_time
                              ? ` · ${formatTimeShort(schedule.scheduled_time)}`
                              : ''}{' '}
                            · P {Math.round(mTotals.protein_g)}g C {Math.round(mTotals.carbs_g)}g F{' '}
                            {Math.round(mTotals.fat_g)}g
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <UnitDisplay
                            type="energy"
                            value={mTotals.energy_kcal}
                            className="text-[12px]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMeal(meal);
                              setMealModalOpen(true);
                            }}
                            aria-label={`Edit ${meal.name}`}
                            className="w-8 h-8 rounded-lg bg-[#141418] border border-white/[0.07] flex items-center justify-center text-[#8E8E98] hover:text-[#F5F5F7]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteMeal(meal.id)}
                            aria-label={`Delete ${meal.name}`}
                            className="w-8 h-8 rounded-lg bg-[#141418] border border-white/[0.07] flex items-center justify-center text-[#8E8E98] hover:text-[#FF5A5F]"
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
              <section className="rounded-2xl bg-[#141418] border border-white/[0.08] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-mono uppercase tracking-wider text-[#8E8E98]">
                    Ingredient Library ({foodItems.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingFood(null);
                      setFoodModalOpen(true);
                    }}
                    className="h-8 px-3 rounded-lg bg-[#00E5FF] text-[#0A0A0C] text-[12px] font-semibold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Ingredient</span>
                  </button>
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-[#8E8E98] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={ingSearch}
                    onChange={(e) => setIngSearch(e.target.value)}
                    placeholder="Search saved food items…"
                    className="w-full h-9 pl-9 pr-3 rounded-xl bg-[#0A0A0C] border border-white/[0.08] text-[13px] text-[#F5F5F7] placeholder:text-[#8E8E98]/60 focus:outline-none focus:border-[#00E5FF]/50"
                  />
                </div>

                {filteredIngredients.length === 0 ? (
                  <div className="rounded-xl bg-[#0A0A0C] border border-dashed border-white/[0.10] p-4 text-[12px] text-[#8E8E98] text-center">
                    No saved ingredients yet.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {filteredIngredients.map((fi) => (
                      <div
                        key={fi.id}
                        className="rounded-xl bg-[#0A0A0C] border border-white/[0.07] px-3 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-[13px] font-medium text-[#F5F5F7] truncate">
                            {fi.name}
                            {fi.brand ? (
                              <span className="text-[#8E8E98] font-normal"> · {fi.brand}</span>
                            ) : null}
                          </div>
                          <div className="text-[11px] font-mono text-[#8E8E98]">
                            {fi.serving_size}
                            {fi.serving_unit} · P {Math.round(fi.protein_g)}g C{' '}
                            {Math.round(fi.carbs_g)}g F {Math.round(fi.fat_g)}g
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <UnitDisplay
                            type="energy"
                            value={Number(fi.energy_kcal)}
                            className="text-[12px]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setEditingFood(fi);
                              setFoodModalOpen(true);
                            }}
                            aria-label={`Edit ${fi.name}`}
                            className="w-8 h-8 rounded-lg bg-[#141418] border border-white/[0.07] flex items-center justify-center text-[#8E8E98] hover:text-[#F5F5F7]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteIngredient(fi.id)}
                            aria-label={`Delete ${fi.name}`}
                            className="w-8 h-8 rounded-lg bg-[#141418] border border-white/[0.07] flex items-center justify-center text-[#8E8E98] hover:text-[#FF5A5F]"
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
          <section className="rounded-2xl bg-[#141418] border border-white/[0.08] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-mono uppercase tracking-wider text-[#8E8E98]">
                Fast Macro Logger
              </span>
              <div className="inline-flex rounded-lg bg-[#0A0A0C] border border-white/[0.08] p-0.5">
                <button
                  type="button"
                  onClick={() => setEntryMode('meal')}
                  className={`px-2.5 py-1 rounded-md text-[10px] font-mono ${
                    entryMode === 'meal'
                      ? 'bg-[#FF5A5F] text-[#0A0A0C] font-semibold'
                      : 'text-[#8E8E98]'
                  }`}
                >
                  Quick Meal
                </button>
                <button
                  type="button"
                  onClick={() => setEntryMode('totals')}
                  className={`px-2.5 py-1 rounded-md text-[10px] font-mono ${
                    entryMode === 'totals'
                      ? 'bg-[#B8FF3B] text-[#0A0A0C] font-semibold'
                      : 'text-[#8E8E98]'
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
                  className="w-full h-10 px-3 rounded-xl bg-[#0A0A0C] border border-white/[0.08] text-[13px] text-[#F5F5F7] placeholder:text-[#8E8E98]/60 focus:outline-none focus:border-[#FF5A5F]"
                />
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.07] p-2.5">
                  <label className="block text-[10px] font-mono uppercase text-[#8E8E98]">
                    Energy ({preferences.primary_energy_unit === 'kj' ? 'kJ' : 'kcal'})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    inputMode="numeric"
                    value={quickEnergy}
                    onChange={(e) => setQuickEnergy(e.target.value)}
                    className="w-full bg-transparent text-[15px] font-mono font-semibold text-[#F5F5F7] focus:outline-none tabular-nums"
                  />
                </div>
                <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.07] p-2.5">
                  <label className="block text-[10px] font-mono uppercase text-[#00E5FF]">
                    Protein (g)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={quickProtein}
                    onChange={(e) => setQuickProtein(e.target.value)}
                    className="w-full bg-transparent text-[15px] font-mono font-semibold text-[#F5F5F7] focus:outline-none tabular-nums"
                  />
                </div>
                <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.07] p-2.5">
                  <label className="block text-[10px] font-mono uppercase text-[#B8FF3B]">
                    Carbs (g)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={quickCarbs}
                    onChange={(e) => setQuickCarbs(e.target.value)}
                    className="w-full bg-transparent text-[15px] font-mono font-semibold text-[#F5F5F7] focus:outline-none tabular-nums"
                  />
                </div>
                <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.07] p-2.5">
                  <label className="block text-[10px] font-mono uppercase text-[#FF5A5F]">
                    Fat (g)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={quickFat}
                    onChange={(e) => setQuickFat(e.target.value)}
                    className="w-full bg-transparent text-[15px] font-mono font-semibold text-[#F5F5F7] focus:outline-none tabular-nums"
                  />
                </div>
              </div>

              {(preferences.custom_nutrients ?? []).length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {preferences.custom_nutrients.map((def) => (
                    <div
                      key={def.key}
                      className="rounded-xl bg-[#0A0A0C] border border-white/[0.07] p-2.5"
                    >
                      <label className="block text-[10px] font-mono uppercase text-[#8E8E98]">
                        {def.label} ({def.unit})
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        placeholder="0"
                        value={quickMicros[def.key] ?? ''}
                        onChange={(e) =>
                          setQuickMicros((prev) => ({
                            ...prev,
                            [def.key]: e.target.value,
                          }))
                        }
                        className="w-full bg-transparent text-[14px] font-mono font-semibold text-[#F5F5F7] focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setQuickEstimated((p) => !p)}
                  className={`h-10 px-3 rounded-xl border text-[11px] font-mono ${
                    quickEstimated
                      ? 'bg-[#B8FF3B]/10 border-[#B8FF3B]/45 text-[#B8FF3B]'
                      : 'bg-[#0A0A0C] border-white/[0.08] text-[#8E8E98]'
                  }`}
                >
                  {quickEstimated ? 'Estimated' : 'Exact'}
                </button>
                <button
                  type="submit"
                  disabled={savingQuick}
                  className="flex-1 h-10 rounded-xl bg-[#FF5A5F] text-[#0A0A0C] text-[13px] font-semibold"
                >
                  {savingQuick ? 'Logging…' : 'Log Entry'}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Logged Entries (Editable & Deletable across both modes) */}
        <section className="rounded-2xl bg-[#141418] border border-white/[0.08] p-4 space-y-2.5">
          <span className="block text-[12px] font-mono uppercase tracking-wider text-[#8E8E98]">
            Logged Today ({todayLogs.length})
          </span>

          {todayLogs.length === 0 ? (
            <div className="rounded-xl bg-[#0A0A0C] border border-dashed border-white/[0.10] p-3.5 text-[12px] text-[#8E8E98] text-center">
              No nutrition entries logged today.
            </div>
          ) : (
            <div className="space-y-2">
              {todayLogs.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl bg-[#0A0A0C] border border-white/[0.07] px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-[#F5F5F7] truncate">
                      {item.label}
                    </div>
                    <div className="text-[11px] font-mono text-[#8E8E98]">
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
                      className="w-8 h-8 rounded-lg bg-[#141418] border border-white/[0.07] flex items-center justify-center text-[#8E8E98] hover:text-[#00E5FF]"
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
            setFoodItems((prev) => {
              const exists = prev.some((f) => f.id === saved.id);
              return exists
                ? prev.map((f) => (f.id === saved.id ? saved : f))
                : [saved, ...prev];
            });
            setFoodModalOpen(false);
            setEditingFood(null);
            router.refresh();
          }}
        />
      )}

      {/* Meal Builder Modal */}
      {mealModalOpen && (
        <MealBuilderModal
          isOpen={mealModalOpen}
          editingMeal={editingMeal}
          existingIngredients={
            editingMeal
              ? mealIngredients.filter((i) => i.meal_id === editingMeal.id)
              : []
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
            setMeals((prev) => {
              const exists = prev.some((m) => m.id === meal.id);
              return exists ? prev.map((m) => (m.id === meal.id ? meal : m)) : [...prev, meal];
            });
            setMealIngredients((prev) => [
              ...prev.filter((i) => i.meal_id !== meal.id),
              ...ingredients,
            ]);
            setMealSchedules((prev) => [
              ...prev.filter((s) => s.meal_id !== meal.id),
              schedule,
            ]);
            setMealModalOpen(false);
            setEditingMeal(null);
            router.refresh();
          }}
        />
      )}

      {/* Edit / Delete Nutrition Log Modal */}
      {editingLog && (
        <EditNutritionLogModal
          log={editingLog}
          onClose={() => setEditingLog(null)}
          onUpdated={(updated) => {
            setLogs((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
            setEditingLog(null);
            router.refresh();
          }}
          onDeleted={(deletedId) => {
            setLogs((prev) => prev.filter((l) => l.id !== deletedId));
            setEditingLog(null);
            router.refresh();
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
            className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4"
          >
            <motion.div
              initial={{ y: 36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl max-h-[90dvh] rounded-2xl bg-[#0A0A0C] border border-white/[0.10] flex flex-col overflow-hidden"
            >
              <div className="px-4 py-3 border-b border-white/[0.08] bg-[#141418] flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-[#00E5FF]" />
                  <h2 className="text-[15px] font-semibold text-[#F5F5F7]">
                    Nutrition Settings &amp; Day Macros
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  aria-label="Close nutrition settings"
                  className="text-[#8E8E98] hover:text-[#F5F5F7]"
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
    </AppShell>
  );
}
