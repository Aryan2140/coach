'use client';

import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Minus, Plus, Search, Trash2, Utensils, X } from 'lucide-react';
import { useAppData } from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { NumericInput } from '@/components/ui/NumericInput';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import { useModalScrollLock } from '@/lib/modalScrollLock';
import { createClient } from '@/lib/supabase/client';
import { computeMealTotals, MEAL_SLOT_LABELS } from '@/lib/nutrition';
import { saveMealWithIngredientsAndSchedule } from '@/lib/nutritionMutations';
import { getTodayIsoDate, WEEKDAY_ORDER } from '@/lib/schedule';
import type {
  FoodItem,
  Meal,
  MealIngredient,
  MealSchedule,
} from '@/types/database';

const MEAL_SLOTS: Meal['meal_slot'][] = [
  'breakfast',
  'pre_workout',
  'lunch',
  'post_workout',
  'snack',
  'dinner',
];

interface DraftIngredient {
  food_item_id: string;
  quantity: number;
}

export function MealBuilderModal({
  isOpen,
  editingMeal,
  existingIngredients,
  existingSchedule,
  foodItems,
  onClose,
  onOpenNewIngredient,
  onSaved,
}: {
  isOpen: boolean;
  editingMeal: Meal | null;
  existingIngredients: MealIngredient[];
  existingSchedule: MealSchedule | null;
  foodItems: FoodItem[];
  onClose: () => void;
  onOpenNewIngredient: () => void;
  onSaved: (res: {
    meal: Meal;
    ingredients: MealIngredient[];
    schedule: MealSchedule;
  }) => void;
}) {
  const { userId } = useAppData();
  const { preferences } = usePreferences();
  useModalScrollLock(isOpen);
  const macroProfiles = preferences.macro_schedule?.profiles ?? [];
  const [name, setName] = useState(editingMeal?.name ?? '');
  const [mealSlot, setMealSlot] = useState<Meal['meal_slot']>(
    editingMeal?.meal_slot ?? 'breakfast'
  );
  const [macroProfileId, setMacroProfileId] = useState<string>(
    editingMeal?.macro_profile_id ?? ''
  );
  const [scheduledTime, setScheduledTime] = useState(
    existingSchedule?.scheduled_time?.slice(0, 5) ?? '08:00'
  );
  const [recurrenceType, setRecurrenceType] = useState<MealSchedule['recurrence_type']>(
    existingSchedule?.recurrence_type ?? 'daily'
  );
  const [weekdays, setWeekdays] = useState<number[]>(
    existingSchedule?.weekdays?.length ? existingSchedule.weekdays : [1, 2, 3, 4, 5]
  );
  const [intervalValue, setIntervalValue] = useState<number>(
    existingSchedule?.interval_value ?? 2
  );
  const [anchorDate, setAnchorDate] = useState<string>(
    existingSchedule?.anchor_date ?? getTodayIsoDate()
  );

  const [draftIngredients, setDraftIngredients] = useState<DraftIngredient[]>(() =>
    [...existingIngredients]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((i) => ({
        food_item_id: i.food_item_id,
        quantity: Number(i.quantity) || 1,
      }))
  );

  const [foodQuery, setFoodQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const foodById = useMemo(
    () => new Map(foodItems.map((f) => [f.id, f])),
    [foodItems]
  );

  const matchingFoods = useMemo(() => {
    const q = foodQuery.trim().toLowerCase();
    const list = q
      ? foodItems.filter(
          (f) =>
            f.name.toLowerCase().includes(q) ||
            (f.brand ?? '').toLowerCase().includes(q)
        )
      : foodItems;
    return list.slice(0, 8);
  }, [foodItems, foodQuery]);

  const summedTotals = useMemo(() => {
    const resolved = draftIngredients
      .map((d) => ({
        quantity: d.quantity,
        foodItem: foodById.get(d.food_item_id)!,
      }))
      .filter((d) => Boolean(d.foodItem));
    return computeMealTotals(resolved);
  }, [draftIngredients, foodById]);

  if (!isOpen) return null;

  const handleAddFood = (fi: FoodItem) => {
    setDraftIngredients((prev) => {
      const idx = prev.findIndex((i) => i.food_item_id === fi.id);
      if (idx >= 0) {
        return prev.map((item, i) =>
          i === idx ? { ...item, quantity: Number((item.quantity + 1).toFixed(2)) } : item
        );
      }
      return [...prev, { food_item_id: fi.id, quantity: 1 }];
    });
    setFoodQuery('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Meal name is required.');
      return;
    }
    if (draftIngredients.length === 0) {
      setError('Add at least one ingredient to build this meal.');
      return;
    }
    if (recurrenceType === 'weekdays' && weekdays.length === 0) {
      setError('Select at least one weekday.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const supabase = createClient();
      const result = await saveMealWithIngredientsAndSchedule(supabase, userId, {
        mealId: editingMeal?.id,
        name,
        meal_slot: mealSlot,
        macro_profile_id: macroProfileId || null,
        ingredients: draftIngredients,
        schedule: {
          recurrence_type: recurrenceType,
          weekdays,
          interval_value: intervalValue,
          anchor_date: anchorDate,
          scheduled_time: scheduledTime || null,
          is_active: true,
        },
      });

      onSaved(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save meal.');
    } finally {
      setSaving(false);
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-[60] bg-[var(--bg-overlay)] backdrop-blur-sm overscroll-none touch-none flex items-end sm:items-center justify-center p-2 sm:p-4"
      >
        <motion.div
          initial={{ y: 36, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 36, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 30 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-lg max-h-[90dvh] rounded-2xl bg-surface border border-line-strong flex flex-col overflow-hidden touch-auto"
        >
          <div className="px-4 py-3 border-b border-line flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <Utensils className="w-4 h-4 text-positive" />
              <h2 className="text-[15px] font-semibold text-ink">
                {editingMeal ? 'Edit Meal' : 'Meal Builder'}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close meal builder"
              className="w-12 h-12 rounded-xl flex items-center justify-center text-muted hover:text-ink transition-transform active:scale-95"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form
            onSubmit={handleSubmit}
            style={{ WebkitOverflowScrolling: 'touch' }}
            className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain touch-pan-y p-4 space-y-3.5"
          >
            {error && (
              <div className="rounded-xl bg-danger/10 border border-danger/35 px-3 py-2 text-[12px] text-danger">
                {error}
              </div>
            )}

            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder='Meal name (e.g. "Morning Fuel", "Post-Lift Bowl")'
              className="w-full h-12 px-3.5 rounded-xl bg-canvas border border-line-strong text-[14px] text-ink placeholder:text-muted/60 focus:outline-none focus:border-positive/60"
            />

            {/* Slot & Time */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                {MEAL_SLOTS.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setMealSlot(slot)}
                    className={`px-3 min-h-12 rounded-xl text-[12px] font-medium whitespace-nowrap border transition-transform active:scale-95 ${
                      mealSlot === slot
                        ? 'bg-positive/15 border-positive/50 text-positive font-semibold'
                        : 'bg-canvas border-line text-muted'
                    }`}
                  >
                    {MEAL_SLOT_LABELS[slot]}
                  </button>
                ))}
              </div>

              {macroProfiles.length > 0 && (
                <div className="rounded-xl bg-canvas border border-line p-2.5 space-y-1.5">
                  <span className="block text-[12px] font-medium text-muted">
                    Macro Profile (e.g. Carb Loading vs Rest Day)
                  </span>
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                    <button
                      type="button"
                      onClick={() => setMacroProfileId('')}
                      className={`px-3 min-h-12 rounded-xl text-[12px] font-medium whitespace-nowrap border transition-transform active:scale-95 ${
                        macroProfileId === ''
                          ? 'bg-accent/15 border-accent/50 text-accent font-semibold'
                          : 'bg-surface border-line text-muted'
                      }`}
                    >
                      All Days
                    </button>
                    {macroProfiles.map((mp) => (
                      <button
                        key={mp.id}
                        type="button"
                        onClick={() => setMacroProfileId(mp.id)}
                        className={`px-3 min-h-12 rounded-xl text-[12px] font-medium whitespace-nowrap border transition-transform active:scale-95 ${
                          macroProfileId === mp.id
                            ? 'bg-accent/15 border-accent/50 text-accent font-semibold'
                            : 'bg-surface border-line text-muted'
                        }`}
                      >
                        {mp.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-xl bg-canvas border border-line p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-medium text-muted">
                    Schedule & Time
                  </span>
                  <input
                    type="time"
                    value={scheduledTime}
                    onChange={(e) => setScheduledTime(e.target.value)}
                    className="h-12 px-3 rounded-xl bg-surface border border-line text-[13px] font-medium text-ink focus:outline-none tabular-nums"
                  />
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['daily', 'Daily'],
                      ['weekdays', 'Weekdays'],
                      ['interval_days', 'Every X Days'],
                    ] as const
                  ).map(([id, lbl]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setRecurrenceType(id)}
                      className={`min-h-12 rounded-xl border text-[12px] font-medium transition-transform active:scale-95 ${
                        recurrenceType === id
                          ? 'bg-secondary/15 border-secondary/50 text-ink'
                          : 'bg-surface border-line text-muted'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                {recurrenceType === 'weekdays' && (
                  <div className="grid grid-cols-7 gap-1">
                    {WEEKDAY_ORDER.map((w) => {
                      const on = weekdays.includes(w.day);
                      return (
                        <button
                          key={w.day}
                          type="button"
                          onClick={() =>
                            setWeekdays((prev) =>
                              prev.includes(w.day)
                                ? prev.filter((d) => d !== w.day)
                                : [...prev, w.day]
                            )
                          }
                          className={`min-h-12 rounded-xl text-[12px] font-medium border transition-transform active:scale-95 ${
                            on
                              ? 'bg-accent/15 border-accent/50 text-accent font-semibold'
                              : 'bg-surface border-line text-muted'
                          }`}
                        >
                          {w.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {recurrenceType === 'interval_days' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-lg bg-surface border border-line px-2.5 py-1.5">
                      <label className="block text-[11px] font-medium text-muted mb-1">
                        Every N Days
                      </label>
                      <NumericInput
                        integer
                        min={1}
                        max={60}
                        value={intervalValue}
                        fallback={intervalValue}
                        aria-label="Interval days"
                        onLiveChange={setIntervalValue}
                        onCommit={setIntervalValue}
                        className="w-full bg-transparent text-[14px] font-semibold text-ink focus:outline-none tabular-nums"
                      />
                    </div>
                    <div className="rounded-lg bg-surface border border-line px-2.5 py-1.5">
                      <label className="block text-[11px] font-medium text-muted mb-1">
                        Anchor Date
                      </label>
                      <input
                        type="date"
                        value={anchorDate}
                        onChange={(e) => setAnchorDate(e.target.value)}
                        className="w-full bg-transparent text-[13px] font-medium text-ink focus:outline-none tabular-nums"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Ingredient Combiner */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-medium text-muted">
                  Ingredients ({draftIngredients.length})
                </span>
                <button
                  type="button"
                  onClick={onOpenNewIngredient}
                  className="min-h-12 px-2.5 inline-flex items-center text-[12px] font-medium text-accent hover:underline transition-transform active:scale-95"
                >
                  + New Ingredient
                </button>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={foodQuery}
                  onChange={(e) => setFoodQuery(e.target.value)}
                  placeholder="Search saved ingredients to add…"
                  className="w-full h-12 pl-9 pr-3.5 rounded-xl bg-canvas border border-line text-[14px] text-ink placeholder:text-muted/60 focus:outline-none focus:border-accent/50"
                />
              </div>

              {(foodQuery.trim().length > 0 || draftIngredients.length === 0) &&
                matchingFoods.length > 0 && (
                  <div className="rounded-xl bg-canvas border border-line-strong divide-y divide-line max-h-40 overflow-y-auto">
                    {matchingFoods.map((fi) => (
                      <button
                        key={fi.id}
                        type="button"
                        onClick={() => handleAddFood(fi)}
                        className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-surface"
                      >
                        <div className="min-w-0">
                          <div className="text-[12px] font-medium text-ink truncate">
                            {fi.name}
                          </div>
                          <div className="text-[11px] font-medium text-muted tabular-nums">
                            {fi.serving_size}
                            {fi.serving_unit} · P {Math.round(fi.protein_g)}g C{' '}
                            {Math.round(fi.carbs_g)}g F {Math.round(fi.fat_g)}g
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <UnitDisplay
                            type="energy"
                            value={Number(fi.energy_kcal)}
                            className="text-[11px]"
                          />
                          <Plus className="w-3.5 h-3.5 text-accent" />
                        </div>
                      </button>
                    ))}
                  </div>
                )}

              {draftIngredients.length > 0 && (
                <div className="space-y-1.5">
                  {draftIngredients.map((item) => {
                    const fi = foodById.get(item.food_item_id);
                    if (!fi) return null;
                    return (
                      <div
                        key={item.food_item_id}
                        className="rounded-xl bg-canvas border border-line px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-[13px] font-medium text-ink truncate">
                            {fi.name}
                          </div>
                          <div className="text-[11px] font-medium text-muted tabular-nums">
                            {Number((fi.serving_size * item.quantity).toFixed(1))}
                            {fi.serving_unit}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setDraftIngredients((prev) =>
                                prev.map((d) =>
                                  d.food_item_id === item.food_item_id
                                    ? {
                                        ...d,
                                        quantity: Math.max(
                                          0.25,
                                          Number((d.quantity - 0.5).toFixed(2))
                                        ),
                                      }
                                    : d
                                )
                              )
                            }
                            className="w-12 h-12 rounded-xl bg-surface border border-line flex items-center justify-center text-muted transition-transform active:scale-95"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <NumericInput
                            min={0.1}
                            max={100}
                            decimals={2}
                            value={item.quantity}
                            fallback={item.quantity}
                            aria-label={`${fi.name} servings`}
                            onLiveChange={(q) =>
                              setDraftIngredients((prev) =>
                                prev.map((d) =>
                                  d.food_item_id === item.food_item_id
                                    ? { ...d, quantity: q }
                                    : d
                                )
                              )
                            }
                            onCommit={(q) =>
                              setDraftIngredients((prev) =>
                                prev.map((d) =>
                                  d.food_item_id === item.food_item_id
                                    ? { ...d, quantity: q }
                                    : d
                                )
                              )
                            }
                            className="w-12 h-12 text-center bg-transparent text-[14px] font-semibold text-ink focus:outline-none tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setDraftIngredients((prev) =>
                                prev.map((d) =>
                                  d.food_item_id === item.food_item_id
                                    ? {
                                        ...d,
                                        quantity: Number((d.quantity + 0.5).toFixed(2)),
                                      }
                                    : d
                                )
                              )
                            }
                            className="w-12 h-12 rounded-xl bg-surface border border-line flex items-center justify-center text-muted transition-transform active:scale-95"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDraftIngredients((prev) =>
                                prev.filter((d) => d.food_item_id !== item.food_item_id)
                              )
                            }
                            className="w-12 h-12 rounded-xl bg-surface border border-line flex items-center justify-center text-muted transition-transform active:scale-95 hover:text-danger"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Summed Totals Preview */}
            <div className="rounded-xl bg-canvas border border-line p-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-medium text-muted">Meal Totals</div>
                <div className="text-[13px] font-medium text-ink mt-0.5 tabular-nums">
                  P {Math.round(summedTotals.protein_g)}g · C {Math.round(summedTotals.carbs_g)}g ·
                  F {Math.round(summedTotals.fat_g)}g
                </div>
              </div>
              <UnitDisplay
                type="energy"
                value={summedTotals.energy_kcal}
                primaryClassName="text-[15px] font-semibold text-positive tabular-nums"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full h-12 rounded-xl bg-positive text-on-positive text-[14px] font-semibold transition-transform active:scale-95 disabled:opacity-60"
            >
              {saving ? 'Saving Meal…' : editingMeal ? 'Save Changes' : 'Create Meal'}
            </button>
          </form>
        </motion.div>
      </motion.div>
    </AnimatePresence>,
    document.body
  );
}
