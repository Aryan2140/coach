'use client';

import React, { useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowLeftRight, ArrowRight, Dumbbell, Plus, Upload } from 'lucide-react';
import { CoachAiIcon } from '@/components/ui/CoachAiIcon';
import { SmartEmptyState } from '@/components/ui/SmartEmptyState';
import { accentColorVar } from '@/lib/accentColors';
import type { DailyPriorityGoal } from '@/lib/progressionEngine';
import type { Split } from '@/types/database';

export function TodaySplitWidget({
  splits,
  selectedSplit,
  dailyGoal,
  isDeloadActive = false,
  sessionMode,
  onSetSessionMode,
  onCycleSplit,
  onOpenSwitchSplit,
  onOpenWorkout,
  onCreateSplit,
  onImportSplit,
}: {
  splits: Split[];
  selectedSplit: Split | null;
  dailyGoal: DailyPriorityGoal;
  isDeloadActive?: boolean;
  activeExerciseCount?: number;
  sessionMode: 'regular' | 'short';
  onSetSessionMode: (mode: 'regular' | 'short') => void;
  onCycleSplit?: (delta: -1 | 1) => void;
  onOpenSwitchSplit: () => void;
  onOpenWorkout: () => void;
  onCreateSplit: () => void;
  onImportSplit: () => void;
}) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [swipeDir, setSwipeDir] = useState<number>(1);
  const lastSplitIdRef = useRef<string | null>(selectedSplit?.id ?? null);

  const canSwipeSplits = splits.length > 1 && Boolean(onCycleSplit);

  const triggerCycle = (delta: -1 | 1) => {
    if (!onCycleSplit || splits.length <= 1) return;
    setSwipeDir(delta);
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(10);
      } catch {
        // ignore vibration errors
      }
    }
    onCycleSplit(delta);
  };

  if (selectedSplit?.id !== lastSplitIdRef.current) {
    lastSplitIdRef.current = selectedSplit?.id ?? null;
  }

  const coachCopy = isDeloadActive
    ? 'Deload week active. Weights auto-scaled to 85% with reduced sets to clear fatigue.'
    : dailyGoal.headline;

  return (
    <section
      data-testid="widget-today-split"
      className="flex flex-col gap-2.5 pt-0.5"
    >
      {/* Row 1: Today's Split label + Recessed Regular | Short Toggle directly on open canvas */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            aria-hidden="true"
            className="w-2 h-2 rounded-full shrink-0"
            style={{
              backgroundColor: selectedSplit
                ? accentColorVar(selectedSplit.accent_color)
                : 'var(--accent-primary)',
            }}
          />
          <span className="text-[13px] font-medium text-muted truncate">
            Today&apos;s Split
          </span>
          {isDeloadActive && (
            <span className="inline-flex items-center rounded-full glass-button px-2 py-0.5 text-[10px] font-medium text-muted shrink-0">
              Deload · 85%
            </span>
          )}
        </div>

        {selectedSplit && selectedSplit.short_enabled && (
          <div
            role="group"
            aria-label="Session length"
            className="inline-flex items-center h-[36px] rounded-full glass-recessed border border-[var(--border-hairline)] p-[3px] shrink-0"
          >
            {(['regular', 'short'] as const).map((m) => {
              const active = sessionMode === m;
              return (
                <button
                  key={m}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSetSessionMode(m)}
                  className={`relative h-full min-w-[62px] px-3 rounded-full text-[12px] leading-none inline-flex items-center justify-center transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    active
                      ? 'text-on-accent font-semibold'
                      : 'text-muted font-medium hover:text-ink'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId={prefersReducedMotion ? undefined : 'home-session-mode-thumb'}
                      transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-full bg-accent"
                    />
                  )}
                  <span className="relative z-10">
                    {m === 'regular' ? 'Regular' : 'Short'}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {splits.length === 0 ? (
        <div className="glass-card rounded-2xl p-3.5">
          <SmartEmptyState
            compact
            icon={<Dumbbell className="w-4 h-4" aria-hidden="true" />}
            title="No split scheduled today"
            actions={[
              {
                label: 'Create Split',
                variant: 'primary',
                icon: <Plus className="w-4 h-4" aria-hidden="true" />,
                onClick: onCreateSplit,
              },
              {
                label: 'Import Split',
                variant: 'outline',
                icon: <Upload className="w-4 h-4 text-muted" aria-hidden="true" />,
                onClick: onImportSplit,
              },
            ]}
          />
        </div>
      ) : selectedSplit ? (
        <>
          {/* Row 2: Bold Uppercase Split Title (swipe left/right to cycle) + Switch */}
          <div className="flex items-center justify-between gap-2 min-w-0">
            <motion.div
              drag={canSwipeSplits ? 'x' : false}
              dragDirectionLock
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.18}
              onDragEnd={(_, info) => {
                if (!canSwipeSplits) return;
                if (info.offset.x < -40 || info.velocity.x < -300) {
                  triggerCycle(1);
                } else if (info.offset.x > 40 || info.velocity.x > 300) {
                  triggerCycle(-1);
                }
              }}
              className={`min-w-0 flex-1 overflow-hidden ${
                canSwipeSplits ? 'touch-pan-y cursor-grab active:cursor-grabbing' : ''
              }`}
            >
              <AnimatePresence mode="popLayout" initial={false} custom={swipeDir}>
                <motion.h2
                  key={selectedSplit.id}
                  custom={swipeDir}
                  initial={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { x: swipeDir * 24, opacity: 0 }
                  }
                  animate={{ x: 0, opacity: 1 }}
                  exit={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { x: -swipeDir * 24, opacity: 0 }
                  }
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="text-[30px] sm:text-[34px] font-display font-extrabold uppercase tracking-[-0.02em] leading-[1.06] text-ink truncate"
                >
                  {selectedSplit.name}
                </motion.h2>
              </AnimatePresence>
            </motion.div>

            <button
              type="button"
              onClick={onOpenSwitchSplit}
              aria-label="Change split"
              className="min-h-[44px] -my-2 px-2.5 rounded-full text-[12px] font-medium text-muted hover:text-ink inline-flex items-center gap-1.5 transition-colors shrink-0 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Switch</span>
            </button>
          </div>

          {/* Row 3: COACH FOCUS — the ONLY element wrapped in a Smokey Liquid Glass card */}
          <div
            data-testid="widget-priority-goal"
            className="glass-card rounded-2xl px-3.5 py-2.5 flex items-stretch gap-3"
          >
            <span
              aria-hidden="true"
              className="w-[2.5px] rounded-full bg-accent/80 shrink-0 my-0.5"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">
                <CoachAiIcon className="w-3.5 h-3.5 shrink-0 text-muted" />
                <span>Coach Focus</span>
              </div>
              <p className="text-[13.5px] font-medium text-ink leading-[1.35] text-pretty">
                {coachCopy}
              </p>
            </div>
          </div>

          {/* Row 4: Full-width solid theme-accent primary button directly over open background */}
          <button
            type="button"
            onClick={onOpenWorkout}
            className="w-full h-12 min-h-[48px] px-4 mt-0.5 rounded-full bg-accent text-on-accent text-[14px] font-semibold inline-flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.985] transition-transform touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
          >
            <span className="truncate">Open Workout</span>
            <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          </button>
        </>
      ) : (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2.5">
            <h2 className="text-[30px] sm:text-[34px] font-display font-extrabold uppercase tracking-[-0.02em] leading-[1.06] text-ink truncate">
              Rest day
            </h2>
            <button
              type="button"
              onClick={onOpenSwitchSplit}
              aria-label="Choose a split"
              className="min-h-[44px] -my-2 px-2.5 rounded-full text-[12px] font-medium text-muted hover:text-ink inline-flex items-center gap-1.5 transition-colors shrink-0 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Start split</span>
            </button>
          </div>

          <div
            data-testid="widget-priority-goal"
            className="glass-card rounded-2xl px-3.5 py-2.5 flex items-stretch gap-3"
          >
            <span
              aria-hidden="true"
              className="w-[2.5px] rounded-full bg-accent/80 shrink-0 my-0.5"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">
                <CoachAiIcon className="w-3.5 h-3.5 shrink-0 text-muted" />
                <span>Coach Focus</span>
              </div>
              <p className="text-[13.5px] font-medium text-ink leading-[1.35] text-pretty">
                {dailyGoal.headline}
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
