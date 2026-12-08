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
      className="relative overflow-hidden rounded-2xl bg-surface border border-line p-4 space-y-2"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Utensils className="w-3.5 h-3.5 text-muted shrink-0" aria-hidden="true" />
          <span className="text-[12px] font-medium text-muted truncate">
            Next Meal
          </span>
        </div>
        {nextMeal?.schedule.scheduled_time ? (
          <span className="text-[12px] text-muted tabular-nums shrink-0">
            {formatTimeShort(nextMeal.schedule.scheduled_time)}
          </span>
        ) : (
          <Link
            href="/nutrition"
            className="text-[12px] font-medium text-muted hover:text-ink transition-colors shrink-0"
          >
            Meals
          </Link>
        )}
      </div>

      {nextMeal ? (
        <div ref={cardRef} className="relative rounded-xl overflow-hidden">
          <motion.div
            style={{ opacity: bgOpacity }}
            className="absolute inset-0 rounded-xl bg-control border border-line-strong flex items-center pl-3 pointer-events-none"
          >
            <span className="text-[12px] font-medium text-ink">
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
            className="relative z-10 bg-surface space-y-1.5 touch-pan-y cursor-grab active:cursor-grabbing"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <span className="text-[15px] font-semibold text-ink truncate">
                    {nextMeal.meal.name}
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-muted shrink-0" aria-hidden="true" />
                </div>
                <div className="text-[12px] text-muted tabular-nums flex items-center gap-1.5 flex-wrap">
                  <UnitDisplay
                    type="energy"
                    value={nextMeal.totals.energy_kcal}
                    primaryClassName="font-medium text-ink tabular-nums"
                    secondaryClassName="hidden"
                  />
                  <span>·</span>
                  <span>
                    P {Math.round(nextMeal.totals.protein_g)}g · C{' '}
                    {Math.round(nextMeal.totals.carbs_g)}g · F{' '}
                    {Math.round(nextMeal.totals.fat_g)}g
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onCompleteMeal(nextMeal)}
                aria-label={`Log ${nextMeal.meal.name}`}
                className="h-10 px-3.5 rounded-xl bg-control border border-line text-ink text-[12px] font-semibold inline-flex items-center gap-1.5 hover:border-line-strong transition-colors touch-manipulation shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <Check className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
                <span>Log</span>
              </button>
            </div>

            {nextMeal.ingredients.length > 0 && (
              <p className="text-[11px] text-muted truncate pt-1 border-t border-line tabular-nums">
                {nextMeal.ingredients
                  .map((ing) => `${ing.quantity}× ${ing.foodItem.name}`)
                  .join(' · ')}
              </p>
            )}
          </motion.div>
        </div>
      ) : hasScheduledMealsToday ? (
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="text-[13px] text-muted">All meals logged today.</span>
          <Link
            href="/nutrition"
            className="h-9 px-3 rounded-xl bg-control border border-line text-[12px] font-medium text-ink inline-flex items-center hover:border-line-strong transition-colors"
          >
            Manage
          </Link>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="text-[13px] text-muted">No meals scheduled today.</span>
          <Link
            href="/nutrition"
            className="h-10 px-3.5 rounded-xl bg-control border border-line text-ink text-[12px] font-semibold inline-flex items-center gap-1.5 hover:border-line-strong transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-muted" aria-hidden="true" />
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
            className="absolute inset-x-0 bottom-0 z-20 bg-surface border-t border-line-strong px-4 py-2 flex items-center justify-between gap-2"
          >
            <span className="text-[12px] font-medium text-ink truncate">
              Logged {undoState.mealName}
            </span>
            <button
              type="button"
              onClick={onUndoMeal}
              aria-label={`Undo ${undoState.mealName}`}
              className="h-9 px-3 rounded-xl bg-control border border-line text-ink text-[12px] font-semibold inline-flex items-center gap-1.5 hover:border-line-strong transition-colors shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Undo</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
