'use client';

import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Plus, RotateCcw, Share2, Utensils } from 'lucide-react';
import { SmartEmptyState } from '@/components/ui/SmartEmptyState';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import {
  formatTimeShort,
  MEAL_SLOT_LABELS,
  type ScheduledMealItem,
} from '@/lib/nutrition';
import type { UndoToastState } from '@/lib/useUndoToast';

export function DailyMealExecution({
  scheduledMeals,
  nextMeal,
  hasAnyMeals,
  undoState,
  onCompleteMeal,
  onUndoMeal,
  onUnlogMeal,
  onBuildMeal,
  onImportJson,
}: {
  scheduledMeals: ScheduledMealItem[];
  nextMeal: ScheduledMealItem | null;
  hasAnyMeals: boolean;
  undoState: UndoToastState | null;
  onCompleteMeal: (item: ScheduledMealItem) => void;
  onUndoMeal: () => void;
  onUnlogMeal: (logId: string) => void;
  onBuildMeal: () => void;
  onImportJson: () => void;
}) {
  return (
    <div className="space-y-4">
      <section className="relative overflow-hidden rounded-2xl bg-surface border border-line p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-semibold text-positive">
            Next Meal
          </span>
          {nextMeal?.schedule.scheduled_time && (
            <span className="text-[12px] font-medium text-muted tabular-nums">
              {formatTimeShort(nextMeal.schedule.scheduled_time)}
            </span>
          )}
        </div>

        {nextMeal ? (
          <div className="rounded-xl bg-canvas border border-line p-3.5 space-y-2.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[15px] font-semibold text-ink">
                  {nextMeal.meal.name}
                </div>
                <div className="text-[12px] text-muted mt-0.5 tabular-nums">
                  {MEAL_SLOT_LABELS[nextMeal.meal.meal_slot]} · P{' '}
                  {Math.round(nextMeal.totals.protein_g)}g · C{' '}
                  {Math.round(nextMeal.totals.carbs_g)}g · F{' '}
                  {Math.round(nextMeal.totals.fat_g)}g
                </div>
              </div>

              <button
                type="button"
                onClick={() => onCompleteMeal(nextMeal)}
                className="min-h-12 px-4 rounded-xl bg-positive text-on-positive text-[13px] font-semibold inline-flex items-center gap-1.5 shrink-0 transition-transform active:scale-95"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Complete</span>
              </button>
            </div>

            <div className="flex items-center justify-between text-[12px] pt-1.5 border-t border-line gap-2 tabular-nums">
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
          </div>
        ) : scheduledMeals.length > 0 ? (
          <div className="rounded-xl bg-canvas border border-dashed border-line-strong p-3.5 flex items-center justify-between gap-3">
            <span className="text-[12px] text-muted">
              All scheduled meals logged.
            </span>
            <button
              type="button"
              onClick={onBuildMeal}
              className="min-h-12 px-2.5 inline-flex items-center text-[13px] font-medium text-positive transition-transform active:scale-95"
            >
              + Build Meal
            </button>
          </div>
        ) : (
          <SmartEmptyState
            compact
            icon={<Utensils className="w-4 h-4" />}
            title="No meals scheduled"
            actions={[
              {
                label: 'Build Meal',
                variant: 'secondary',
                icon: <Plus className="w-3.5 h-3.5" />,
                onClick: onBuildMeal,
              },
              ...(!hasAnyMeals
                ? [
                    {
                      label: 'Import JSON',
                      variant: 'outline' as const,
                      icon: <Share2 className="w-3.5 h-3.5 text-positive" />,
                      onClick: onImportJson,
                    },
                  ]
                : []),
            ]}
          />
        )}

        <AnimatePresence>
          {undoState && (
            <motion.div
              role="status"
              aria-live="polite"
              aria-atomic="true"
              initial={{ y: '100%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="absolute inset-x-0 bottom-0 bg-elevated border-t border-positive/45 px-4 py-2 flex items-center justify-between gap-2"
            >
              <span className="text-[13px] font-medium text-ink truncate">
                Logged {undoState.mealName}
              </span>
              <button
                type="button"
                onClick={onUndoMeal}
                className="min-h-12 px-3.5 rounded-xl bg-positive text-on-positive text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0 transition-transform active:scale-95"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Undo</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {scheduledMeals.length > 0 && (
        <section className="rounded-2xl bg-surface border border-line p-4 space-y-2.5">
          <span className="block text-[13px] font-semibold text-muted">
            Today&apos;s Schedule ({scheduledMeals.filter((m) => m.isCompleted).length}/
            {scheduledMeals.length})
          </span>

          <div className="space-y-2">
            {scheduledMeals.map((item) => (
              <div
                key={item.meal.id}
                className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-3 ${
                  item.isCompleted
                    ? 'bg-canvas/60 border-positive/25 opacity-75'
                    : 'bg-canvas border-line'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {item.schedule.scheduled_time && (
                      <span className="text-[11px] font-medium text-accent tabular-nums">
                        {formatTimeShort(item.schedule.scheduled_time)}
                      </span>
                    )}
                    <span className="text-[14px] font-medium text-ink truncate">
                      {item.meal.name}
                    </span>
                  </div>
                  <div className="text-[12px] text-muted tabular-nums">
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
                      onClick={() => onUnlogMeal(item.completedLog!.id)}
                      aria-label={`Undo ${item.meal.name}`}
                      className="w-12 h-12 rounded-xl bg-positive/15 border border-positive/45 text-positive flex items-center justify-center transition-transform active:scale-95 shrink-0"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onCompleteMeal(item)}
                      aria-label={`Complete ${item.meal.name}`}
                      className="w-12 h-12 rounded-xl bg-surface border border-line-strong text-muted hover:text-positive flex items-center justify-center transition-transform active:scale-95 shrink-0"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
