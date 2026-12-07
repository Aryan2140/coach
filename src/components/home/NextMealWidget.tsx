'use client';

import React, { useRef } from 'react';
import Link from 'next/link';
import {
  animate,
  AnimatePresence,
  motion,
  useMotionValue,
  useTransform,
} from 'framer-motion';
import { Check, ChevronRight, Plus, RotateCcw, Utensils } from 'lucide-react';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import {
  formatTimeShort,
  MEAL_SLOT_LABELS,
  type ScheduledMealItem,
} from '@/lib/nutrition';
import type { UndoToastState } from '@/lib/useUndoToast';

export function NextMealWidget({
  nextMeal,
  hasScheduledMealsToday,
  undoState,
  onCompleteMeal,
  onUndoMeal,
}: {
  nextMeal: ScheduledMealItem | null;
  hasScheduledMealsToday: boolean;
  undoState: UndoToastState | null;
  onCompleteMeal: (item: ScheduledMealItem) => void;
  onUndoMeal: () => void;
}) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const dragX = useMotionValue(0);
  const bgOpacity = useTransform(dragX, [0, 180], [0.15, 0.85]);

  return (
    <section
      data-testid="widget-next-meal"
      className="relative overflow-hidden rounded-2xl bg-accent-tint/70 border border-positive/35 p-3.5 space-y-2"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Utensils className="w-3.5 h-3.5 text-positive" />
          <span className="text-[12px] font-semibold text-positive">
            Next Meal
          </span>
        </div>
        {nextMeal?.schedule.scheduled_time ? (
          <span className="text-[12px] text-muted tabular-nums">
            {formatTimeShort(nextMeal.schedule.scheduled_time)}
          </span>
        ) : (
          <Link
            href="/nutrition"
            className="text-[12px] font-medium text-positive hover:underline"
          >
            Meals
          </Link>
        )}
      </div>

      {nextMeal ? (
        <div ref={cardRef} className="relative rounded-xl overflow-hidden">
          <motion.div
            style={{ opacity: bgOpacity }}
            className="absolute inset-0 rounded-xl bg-positive/20 border border-positive/40 flex items-center pl-4 pointer-events-none"
          >
            <span className="text-[12px] font-semibold text-positive">
              Slide to log
            </span>
          </motion.div>

          <motion.div
            drag="x"
            dragDirectionLock
            dragMomentum={false}
            dragConstraints={{ left: 0, right: 320 }}
            dragElastic={0.05}
            style={{ x: dragX }}
            onDragEnd={(_, info) => {
              const width = cardRef.current?.offsetWidth ?? 300;
              if (info.offset.x >= width * 0.85) {
                animate(dragX, 0, { type: 'spring', stiffness: 450, damping: 34 });
                onCompleteMeal(nextMeal);
              } else {
                animate(dragX, 0, { type: 'spring', stiffness: 450, damping: 34 });
              }
            }}
            className="relative z-10 rounded-xl bg-surface border border-line p-3 space-y-2 touch-pan-y cursor-grab active:cursor-grabbing"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <span className="text-[15px] font-semibold text-ink truncate">
                    {nextMeal.meal.name}
                  </span>
                  <ChevronRight className="w-4 h-4 text-positive/70 shrink-0" />
                </div>
                <div className="text-[12px] text-muted tabular-nums">
                  {MEAL_SLOT_LABELS[nextMeal.meal.meal_slot]} · P{' '}
                  {Math.round(nextMeal.totals.protein_g)}g · C{' '}
                  {Math.round(nextMeal.totals.carbs_g)}g · F{' '}
                  {Math.round(nextMeal.totals.fat_g)}g
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <UnitDisplay
                  type="energy"
                  value={nextMeal.totals.energy_kcal}
                  className="text-[12px]"
                />
                <button
                  type="button"
                  onClick={() => onCompleteMeal(nextMeal)}
                  aria-label={`Log ${nextMeal.meal.name}`}
                  className="min-h-12 px-3.5 rounded-xl bg-positive text-on-positive text-[12px] font-semibold inline-flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>Log</span>
                </button>
              </div>
            </div>

            {nextMeal.ingredients.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1.5 border-t border-line">
                {nextMeal.ingredients.map((ing) => (
                  <span
                    key={ing.id}
                    className="px-2 py-0.5 rounded-md bg-elevated border border-line text-[11px] text-ink/90 tabular-nums"
                  >
                    {ing.quantity}× {ing.foodItem.name}
                  </span>
                ))}
              </div>
            )}
          </motion.div>
        </div>
      ) : hasScheduledMealsToday ? (
        <div className="rounded-xl bg-surface border border-positive/30 px-3.5 py-2.5 flex items-center justify-between gap-2">
          <span className="text-[13px] text-ink">All meals logged today.</span>
          <Link
            href="/nutrition"
            className="min-h-12 px-2 -my-2 inline-flex items-center text-[12px] text-positive font-semibold"
          >
            Manage
          </Link>
        </div>
      ) : (
        <div className="rounded-xl bg-surface border border-dashed border-line-strong px-3.5 py-2.5 flex items-center justify-between gap-2">
          <span className="text-[13px] text-muted">No meals scheduled today.</span>
          <Link
            href="/nutrition"
            className="min-h-12 px-3.5 rounded-xl bg-positive text-on-positive text-[12px] font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Build Meal</span>
          </Link>
        </div>
      )}

      <AnimatePresence>
        {undoState && (
          <motion.div
            data-testid="home-meal-undo-bar"
            role="status"
            aria-live="polite"
            aria-atomic="true"
            initial={{ y: '100%', opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="absolute inset-x-0 bottom-0 z-20 bg-elevated border-t border-positive/50 px-3.5 py-1.5 flex items-center justify-between gap-2"
          >
            <span className="text-[12px] font-medium text-ink truncate">
              Logged {undoState.mealName}
            </span>
            <button
              type="button"
              onClick={onUndoMeal}
              aria-label={`Undo ${undoState.mealName}`}
              className="min-h-12 px-3 rounded-xl bg-positive text-on-positive text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Undo</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
