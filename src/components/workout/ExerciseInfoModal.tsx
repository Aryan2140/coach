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
            initial={{ y: 28, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 28, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-surface border border-line-strong p-4 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap mb-1">
                  <span className="px-2 py-0.5 rounded bg-canvas border border-line text-[10px] font-mono uppercase text-accent">
                    {exercise.primary_muscle}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-canvas border border-line text-[10px] font-mono uppercase text-muted">
                    {exercise.equipment}
                  </span>
                  {exercise.posture_pattern && (
                    <span className="px-2 py-0.5 rounded bg-canvas border border-line text-[10px] font-mono uppercase text-positive">
                      {exercise.posture_pattern.replace(/_/g, ' ')}
                    </span>
                  )}
                </div>
                <h2 className="text-[16px] font-semibold text-ink leading-snug">
                  {exercise.name}
                </h2>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close form guide"
                className="p-1 text-muted hover:text-ink"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-4">
              <ExercisePostureSvg
                key={exercise.id}
                frames={exercise.posture_frames}
                size={112}
              />
              <div className="flex-1 space-y-2">
                <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-positive">
                  <Info className="w-3.5 h-3.5" />
                  <span>Form Cue</span>
                </div>
                <p className="text-[13px] text-ink leading-relaxed">{exercise.form_cue}</p>
                <p className="text-[10px] font-mono text-muted">
                  Tap diagram to toggle Start / End posture
                </p>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
