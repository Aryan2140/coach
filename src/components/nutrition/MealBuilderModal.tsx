'use client';

import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Minus, Plus, Search, Trash2, Utensils, X } from 'lucide-react';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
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
  const [name, setName] = useState(editingMeal?.name ?? '');
  const [mealSlot, setMealSlot] = useState<Meal['meal_slot']>(
    editingMeal?.meal_slot ?? 'breakfast'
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
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const result = await saveMealWithIngredientsAndSchedule(supabase, user.id, {
        mealId: editingMeal?.id,
        name,
        meal_slot: mealSlot,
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

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4"
      >
        <motion.div
          initial={{ y: 36, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 36, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 30 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-lg max-h-[90dvh] rounded-2xl bg-[#141418] border border-white/[0.10] flex flex-col overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <Utensils className="w-4 h-4 text-[#B8FF3B]" />
              <h2 className="text-[15px] font-semibold text-[#F5F5F7]">
                {editingMeal ? 'Edit Meal' : 'Meal Builder'}
              </h2>
            </div>
            <button type="button" onClick={onClose} className="text-[#8E8E98]">
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 space-y-3.5">
            {error && (
              <div className="rounded-xl bg-[#FF5A5F]/10 border border-[#FF5A5F]/35 px-3 py-2 text-[12px] text-[#FF5A5F]">
                {error}
              </div>
            )}

            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder='Meal name (e.g. "Morning Fuel", "Post-Lift Bowl")'
              className="w-full h-10 px-3 rounded-xl bg-[#0A0A0C] border border-white/[0.09] text-[13px] text-[#F5F5F7] placeholder:text-[#8E8E98]/60 focus:outline-none focus:border-[#B8FF3B]/60"
            />

            {/* Slot & Time */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                {MEAL_SLOTS.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setMealSlot(slot)}
                    className={`px-2.5 h-7 rounded-lg text-[11px] font-mono whitespace-nowrap border ${
                      mealSlot === slot
                        ? 'bg-[#B8FF3B]/15 border-[#B8FF3B]/50 text-[#B8FF3B]'
                        : 'bg-[#0A0A0C] border-white/[0.07] text-[#8E8E98]'
                    }`}
                  >
                    {MEAL_SLOT_LABELS[slot]}
                  </button>
                ))}
              </div>

              <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.07] p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono uppercase text-[#8E8E98]">
                    Schedule & Time
                  </span>
                  <input
                    type="time"
                    value={scheduledTime}
                    onChange={(e) => setScheduledTime(e.target.value)}
                    className="h-7 px-2 rounded-md bg-[#141418] border border-white/[0.08] text-[12px] font-mono text-[#F5F5F7] focus:outline-none"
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
                      className={`h-8 rounded-lg border text-[11px] font-medium ${
                        recurrenceType === id
                          ? 'bg-[#9D6BFF]/15 border-[#9D6BFF]/50 text-[#F5F5F7]'
                          : 'bg-[#141418] border-white/[0.07] text-[#8E8E98]'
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
                          className={`h-8 rounded-lg text-[10px] font-mono border ${
                            on
                              ? 'bg-[#00E5FF]/15 border-[#00E5FF]/50 text-[#00E5FF]'
                              : 'bg-[#141418] border-white/[0.07] text-[#8E8E98]'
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
                    <div className="rounded-lg bg-[#141418] border border-white/[0.07] px-2.5 py-1.5">
                      <label className="block text-[9px] font-mono uppercase text-[#8E8E98]">
                        Every N Days
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={intervalValue}
                        onChange={(e) => setIntervalValue(Math.max(1, Number(e.target.value) || 1))}
                        className="w-full bg-transparent text-[13px] font-mono font-semibold text-[#F5F5F7] focus:outline-none"
                      />
                    </div>
                    <div className="rounded-lg bg-[#141418] border border-white/[0.07] px-2.5 py-1.5">
                      <label className="block text-[9px] font-mono uppercase text-[#8E8E98]">
                        Anchor Date
                      </label>
                      <input
                        type="date"
                        value={anchorDate}
                        onChange={(e) => setAnchorDate(e.target.value)}
                        className="w-full bg-transparent text-[12px] font-mono text-[#F5F5F7] focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Ingredient Combiner */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono uppercase text-[#8E8E98]">
                  Ingredients ({draftIngredients.length})
                </span>
                <button
                  type="button"
                  onClick={onOpenNewIngredient}
                  className="text-[11px] font-mono text-[#00E5FF] hover:underline"
                >
                  + New Ingredient
                </button>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-[#8E8E98] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={foodQuery}
                  onChange={(e) => setFoodQuery(e.target.value)}
                  placeholder="Search saved ingredients to add…"
                  className="w-full h-9 pl-9 pr-3 rounded-xl bg-[#0A0A0C] border border-white/[0.08] text-[13px] text-[#F5F5F7] placeholder:text-[#8E8E98]/60 focus:outline-none focus:border-[#00E5FF]/50"
                />
              </div>

              {(foodQuery.trim().length > 0 || draftIngredients.length === 0) &&
                matchingFoods.length > 0 && (
                  <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.09] divide-y divide-white/[0.05] max-h-40 overflow-y-auto">
                    {matchingFoods.map((fi) => (
                      <button
                        key={fi.id}
                        type="button"
                        onClick={() => handleAddFood(fi)}
                        className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-[#141418]"
                      >
                        <div className="min-w-0">
                          <div className="text-[12px] font-medium text-[#F5F5F7] truncate">
                            {fi.name}
                          </div>
                          <div className="text-[10px] font-mono text-[#8E8E98]">
                            {fi.serving_size}
                            {fi.serving_unit} · P {Math.round(fi.protein_g)}g C{' '}
                            {Math.round(fi.carbs_g)}g F {Math.round(fi.fat_g)}g
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <UnitDisplay type="energy" value={Number(fi.energy_kcal)} className="text-[11px]" />
                          <Plus className="w-3.5 h-3.5 text-[#00E5FF]" />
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
                        className="rounded-xl bg-[#0A0A0C] border border-white/[0.07] px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-[13px] font-medium text-[#F5F5F7] truncate">
                            {fi.name}
                          </div>
                          <div className="text-[10px] font-mono text-[#8E8E98]">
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
                                        quantity: Math.max(0.25, Number((d.quantity - 0.5).toFixed(2))),
                                      }
                                    : d
                                )
                              )
                            }
                            className="w-7 h-7 rounded-lg bg-[#141418] border border-white/[0.07] flex items-center justify-center text-[#8E8E98]"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <input
                            type="number"
                            step="any"
                            min="0.01"
                            value={item.quantity}
                            onChange={(e) => {
                              const q = Math.max(0.1, Number(e.target.value) || 0.1);
                              setDraftIngredients((prev) =>
                                prev.map((d) =>
                                  d.food_item_id === item.food_item_id ? { ...d, quantity: q } : d
                                )
                              );
                            }}
                            className="w-12 text-center bg-transparent text-[12px] font-mono font-semibold text-[#F5F5F7] focus:outline-none tabular-nums"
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
                            className="w-7 h-7 rounded-lg bg-[#141418] border border-white/[0.07] flex items-center justify-center text-[#8E8E98]"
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
                            className="w-7 h-7 rounded-lg bg-[#141418] border border-white/[0.07] flex items-center justify-center text-[#8E8E98] hover:text-[#FF5A5F]"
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
            <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.08] p-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-mono uppercase text-[#8E8E98]">Meal Totals</div>
                <div className="text-[12px] font-mono text-[#F5F5F7] mt-0.5">
                  P {Math.round(summedTotals.protein_g)}g · C {Math.round(summedTotals.carbs_g)}g · F{' '}
                  {Math.round(summedTotals.fat_g)}g
                </div>
              </div>
              <UnitDisplay
                type="energy"
                value={summedTotals.energy_kcal}
                primaryClassName="text-[15px] font-mono font-semibold text-[#B8FF3B] tabular-nums"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full h-11 rounded-xl bg-[#B8FF3B] text-[#0A0A0C] text-[14px] font-semibold disabled:opacity-60"
            >
              {saving ? 'Saving Meal…' : editingMeal ? 'Save Changes' : 'Create Meal'}
            </button>
          </form>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
