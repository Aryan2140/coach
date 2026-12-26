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
    <div className="space-y-3">
      <section className="relative overflow-hidden rounded-2xl bg-surface border border-line p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[14px] font-semibold text-ink">
            Next Meal
          </h2>
          {nextMeal?.schedule.scheduled_time && (
            <span className="text-[12px] font-medium text-muted tabular-nums">
              {formatTimeShort(nextMeal.schedule.scheduled_time)}
            </span>
          )}
        </div>

        {nextMeal ? (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[15px] font-semibold text-ink truncate">
                  {nextMeal.meal.name}
                </div>
                <div className="text-[12px] text-muted mt-0.5 tabular-nums">
                  {MEAL_SLOT_LABELS[nextMeal.meal.meal_slot]} · P{' '}
                  {Math.round(nextMeal.totals.protein_g)}g · C{' '}
                  {Math.round(nextMeal.totals.carbs_g)}g · F{' '}
                  {Math.round(nextMeal.totals.fat_g)}g
                </div>
              </div>

              <UnitDisplay
                type="energy"
                value={nextMeal.totals.energy_kcal}
                layout="stacked"
                primaryClassName="text-[13px] font-semibold text-ink tabular-nums"
                secondaryClassName="text-[11px] font-medium text-muted tabular-nums"
                className="shrink-0 text-right"
              />
            </div>

            {nextMeal.ingredients.length > 0 && (
              <p className="text-[12px] text-muted truncate pt-2 border-t border-line tabular-nums">
                {nextMeal.ingredients
                  .map((i) => `${i.quantity}× ${i.foodItem.name}`)
                  .join(' · ')}
              </p>
            )}

            <button
              type="button"
              onClick={() => onCompleteMeal(nextMeal)}
              className="w-full h-12 px-4 rounded-xl bg-accent text-on-accent text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 hover:brightness-105 active:scale-[0.99] transition-transform touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>Complete {nextMeal.meal.name}</span>
            </button>
          </div>
        ) : scheduledMeals.length > 0 ? (
          <div className="pt-1 flex items-center justify-between gap-3">
            <span className="text-[13px] text-muted">
              All scheduled meals logged.
            </span>
            <button
              type="button"
              onClick={onBuildMeal}
              className="h-9 px-3 rounded-xl bg-control border border-line hover:border-line-strong text-[12px] font-medium text-ink transition-colors"
            >
              + Build Meal
            </button>
          </div>
        ) : (
          <SmartEmptyState
            compact
            icon={<Utensils className="w-4 h-4" aria-hidden="true" />}
            title="No meals scheduled"
            actions={[
              {
                label: 'Build Meal',
                variant: 'primary',
                icon: <Plus className="w-3.5 h-3.5" aria-hidden="true" />,
                onClick: onBuildMeal,
              },
              ...(!hasAnyMeals
                ? [
                    {
                      label: 'Import Meals',
                      variant: 'outline' as const,
                      icon: <Share2 className="w-3.5 h-3.5 text-muted" aria-hidden="true" />,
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
              className="absolute inset-x-0 bottom-0 bg-surface border-t border-line-strong px-4 py-2.5 flex items-center justify-between gap-2"
            >
              <span className="text-[13px] font-medium text-ink truncate">
                Logged {undoState.mealName}
              </span>
              <button
                type="button"
                onClick={onUndoMeal}
                className="h-9 px-3 rounded-xl bg-control border border-line hover:border-line-strong text-ink text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Undo</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {scheduledMeals.length > 0 && (
        <section className="rounded-2xl bg-surface border border-line p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[14px] font-semibold text-ink">
              Today&apos;s Schedule
            </h2>
            <span className="text-[12px] text-muted tabular-nums">
              {scheduledMeals.filter((m) => m.isCompleted).length}/
              {scheduledMeals.length}
            </span>
          </div>

          <div className="divide-y divide-line border-t border-line">
            {scheduledMeals.map((item) => (
              <div
                key={item.meal.id}
                className={`py-2.5 first:pt-2.5 last:pb-0 flex items-center justify-between gap-3 ${
                  item.isCompleted ? 'opacity-65' : ''
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {item.schedule.scheduled_time && (
                      <span className="text-[11px] font-medium text-muted tabular-nums shrink-0">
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
                      className="w-10 h-10 rounded-xl bg-accent-tint border border-accent/35 text-accent flex items-center justify-center transition-colors touch-manipulation shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <Check className="w-4 h-4" aria-hidden="true" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onCompleteMeal(item)}
                      aria-label={`Complete ${item.meal.name}`}
                      className="w-10 h-10 rounded-xl bg-control border border-line hover:border-line-strong text-muted hover:text-ink flex items-center justify-center transition-colors touch-manipulation shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <Check className="w-4 h-4" aria-hidden="true" />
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
