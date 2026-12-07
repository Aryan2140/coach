'use client';

import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Info, Trash2 } from 'lucide-react';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import { TactileNumberPicker } from '@/components/workout/TactileNumberPicker';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import type { CoachAdvicePart } from '@/lib/progressionEngine';
import { getExerciseGoalAccent } from '@/lib/workoutHelpers';
import type { Exercise, SplitExercise } from '@/types/database';

const SLIDE_VARIANTS = {
  enter: (dir: number) => ({
    x: dir >= 0 ? 72 : -72,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
  },
  exit: (dir: number) => ({
    x: dir >= 0 ? -72 : 72,
    opacity: 0,
  }),
};

interface ActiveSetCardProps {
  slotKey: string;
  direction: number;
  currentExercise: Exercise | null;
  currentSplitExercise: SplitExercise;
  safeExerciseIdx: number;
  safeSetIdx: number;
  totalSetsForCurrent: number;
  adviceSentenceParts: CoachAdvicePart[];
  loggedSlots: Record<string, { setLogId: string }>;
  currentRecordedSetId: string | null;
  weightKg: number;
  reps: number;
  isEstimated: boolean;
  onWeightChange: (next: number) => void;
  onRepsChange: (next: number) => void;
  onEstimatedChange: (next: boolean) => void;
  onOpenInfo: (exercise: Exercise) => void;
  onDeleteCurrentSet: (setLogId: string) => void;
}

export function ActiveSetCard({
  slotKey,
  direction,
  currentExercise,
  currentSplitExercise,
  safeExerciseIdx,
  safeSetIdx,
  totalSetsForCurrent,
  adviceSentenceParts,
  loggedSlots,
  currentRecordedSetId,
  weightKg,
  reps,
  isEstimated,
  onWeightChange,
  onRepsChange,
  onEstimatedChange,
  onOpenInfo,
  onDeleteCurrentSet,
}: ActiveSetCardProps) {
  const { preferences } = usePreferences();
  const goalAccent = getExerciseGoalAccent(safeExerciseIdx);

  return (
    <div className="flex-1 min-h-0 relative overflow-hidden flex flex-col justify-between gap-2.5">
      <AnimatePresence mode="popLayout" initial={false} custom={direction}>
        <motion.div
          key={slotKey}
          custom={direction}
          variants={SLIDE_VARIANTS}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ duration: 0.17, ease: [0.22, 1, 0.36, 1] }}
          className="w-full flex-1 min-h-0 flex flex-col justify-between gap-2.5 md:grid md:grid-cols-2 md:gap-4 md:items-center"
        >
          {/* Header Block: Metadata + Full-Width Exercise Name + Single-Line Cycling Goal Strip */}
          <div className="flex flex-col gap-2 shrink-0 md:h-full md:justify-center">
            <div className="flex items-center justify-between gap-2 min-h-[48px]">
              <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
                {currentExercise?.primary_muscle && (
                  <span className="text-[12px] font-medium text-muted truncate">
                    {currentExercise.primary_muscle}
                  </span>
                )}
                <div
                  data-testid="set-indicator"
                  className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-surface border border-line"
                >
                  <span className="text-[12px] font-semibold text-ink tabular-nums">
                    Set {safeSetIdx + 1}/{totalSetsForCurrent}
                  </span>
                  <div className="flex items-center gap-1" aria-hidden="true">
                    {Array.from({ length: totalSetsForCurrent }).map((_, idx) => {
                      const done = Boolean(loggedSlots[`${currentSplitExercise.id}:${idx}`]);
                      const active = idx === safeSetIdx;
                      return (
                        <span
                          key={idx}
                          className={`w-1.5 h-1.5 rounded-full ${
                            done ? 'bg-positive' : active ? 'bg-accent' : 'bg-line-strong'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => currentExercise && onOpenInfo(currentExercise)}
                aria-label={`Form guide for ${currentExercise?.name ?? 'exercise'}`}
                className="w-12 h-12 min-w-12 min-h-12 -mr-2 rounded-full flex items-center justify-center text-muted hover:text-ink transition-colors shrink-0"
              >
                <Info className="w-5 h-5" />
              </button>
            </div>

            <h2
              data-testid="workout-exercise-name"
              className="w-full text-[25px] sm:text-[29px] font-display font-bold leading-[1.12] tracking-tight text-ink line-clamp-2"
            >
              {currentExercise?.name}
            </h2>

            {adviceSentenceParts.length > 0 && (
              <div
                data-testid="workout-target-banner"
                style={{
                  backgroundColor: goalAccent.bg,
                  color: goalAccent.fg,
                  borderColor: goalAccent.border,
                }}
                className="w-full rounded-xl border px-3.5 py-2"
              >
                <p
                  data-testid="workout-advice-sentence"
                  className="text-[13px] font-medium truncate tabular-nums"
                >
                  {adviceSentenceParts.map((part, idx) =>
                    part.bold ? (
                      <strong key={idx} className="font-bold">
                        {part.text}
                      </strong>
                    ) : (
                      <React.Fragment key={idx}>{part.text}</React.Fragment>
                    )
                  )}
                </p>
              </div>
            )}
          </div>

          {/* Pickers Stack (Est. pill tucked inside top-right corner of Reps picker) */}
          <div className="flex-1 min-h-0 flex flex-col justify-center gap-2.5">
            <TactileNumberPicker
              mode="weight"
              value={weightKg}
              stepKg={Number(currentSplitExercise.weight_step_kg ?? 2.5)}
              onChange={onWeightChange}
              headerRight={
                preferences.show_kg && preferences.show_lbs ? (
                  <UnitDisplay
                    type="mass"
                    value={weightKg}
                    primaryClassName="hidden"
                    secondaryClassName="text-[12px] font-medium text-muted tabular-nums"
                  />
                ) : undefined
              }
            />

            <TactileNumberPicker
              mode="reps"
              value={reps}
              onChange={onRepsChange}
              headerRight={
                <label className="min-h-12 min-w-12 -my-3 -mr-2 pr-1.5 flex items-center justify-end cursor-pointer select-none">
                  <input
                    type="checkbox"
                    data-testid="estimate-checkbox"
                    aria-label="Mark set as estimated"
                    checked={isEstimated}
                    onChange={(e) => onEstimatedChange(e.target.checked)}
                    className="sr-only"
                  />
                  <span
                    className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-colors ${
                      isEstimated
                        ? 'bg-accent text-on-accent border-accent'
                        : 'bg-elevated border-line text-muted'
                    }`}
                  >
                    Est.
                  </span>
                </label>
              }
            />

            {currentRecordedSetId && (
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="text-[12px] font-medium text-positive">
                  Set logged
                </span>
                <button
                  type="button"
                  data-testid="delete-current-set-btn"
                  onClick={() => onDeleteCurrentSet(currentRecordedSetId)}
                  aria-label="Delete logged set"
                  className="min-h-12 px-3 -my-2 rounded-xl text-danger text-[12px] font-medium inline-flex items-center gap-1.5 hover:bg-danger/10 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete</span>
                </button>
              </div>
            )}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
