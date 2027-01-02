'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  animate,
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from 'framer-motion';
import { Check, ChevronRight, Plus, RotateCcw, Utensils } from 'lucide-react';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import {
  formatTimeShort,
  MEAL_SLOT_LABELS,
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
  const prefersReducedMotion = Boolean(useReducedMotion());
  const trackRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLDivElement | null>(null);
  const dragX = useMotionValue(0);
  const [maxTravel, setMaxTravel] = useState(210);
  const [detailOpen, setDetailOpen] = useState(false);

  const committingRef = useRef(false);
  const gestureRef = useRef<{
    pointerId: number | null;
    startX: number;
    startY: number;
    lastX: number;
    lastTime: number;
    velocityX: number;
    locked: 'none' | 'horizontal' | 'vertical';
    moved: boolean;
    source: 'track' | 'text';
  }>({
    pointerId: null,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastTime: 0,
    velocityX: 0,
    locked: 'none',
    moved: false,
    source: 'track',
  });

  useEffect(() => {
    const measure = () => {
      const trackW = trackRef.current?.offsetWidth ?? 320;
      const thumbW = thumbRef.current?.offsetWidth ?? 96;
      setMaxTravel(Math.max(120, trackW - thumbW - 8));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const ro = new ResizeObserver(measure);
    if (trackRef.current) ro.observe(trackRef.current);
    if (thumbRef.current) ro.observe(thumbRef.current);
    return () => ro.disconnect();
  }, [nextMeal?.meal.id]);

  // Reset committing guard and slider position whenever the active meal changes
  useEffect(() => {
    committingRef.current = false;
    dragX.set(0);
  }, [nextMeal?.meal.id, dragX]);

  // Synchronized transforms so the entire meal text slides off right alongside the thumb
  const textShiftX = useTransform(dragX, [0, maxTravel], [0, maxTravel + 80]);
  const textOpacity = useTransform(
    dragX,
    [0, maxTravel * 0.78, maxTravel],
    [1, 0.35, 0]
  );
  const revealOpacity = useTransform(dragX, [14, maxTravel * 0.48], [0, 1]);
  const fillScaleX = useTransform(dragX, [0, maxTravel], [0, 1]);
  const hintOpacity = useTransform(dragX, [0, maxTravel * 0.32], [1, 0]);

  const commitMealLog = (item: ScheduledMealItem) => {
    if (committingRef.current) return;
    committingRef.current = true;
    setDetailOpen(false);

    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(15);
      } catch {
        // ignore vibration errors
      }
    }

    if (prefersReducedMotion) {
      dragX.set(0);
      onCompleteMeal(item);
      return;
    }

    animate(dragX, maxTravel, {
      duration: 0.18,
      ease: [0.22, 1, 0.36, 1],
      onComplete: () => {
        onCompleteMeal(item);
      },
    });
  };

  const snapBack = () => {
    if (prefersReducedMotion) {
      dragX.set(0);
      return;
    }
    animate(dragX, 0, { type: 'spring', stiffness: 500, damping: 34 });
  };

  const handlePointerDown = (
    e: React.PointerEvent<HTMLElement>,
    source: 'track' | 'text'
  ) => {
    if (!nextMeal || committingRef.current) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    gestureRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastTime: performance.now(),
      velocityX: 0,
      locked: 'none',
      moved: false,
      source,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const g = gestureRef.current;
    if (g.pointerId !== e.pointerId || committingRef.current) return;

    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;

    if (g.locked === 'none') {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      g.locked = Math.abs(dx) >= Math.abs(dy) ? 'horizontal' : 'vertical';
      if (g.locked === 'horizontal') {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore pointer capture issues on synthetic events
        }
      }
    }
    if (g.locked !== 'horizontal') return;

    const now = performance.now();
    const dt = Math.max(1, now - g.lastTime);
    g.velocityX = (e.clientX - g.lastX) / dt;
    g.lastX = e.clientX;
    g.lastTime = now;

    if (Math.abs(dx) > 6) {
      g.moved = true;
    }

    const clamped = Math.max(0, Math.min(maxTravel, dx));
    dragX.set(clamped);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLElement>) => {
    const g = gestureRef.current;
    if (g.pointerId !== e.pointerId) return;
    g.pointerId = null;

    if (!nextMeal || committingRef.current) return;

    const currentX = dragX.get();
    const shouldCommit =
      g.locked === 'horizontal' &&
      (currentX >= maxTravel * 0.55 || (currentX > 28 && g.velocityX > 0.45));

    if (shouldCommit) {
      commitMealLog(nextMeal);
    } else if (currentX > 0) {
      snapBack();
    }
  };

  const handleTitleClick = () => {
    if (gestureRef.current.moved) {
      gestureRef.current.moved = false;
      return;
    }
    setDetailOpen(true);
  };

  const handleThumbClick = () => {
    if (gestureRef.current.moved) {
      gestureRef.current.moved = false;
      return;
    }
    if (nextMeal) {
      commitMealLog(nextMeal);
    }
  };

  const visibleIngredients = nextMeal
    ? nextMeal.ingredients.slice(0, MAX_VISIBLE_INGREDIENTS)
    : [];
  const hiddenIngredientCount = nextMeal
    ? Math.max(0, nextMeal.ingredients.length - visibleIngredients.length)
    : 0;

  const ingredientsLine =
    visibleIngredients.length > 0
      ? `${visibleIngredients
          .map((ing) => `${ing.quantity}× ${ing.foodItem.name}`)
          .join(' · ')}${hiddenIngredientCount > 0 ? ` · +${hiddenIngredientCount} more` : ''}`
      : 'Scheduled meal';

  return (
    <>
      <section
        data-testid="widget-next-meal"
        className="glass-card relative overflow-hidden rounded-[24px] p-3.5 space-y-2.5"
      >
        {/* Header Row */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0 text-[12.5px] font-medium text-muted">
            <Utensils className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">
              Next Meal
              {nextMeal?.schedule.scheduled_time && (
                <span className="tabular-nums">
                  {' · '}
                  {formatTimeShort(nextMeal.schedule.scheduled_time)}
                </span>
              )}
            </span>
          </div>

          {!nextMeal && (
            hasScheduledMealsToday ? (
              showManageWhenDone ? (
                <Link
                  href="/nutrition"
                  className="text-[12px] font-medium text-muted hover:text-ink transition-colors shrink-0"
                >
                  Meals
                </Link>
              ) : (
                <span className="text-[12px] font-medium text-accent shrink-0">
                  Done
                </span>
              )
            ) : (
              <Link
                href="/nutrition"
                className="text-[12px] font-medium text-muted hover:text-ink transition-colors shrink-0"
              >
                Meals
              </Link>
            )
          )}
        </div>

        {nextMeal ? (
          <div className="space-y-2.5">
            {/* Entire Meal Text slides smoothly right in lockstep with the Log thumb */}
            <div
              onPointerDown={(e) => handlePointerDown(e, 'text')}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerEnd}
              onPointerCancel={handlePointerEnd}
              className="relative overflow-hidden touch-pan-y cursor-grab active:cursor-grabbing"
            >
              {/* Subtle confirmation cue revealed behind the sliding text */}
              <motion.div
                aria-hidden="true"
                style={{ opacity: revealOpacity }}
                className="absolute inset-0 flex items-center gap-1.5 text-[13px] font-semibold text-accent pointer-events-none"
              >
                <Check className="w-4 h-4 shrink-0" />
                <span className="truncate">Logging {nextMeal.meal.name}</span>
              </motion.div>

              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div
                  key={nextMeal.meal.id}
                  initial={
                    prefersReducedMotion ? { opacity: 0 } : { x: -36, opacity: 0 }
                  }
                  animate={{ x: 0, opacity: 1 }}
                  exit={
                    prefersReducedMotion ? { opacity: 0 } : { x: 110, opacity: 0 }
                  }
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                >
                  <motion.div
                    style={{ x: textShiftX, opacity: textOpacity }}
                    className="space-y-0.5"
                  >
                    <button
                      type="button"
                      onClick={handleTitleClick}
                      className="inline-flex items-center gap-1 max-w-full text-left group rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <span className="text-[16px] font-semibold text-ink leading-tight truncate group-hover:text-ink/85">
                        {nextMeal.meal.name}
                      </span>
                      <ChevronRight
                        className="w-4 h-4 text-muted shrink-0 transition-transform group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </button>
                    <p className="text-[12px] text-muted leading-snug line-clamp-1 tabular-nums">
                      {ingredientsLine}
                    </p>
                  </motion.div>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Unified Recessed Dark Glass Slide-to-Log Track */}
            <div
              ref={trackRef}
              onPointerDown={(e) => handlePointerDown(e, 'track')}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerEnd}
              onPointerCancel={handlePointerEnd}
              className="relative h-11 min-h-[44px] rounded-full glass-track overflow-hidden select-none touch-pan-y cursor-grab active:cursor-grabbing flex items-center"
            >
              {/* Subtle theme-accent progress fill inside track */}
              <motion.div
                aria-hidden="true"
                style={{ scaleX: fillScaleX, transformOrigin: '0% 50%' }}
                className="absolute inset-0 bg-accent/22 pointer-events-none"
              />

              {/* Centered subtle guide text */}
              <motion.span
                aria-hidden="true"
                style={{ opacity: hintOpacity }}
                className="absolute inset-0 flex items-center justify-center pl-16 pr-3 text-[12px] font-medium text-muted pointer-events-none truncate"
              >
                Slide to Log →
              </motion.span>

              {/* Draggable + accessible tappable theme-coloured tactile Log thumb */}
              <motion.div
                ref={thumbRef}
                style={{ x: dragX }}
                className="relative z-10 m-[3px] shrink-0"
              >
                <motion.button
                  type="button"
                  onClick={handleThumbClick}
                  aria-label={`Log ${nextMeal.meal.name}`}
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 24, mass: 0.7 }}
                  className="h-[36px] px-4 rounded-full glass-pill-accent text-[13px] font-semibold inline-flex items-center gap-1.5 hover:brightness-105 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 focus-visible:ring-offset-canvas"
                >
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                  <span>Log</span>
                </motion.button>
              </motion.div>
            </div>
          </div>
        ) : hasScheduledMealsToday ? (
          <div className="py-1 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                aria-hidden="true"
                className="w-8 h-8 rounded-full glass-track text-accent flex items-center justify-center shrink-0"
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
                className="h-9 px-3 rounded-full glass-button text-[12px] font-medium text-ink inline-flex items-center hover:border-line-strong transition-colors shrink-0"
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
              className="h-10 px-3.5 rounded-full glass-button text-ink text-[12px] font-semibold inline-flex items-center gap-1.5 hover:border-line-strong transition-colors shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-muted" aria-hidden="true" />
              <span>Build Meal</span>
            </Link>
          </div>
        )}

        {/* Frosted Undo Strip anchored cleanly over the track region without altering card height */}
        <AnimatePresence>
          {undoState && (
            <motion.div
              data-testid="home-meal-undo-bar"
              role="status"
              aria-live="polite"
              aria-atomic="true"
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
              transition={{ duration: 0.18 }}
              className="absolute inset-x-0 bottom-0 z-20 h-[66px] glass-sheet bg-[var(--bg-surface-solid)]/92 border-0 border-t border-[var(--border-hairline)] rounded-t-none rounded-b-[24px] px-3.5 flex items-center justify-between gap-2"
            >
              <span className="text-[12.5px] font-medium text-ink truncate">
                Logged {undoState.mealName}
              </span>
              <motion.button
                type="button"
                onClick={onUndoMeal}
                aria-label={`Undo ${undoState.mealName}`}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
                transition={{ type: 'spring', stiffness: 520, damping: 24, mass: 0.7 }}
                className="h-9 px-3.5 rounded-full glass-button text-ink text-[12px] font-semibold inline-flex items-center gap-1.5 hover:border-line-strong transition-colors shrink-0 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Undo</span>
              </motion.button>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* Frosted Meal Detail Bottom Sheet when tapping meal title (e.g. Breakfast ›) */}
      <ModalSheet
        isOpen={detailOpen && Boolean(nextMeal)}
        onClose={() => setDetailOpen(false)}
        title={nextMeal?.meal.name ?? 'Meal'}
        subtitle={
          nextMeal
            ? `${MEAL_SLOT_LABELS[nextMeal.meal.meal_slot]}${
                nextMeal.schedule.scheduled_time
                  ? ` · ${formatTimeShort(nextMeal.schedule.scheduled_time)}`
                  : ''
              }`
            : undefined
        }
        icon={<Utensils className="w-4 h-4 text-muted shrink-0" />}
        closeLabel="Close meal details"
      >
        {nextMeal && (
          <div className="space-y-4">
            <div className="rounded-xl glass-recessed-card px-3.5 py-3 flex items-center justify-between gap-3 tabular-nums">
              <div className="space-y-0.5">
                <div className="text-[11px] font-medium text-muted">Totals</div>
                <div className="text-[13px] font-semibold text-ink">
                  P {Math.round(nextMeal.totals.protein_g)}g · C{' '}
                  {Math.round(nextMeal.totals.carbs_g)}g · F{' '}
                  {Math.round(nextMeal.totals.fat_g)}g
                </div>
              </div>
              <UnitDisplay
                type="energy"
                value={nextMeal.totals.energy_kcal}
                layout="stacked"
                primaryClassName="text-[14px] font-bold text-ink tabular-nums"
                secondaryClassName="text-[11px] text-muted tabular-nums"
                className="text-right shrink-0"
              />
            </div>

            {nextMeal.ingredients.length > 0 && (
              <div className="divide-y divide-[var(--border-hairline)]">
                {nextMeal.ingredients.map((ing) => (
                  <div
                    key={ing.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-[13px] tabular-nums"
                  >
                    <span className="text-ink font-medium truncate">
                      <span className="text-muted mr-1.5">{ing.quantity}×</span>
                      {ing.foodItem.name}
                    </span>
                    <UnitDisplay
                      type="energy"
                      value={Number(ing.foodItem.energy_kcal) * ing.quantity}
                      primaryClassName="text-[12px] font-medium text-muted tabular-nums"
                      secondaryClassName="hidden"
                      className="shrink-0"
                    />
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 gap-2 pt-1">
              <motion.button
                type="button"
                onClick={() => commitMealLog(nextMeal)}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 520, damping: 24, mass: 0.7 }}
                className="w-full h-12 rounded-full glass-pill-accent text-[14px] font-semibold inline-flex items-center justify-center gap-2 hover:brightness-105"
              >
                <Check className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
                <span>Log {nextMeal.meal.name}</span>
              </motion.button>
              <Link
                href="/nutrition"
                onClick={() => setDetailOpen(false)}
                className="w-full h-11 rounded-full glass-button text-ink text-[13px] font-medium inline-flex items-center justify-center hover:border-line-strong transition-colors"
              >
                Manage in Nutrition
              </Link>
            </div>
          </div>
        )}
      </ModalSheet>
    </>
  );
}
