'use client';

import React, { useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import { AnimatePresence, motion } from 'framer-motion';
import { Info, Loader2, WifiOff, X } from 'lucide-react';
import { lookupExercise3D } from '@/lib/exercise3dMap';
import type { Exercise } from '@/types/database';

const Exercise3DViewer = dynamic(
  () =>
    import('@/components/workout/Exercise3DViewer').then(
      (mod) => mod.Exercise3DViewer
    ),
  {
    ssr: false,
    loading: () => (
      <div className="h-[240px] sm:h-[260px] w-full rounded-xl bg-canvas border border-line flex flex-col items-center justify-center gap-2">
        <Loader2 className="w-5 h-5 text-accent animate-spin" aria-hidden="true" />
        <span className="text-[12px] text-muted">Loading 3D form…</span>
      </div>
    ),
  }
);

function subscribeOnline(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

function getOnlineSnapshot(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

function getServerOnlineSnapshot(): boolean {
  return true;
}

export function ExerciseInfoModal({
  exercise,
  onClose,
}: {
  exercise: Exercise | null;
  onClose: () => void;
}) {
  const isOnline = useSyncExternalStore(
    subscribeOnline,
    getOnlineSnapshot,
    getServerOnlineSnapshot
  );

  const mapped3D = exercise ? lookupExercise3D(exercise.name) : null;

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
            className="w-full max-w-md rounded-2xl bg-surface border border-line-strong p-4 space-y-3.5"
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
                </div>
                <h2 className="text-[17px] font-semibold text-ink leading-snug">
                  {exercise.name}
                </h2>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close form guide"
                className="w-11 h-11 -mt-1.5 -mr-1.5 rounded-xl flex items-center justify-center text-muted hover:text-ink shrink-0 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {mapped3D && isOnline ? (
              <Exercise3DViewer
                key={exercise.id}
                clipId={mapped3D.id}
                shares={mapped3D.shares}
              />
            ) : !isOnline ? (
              <div className="flex items-center gap-2 rounded-xl bg-elevated border border-line px-3 py-2 text-[12px] text-muted">
                <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Offline - Reconnect to view Form</span>
              </div>
            ) : null}

            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-positive">
                <Info className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Form Cue</span>
              </div>
              <p className="text-[13px] text-ink leading-relaxed">
                {exercise.form_cue}
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
