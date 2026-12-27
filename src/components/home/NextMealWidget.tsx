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
import {
  formatTimeShort,
  type ScheduledMealItem,
} from '@/lib/nutrition';
import type { UndoToastState } from '@/lib/useUndoToast';

const MAX_VISIBLE_INGREDIENTS = 8;

export function NextMealWidget({
  nextMeal,
  hasScheduledMealsToday,
  undoState,
  onCompleteMeal,
  onUndoMeal,
  showManageWhenDone = true,
}: {
  nextMeal: ScheduledMealItem | null;
  hasScheduledMealsToday: boolean;
  undoState: UndoToastState | null;
  onCompleteMeal: (item: ScheduledMealItem) => void;
  onUndoMeal: () => void;
  showManageWhenDone?: boolean;
}) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const dragX = useMotionValue(0);
  const bgOpacity = useTransform(dragX, [0, 140], [0.15, 0.9]);

  const visibleIngredients = nextMeal
    ? nextMeal.ingredients.slice(0, MAX_VISIBLE_INGREDIENTS)
    : [];
  const hiddenIngredientCount = nextMeal
    ? Math.max(0, nextMeal.ingredients.length - visibleIngredients.length)
    : 0;

  return (
    <section
      data-testid="widget-next-meal"
      className="relative overflow-hidden rounded-2xl bg-accent-tint/70 border border-accent/35 p-4 space-y-2"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Utensils className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
          <span className="text-[12px] font-semibold text-accent truncate">
            Next Meal
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {nextMeal && (
            <span className="text-[11px] font-medium text-accent/80 hidden sm:inline">
              Slide →
            </span>
          )}
          {nextMeal?.schedule.scheduled_time ? (
            <span className="text-[12px] text-muted tabular-nums">
              {formatTimeShort(nextMeal.schedule.scheduled_time)}
            </span>
          ) : hasScheduledMealsToday ? (
            showManageWhenDone ? (
              <Link
                href="/nutrition"
                className="text-[12px] font-medium text-accent hover:underline transition-colors"
              >
                Meals
              </Link>
            ) : (
              <span className="text-[12px] font-medium text-accent">Done</span>
            )
          ) : (
            <Link
              href="/nutrition"
              className="text-[12px] font-medium text-accent hover:underline transition-colors"
            >
              Meals
            </Link>
          )}
        </div>
      </div>

      {nextMeal ? (
        <div ref={cardRef} className="relative rounded-xl overflow-hidden">
          <motion.div
            style={{ opacity: bgOpacity }}
            className="absolute inset-0 rounded-xl bg-accent/20 border border-accent/40 flex items-center pl-3 pointer-events-none"
          >
            <span className="text-[12px] font-semibold text-accent">
              Slide to log →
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
              if (info.offset.x >= width * 0.70) {
                animate(dragX, 0, { type: 'spring', stiffness: 450, damping: 34 });
                onCompleteMeal(nextMeal);
              } else {
                animate(dragX, 0, { type: 'spring', stiffness: 450, damping: 34 });
              }
            }}
            className="relative z-10 rounded-xl bg-surface border border-line p-3 space-y-2 touch-pan-y cursor-grab active:cursor-grabbing"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-center gap-1">
                  <span className="text-[15px] font-semibold text-ink truncate">
                    {nextMeal.meal.name}
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-accent/80 shrink-0" aria-hidden="true" />
                </div>

                {visibleIngredients.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 tabular-nums">
                    {visibleIngredients.map((ing) => (
                      <span
                        key={ing.id}
                        className="inline-flex items-center px-2 py-0.5 rounded-lg bg-control border border-line text-[11px] font-medium text-ink leading-snug max-w-full break-words"
                      >
                        <span className="text-muted mr-1">{ing.quantity}×</span>
                        <span>{ing.foodItem.name}</span>
                      </span>
                    ))}
                    {hiddenIngredientCount > 0 && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-accent-tint border border-accent/30 text-[11px] font-semibold text-accent leading-snug">
                        +{hiddenIngredientCount} more
                      </span>
                    )}
                  </div>
                ) : (
                  <p className="text-[12px] text-muted">Scheduled meal</p>
                )}
              </div>

              <div className="flex flex-col items-end gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onCompleteMeal(nextMeal)}
                  aria-label={`Log ${nextMeal.meal.name}`}
                  className="h-10 px-3.5 rounded-xl bg-accent text-on-accent text-[12px] font-semibold inline-flex items-center gap-1.5 hover:brightness-105 transition-transform active:scale-[0.98] touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Log</span>
                </button>
                <span className="sm:hidden text-[10.5px] text-accent font-medium leading-none pr-0.5">
                  Slide →
                </span>
              </div>
            </div>
          </motion.div>
        </div>
      ) : hasScheduledMealsToday ? (
        <div className="rounded-xl bg-surface border border-line px-3.5 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              aria-hidden="true"
              className="w-8 h-8 rounded-full bg-accent-tint border border-accent/35 text-accent flex items-center justify-center shrink-0"
            >
              <Check className="w-4 h-4 stroke-[2.5]" />
            </span>
            <span className="text-[14px] font-semibold text-ink truncate">
              All daily meals logged
            </span>
          </div>
          {showManageWhenDone && (
            <Link
              href="/nutrition"
              className="h-9 px-3 rounded-xl bg-control border border-line text-[12px] font-medium text-ink inline-flex items-center hover:border-line-strong transition-colors shrink-0"
            >
              Manage
            </Link>
          )}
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
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.18 }}
            className="rounded-xl bg-surface border border-line-strong px-3.5 py-2 flex items-center justify-between gap-2"
          >
            <span className="text-[12px] font-medium text-ink truncate">
              Logged {undoState.mealName}
            </span>
            <button
              type="button"
              onClick={onUndoMeal}
              aria-label={`Undo ${undoState.mealName}`}
              className="h-8 px-3 rounded-lg bg-control border border-line text-ink text-[12px] font-semibold inline-flex items-center gap-1.5 hover:border-line-strong transition-colors shrink-0 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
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
