'use client';

import React, { useMemo, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { CoachAiIcon } from '@/components/ui/CoachAiIcon';
import { calculateNextSessionTarget } from '@/lib/progression/exerciseTarget';

const DEMO_CONFIG = {
  exerciseId: 'landing-demo',
  exerciseName: 'Incline Dumbbell Press',
  targetSets: 1,
  repMin: 6,
  repMax: 10,
  weightStepKg: 2.5,
  weightMode: 'mass' as const,
};

const DEMO_WEIGHT_KG = 32;

export function CoachAimDemo() {
  const [reps, setReps] = useState(8);

  const target = useMemo(
    () =>
      calculateNextSessionTarget(DEMO_CONFIG, [
        {
          workoutLogId: 'demo-session',
          startedAt: '2026-12-20T09:00:00Z',
          sets: [
            {
              setNumber: 1,
              weightKg: DEMO_WEIGHT_KG,
              reps,
              isEstimated: false,
              isWarmup: false,
            },
          ],
        },
      ]),
    [reps]
  );

  const isWeightJump = target.action === 'increase_weight';
  const nextWeight = target.targetWeightKg ?? DEMO_WEIGHT_KG;
  const nextReps = target.targetRepsPerSet[0] ?? DEMO_CONFIG.repMin;
  const repsLeft = DEMO_CONFIG.repMax - reps;

  return (
    <div className="rounded-2xl bg-surface border border-line divide-y divide-line">
      <div className="px-4 py-3.5 flex items-baseline justify-between gap-3">
        <span className="text-[14px] font-semibold text-ink truncate">
          {DEMO_CONFIG.exerciseName}
        </span>
        <span className="text-[12px] text-muted tabular-nums shrink-0">
          {DEMO_CONFIG.repMin}-{DEMO_CONFIG.repMax} reps
        </span>
      </div>

      <div className="px-4 py-3 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-[12px] text-muted">Last set logged</div>
          <div className="text-[15px] font-semibold text-ink tabular-nums">
            {DEMO_WEIGHT_KG} kg × {reps}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setReps((prev) => Math.max(DEMO_CONFIG.repMin, prev - 1))}
            disabled={reps <= DEMO_CONFIG.repMin}
            aria-label="Decrease logged reps"
            className="w-10 h-10 rounded-xl bg-control border border-line text-ink flex items-center justify-center hover:border-line-strong active:scale-[0.97] transition-[border-color,transform,opacity] touch-manipulation disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Minus className="w-4 h-4" aria-hidden="true" />
          </button>
          <span
            aria-live="polite"
            className="w-8 text-center text-[15px] font-semibold text-ink tabular-nums"
          >
            {reps}
          </span>
          <button
            type="button"
            onClick={() => setReps((prev) => Math.min(DEMO_CONFIG.repMax, prev + 1))}
            disabled={reps >= DEMO_CONFIG.repMax}
            aria-label="Increase logged reps"
            className="w-10 h-10 rounded-xl bg-control border border-line text-ink flex items-center justify-center hover:border-line-strong active:scale-[0.97] transition-[border-color,transform,opacity] touch-manipulation disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="p-3.5">
        <div
          data-testid="landing-coach-focus"
          className="rounded-xl bg-accent-tint/85 border border-accent/25 px-3 py-2.5 flex items-center justify-between gap-3"
        >
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-accent">
              <CoachAiIcon className="w-3 h-3 shrink-0" />
              <span>Coach Focus</span>
            </div>
            <p className="text-[13.5px] font-medium text-ink leading-snug text-pretty">
              {isWeightJump
                ? 'Top of range hit. Add load next session.'
                : repsLeft === 1
                  ? '1 rep away from unlocking 34.5 kg.'
                  : `Build toward ${DEMO_CONFIG.repMax} reps before adding load.`}
            </p>
          </div>
          <div
            aria-live="polite"
            className={`text-right text-[14px] font-semibold tabular-nums shrink-0 transition-colors ${
              isWeightJump ? 'text-accent' : 'text-ink'
            }`}
          >
            {nextWeight} kg × {nextReps}
          </div>
        </div>
      </div>
    </div>
  );
}
