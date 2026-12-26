'use client';

import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Flame, Info, ListChecks, Minus, Plus, Trash2, Trophy } from 'lucide-react';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import { TactileNumberPicker } from '@/components/workout/TactileNumberPicker';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import type { WorkoutPrChasePill } from '@/lib/friends';
import type { CoachAdvicePart } from '@/lib/progressionEngine';
import { formatRestClock } from '@/lib/restTimer';
import { formatPlateLevel } from '@/lib/units';
import { getExerciseGoalAccent } from '@/lib/workoutHelpers';
import type { Exercise, WeightMode } from '@/types/database';

const SLIDE_VARIANTS = {
  enter: (dir: number) => ({
    x: dir >= 0 ? -72 : 72,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
  },
  exit: (dir: number) => ({
    x: dir >= 0 ? 72 : -72,
    opacity: 0,
  }),
};

interface ActiveSetCardProps {
  slotKey: string;
  slotPrefix: string;
  direction: number;
  currentExercise: Exercise | null;
  weightStepKg: number;
  weightMode?: WeightMode;
  onToggleWeightMode?: () => void;
  safeExerciseIdx: number;
  safeSetIdx: number;
  totalSetsForCurrent: number;
  isInfinitySets?: boolean;
  adviceSentenceParts: CoachAdvicePart[];
  friendPrChasePill?: WorkoutPrChasePill | null;
  prBeatBanner?: string | null;
  loggedSlots: Record<string, { setLogId: string }>;
  currentRecordedSetId: string | null;
  weightKg: number;
  reps: number;
  isWeightUpgraded?: boolean;
  isRepsUpgraded?: boolean;
  isEstimated: boolean;
  onWeightChange: (next: number) => void;
  onRepsChange: (next: number) => void;
  onEstimatedChange: (next: boolean) => void;
  onOpenInfo: (exercise: Exercise) => void;
  onOpenExerciseList: () => void;
  onDeleteCurrentSet: (setLogId: string) => void;
  restIsRunning: boolean;
  restDurationSeconds: number;
  restRemainingSeconds: number;
  onAdjustRestSeconds: (deltaSeconds: number) => void;
}

export function ActiveSetCard({
  slotKey,
  slotPrefix,
  direction,
  currentExercise,
  weightStepKg,
  weightMode = 'mass',
  onToggleWeightMode,
  safeExerciseIdx,
  safeSetIdx,
  totalSetsForCurrent,
  isInfinitySets = false,
  adviceSentenceParts,
  friendPrChasePill = null,
  prBeatBanner = null,
  loggedSlots,
  currentRecordedSetId,
  weightKg,
  reps,
  isWeightUpgraded = false,
  isRepsUpgraded = false,
  isEstimated,
  onWeightChange,
  onRepsChange,
  onEstimatedChange,
  onOpenInfo,
  onOpenExerciseList,
  onDeleteCurrentSet,
  restIsRunning,
  restDurationSeconds,
  restRemainingSeconds,
  onAdjustRestSeconds,
}: ActiveSetCardProps) {
  const { preferences } = usePreferences();
  const goalAccent = getExerciseGoalAccent(safeExerciseIdx);
  const [confirmDeleteSlot, setConfirmDeleteSlot] = useState<string | null>(null);

  const isConfirmingDelete = Boolean(
    currentRecordedSetId && confirmDeleteSlot === `${slotKey}:${currentRecordedSetId}`
  );

  const setTotalDisplay = isInfinitySets ? '∞' : String(totalSetsForCurrent);
  const visibleDotCount = isInfinitySets
    ? Math.min(6, Math.max(safeSetIdx + 1, 1))
    : totalSetsForCurrent;
  const dotStartIdx = isInfinitySets
    ? Math.max(0, safeSetIdx + 1 - visibleDotCount)
    : 0;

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
                    Set {safeSetIdx + 1}/{setTotalDisplay}
                  </span>
                  <div className="flex items-center gap-1" aria-hidden="true">
                    {Array.from({ length: visibleDotCount }).map((_, offset) => {
                      const idx = dotStartIdx + offset;
                      const done = Boolean(loggedSlots[`${slotPrefix}:${idx}`]);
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

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => currentExercise && onOpenInfo(currentExercise)}
                  aria-label={`Form guide for ${currentExercise?.name ?? 'exercise'}`}
                  className="w-10 h-10 min-w-10 min-h-10 rounded-full flex items-center justify-center text-muted hover:text-ink transition-colors shrink-0"
                >
                  <Info className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  data-testid="open-exercise-list-btn"
                  onClick={onOpenExerciseList}
                  aria-label="Exercise list"
                  className="h-9 min-h-[36px] px-3.5 rounded-full bg-surface border border-line hover:border-accent/50 flex items-center justify-center text-muted hover:text-ink transition-colors shrink-0"
                >
                  <ListChecks className="w-4 h-4" />
                </button>
              </div>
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

            {prBeatBanner ? (
              <div
                role="status"
                data-testid="workout-pr-beat-pill"
                className="w-full rounded-xl bg-positive/14 border border-positive/40 px-3 py-1.5 flex items-center gap-2 text-positive"
              >
                <Trophy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <p className="text-[12px] font-semibold truncate">{prBeatBanner}</p>
              </div>
            ) : friendPrChasePill ? (
              <div
                data-testid="workout-friend-pr-pill"
                className="w-full rounded-xl bg-accent-tint/85 border border-accent/35 px-3 py-1.5 flex items-center gap-2 text-accent"
              >
                {friendPrChasePill.isRevenge ? (
                  <Trophy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <Flame className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
                <p className="text-[12px] font-semibold text-ink truncate tabular-nums flex-1 min-w-0">
                  {friendPrChasePill.message}
                </p>
                {friendPrChasePill.rivalryScore && (
                  <span
                    data-testid="workout-rivalry-score"
                    className="shrink-0 rounded-full bg-surface/80 border border-accent/30 px-2 py-0.5 text-[10px] font-bold text-accent tabular-nums"
                  >
                    You {friendPrChasePill.rivalryScore.myWins}-{friendPrChasePill.rivalryScore.friendWins}
                  </span>
                )}
              </div>
            ) : null}
          </div>

          {/* Pickers Stack (switches to big rest countdown while resting between sets) */}
          <div className="flex-1 min-h-0 flex flex-col justify-center gap-2">
            {restIsRunning ? (
              <div
                data-testid="rest-countdown-panel"
                className="rounded-2xl bg-surface border border-line-strong px-4 py-6 flex flex-col items-center justify-center gap-4"
              >
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Rest Period
                </span>

                <div className="flex items-center justify-center gap-4 w-full">
                  <button
                    type="button"
                    data-testid="rest-minus-running-btn"
                    onClick={() => onAdjustRestSeconds(-15)}
                    aria-label="Decrease rest by 15 seconds"
                    className="w-12 h-12 min-w-12 min-h-12 rounded-xl bg-elevated border border-line text-ink flex items-center justify-center hover:border-line-strong active:scale-95 transition-transform"
                  >
                    <Minus className="w-4 h-4" />
                  </button>

                  <div
                    data-testid="rest-countdown-clock"
                    className="min-w-[140px] text-center text-[52px] sm:text-[58px] font-display font-bold leading-none tracking-tight text-ink tabular-nums"
                  >
                    {formatRestClock(restRemainingSeconds)}
                  </div>

                  <button
                    type="button"
                    data-testid="rest-plus-running-btn"
                    onClick={() => onAdjustRestSeconds(15)}
                    aria-label="Increase rest by 15 seconds"
                    className="w-12 h-12 min-w-12 min-h-12 rounded-xl bg-elevated border border-line text-ink flex items-center justify-center hover:border-line-strong active:scale-95 transition-transform"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                {/* Progress bar */}
                <div className="w-full max-w-[240px] h-1.5 rounded-full bg-elevated overflow-hidden">
                  <div
                    className="h-full rounded-full bg-accent transition-all duration-300"
                    style={{
                      width: `${Math.max(
                        0,
                        Math.min(
                          100,
                          Math.round(
                            (restRemainingSeconds / Math.max(1, restDurationSeconds)) * 100
                          )
                        )
                      )}%`,
                    }}
                  />
                </div>

                {/* Next set preview */}
                <div className="text-[12px] text-muted tabular-nums flex items-center gap-1.5">
                  <span>
                    Next Set {safeSetIdx + 1}/{setTotalDisplay}:
                  </span>
                  <span className="font-semibold text-ink">
                    {weightMode === 'plate' ? (
                      formatPlateLevel(weightKg, 'long')
                    ) : (
                      <UnitDisplay
                        type="mass"
                        value={weightKg}
                        primaryClassName="font-semibold text-ink"
                        secondaryClassName="hidden"
                      />
                    )}
                    {' x '}
                    {reps} reps
                  </span>
                </div>
              </div>
            ) : (
              <>
                <TactileNumberPicker
                  mode={weightMode === 'plate' ? 'plate' : 'weight'}
                  value={weightKg}
                  stepKg={Number(weightStepKg || 2.5)}
                  isUpgraded={isWeightUpgraded}
                  onChange={onWeightChange}
                  headerRight={
                    <div className="flex items-center gap-2">
                      {weightMode !== 'plate' &&
                        preferences.show_kg &&
                        preferences.show_lbs && (
                          <UnitDisplay
                            type="mass"
                            value={weightKg}
                            primaryClassName="hidden"
                            secondaryClassName="text-[12px] font-medium text-muted tabular-nums"
                          />
                        )}
                      {onToggleWeightMode && (
                        <button
                          type="button"
                          data-testid="exercise-weight-mode-toggle"
                          onClick={onToggleWeightMode}
                          aria-label={
                            weightMode === 'plate'
                              ? `Switch ${currentExercise?.name ?? 'exercise'} to ${preferences.primary_mass_unit}`
                              : `Switch ${currentExercise?.name ?? 'exercise'} to Plate numbers`
                          }
                          className="h-6 px-2 rounded-full bg-control border border-line hover:border-accent/45 text-[10.5px] font-semibold text-muted hover:text-ink transition-colors touch-manipulation"
                        >
                          {weightMode === 'plate'
                            ? `Use ${preferences.primary_mass_unit}`
                            : 'Use Plate #'}
                        </button>
                      )}
                    </div>
                  }
                />

                <TactileNumberPicker
                  mode="reps"
                  value={reps}
                  isUpgraded={isRepsUpgraded}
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

                {/* Small, low-profile rest timer adjuster tucked under Reps */}
                <div
                  data-testid="rest-duration-strip"
                  className="flex items-center justify-center gap-1.5 pt-0.5 opacity-75 hover:opacity-100 transition-opacity"
                >
                  <button
                    type="button"
                    data-testid="rest-minus-idle-btn"
                    onClick={() => onAdjustRestSeconds(-15)}
                    aria-label="Decrease rest duration by 15 seconds"
                    className="w-7 h-7 rounded-lg text-muted hover:text-ink hover:bg-surface flex items-center justify-center active:scale-95 transition-all"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="text-[11px] font-medium text-muted tabular-nums px-1">
                    Rest {formatRestClock(restDurationSeconds)}
                  </span>
                  <button
                    type="button"
                    data-testid="rest-plus-idle-btn"
                    onClick={() => onAdjustRestSeconds(15)}
                    aria-label="Increase rest duration by 15 seconds"
                    className="w-7 h-7 rounded-lg text-muted hover:text-ink hover:bg-surface flex items-center justify-center active:scale-95 transition-all"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>

                {currentRecordedSetId && (
                  <div className="flex items-center justify-between gap-2 px-1">
                    <span className="text-[12px] font-medium text-positive">
                      {isConfirmingDelete ? 'Confirm delete?' : 'Set logged'}
                    </span>
                    {isConfirmingDelete ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSlot(null)}
                          className="min-h-10 px-3 rounded-xl border border-line bg-surface text-muted text-[12px] font-medium hover:text-ink"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          data-testid="confirm-delete-current-set-btn"
                          onClick={() => {
                            setConfirmDeleteSlot(null);
                            onDeleteCurrentSet(currentRecordedSetId);
                          }}
                          className="min-h-10 px-3 rounded-xl bg-danger text-on-danger text-[12px] font-semibold"
                        >
                          Confirm Delete
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        data-testid="delete-current-set-btn"
                        onClick={() =>
                          setConfirmDeleteSlot(`${slotKey}:${currentRecordedSetId}`)
                        }
                        aria-label="Delete logged set"
                        className="min-h-12 px-3 -my-2 rounded-xl text-danger text-[12px] font-medium inline-flex items-center gap-1.5 hover:bg-danger/10 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
