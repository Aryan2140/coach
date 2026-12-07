'use client';

import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Info, X } from 'lucide-react';
import { ExercisePostureSvg } from '@/components/workout/ExercisePostureSvg';
import type { Exercise } from '@/types/database';

export function ExerciseInfoModal({
  exercise,
  onClose,
}: {
  exercise: Exercise | null;
  onClose: () => void;
}) {
  return (
    <AnimatePresence>
      {exercise && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[60] bg-[var(--bg-overlay)] backdrop-blur-sm flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-surface border border-line-strong p-4 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap mb-1.5">
                  <span className="px-2.5 py-0.5 rounded-md bg-elevated border border-line text-[11px] font-medium text-accent">
                    {exercise.primary_muscle}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-md bg-elevated border border-line text-[11px] font-medium text-muted">
                    {exercise.equipment}
                  </span>
                  {exercise.posture_pattern && (
                    <span className="px-2.5 py-0.5 rounded-md bg-elevated border border-line text-[11px] font-medium text-positive capitalize">
                      {exercise.posture_pattern.replace(/_/g, ' ')}
                    </span>
                  )}
                </div>
                <h2 className="text-[17px] font-semibold text-ink leading-snug">
                  {exercise.name}
                </h2>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close form guide"
                className="w-12 h-12 -mt-2 -mr-2 rounded-xl flex items-center justify-center text-muted hover:text-ink shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center gap-4">
              <ExercisePostureSvg
                key={exercise.id}
                frames={exercise.posture_frames}
                size={112}
              />
              <div className="flex-1 space-y-2">
                <div className="flex items-center gap-1.5 text-[12px] font-semibold text-positive">
                  <Info className="w-3.5 h-3.5" />
                  <span>Form Cue</span>
                </div>
                <p className="text-[13px] text-ink leading-relaxed">{exercise.form_cue}</p>
                <p className="text-[11px] text-muted">
                  Tap diagram to toggle start and end posture
                </p>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
