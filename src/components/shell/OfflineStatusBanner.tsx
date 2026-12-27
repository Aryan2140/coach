'use client';

import React from 'react';
import { AlertTriangle, CloudOff, RefreshCw } from 'lucide-react';
import { useAppData } from '@/components/providers/AppDataProvider';

/**
 * Compact, single-line status strip shown beneath the app header only when
 * offline, syncing queued workout changes, or when changes failed to sync.
 */
export function OfflineStatusBanner() {
  const {
    isOffline,
    pendingWorkoutSyncCount,
    deadLetterCount,
    isSyncingWorkouts,
    triggerWorkoutSync,
    retryDeadLetterOps,
    dismissDeadLetterOps,
  } = useAppData();

  const hasConflict = deadLetterCount > 0;
  const hasPending = pendingWorkoutSyncCount > 0;

  if (!hasConflict && !hasPending && !isOffline) {
    return null;
  }

  let message: string;
  if (hasConflict) {
    const label = deadLetterCount === 1 ? 'change' : 'changes';
    message = hasPending
      ? `${deadLetterCount} ${label} couldn't sync · ${pendingWorkoutSyncCount} waiting`
      : `${deadLetterCount} ${label} couldn't sync`;
  } else if (isOffline) {
    message = hasPending
      ? `Offline · ${pendingWorkoutSyncCount} waiting to sync`
      : 'Offline · Changes save on device';
  } else {
    message = isSyncingWorkouts
      ? `Syncing ${pendingWorkoutSyncCount}…`
      : `${pendingWorkoutSyncCount} waiting to sync`;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-testid="offline-status-banner"
      className={`shrink-0 border-b ${
        hasConflict
          ? 'bg-danger/10 border-danger/25 text-danger'
          : 'bg-surface border-line text-muted'
      }`}
    >
      <div className="mx-auto max-w-5xl px-4 py-1.5 flex items-center justify-between gap-2 min-h-[34px]">
        <div className="inline-flex items-center gap-1.5 min-w-0 text-[12px] font-medium tabular-nums">
          {hasConflict ? (
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          ) : isOffline ? (
            <CloudOff className="w-3.5 h-3.5 shrink-0 text-danger" aria-hidden="true" />
          ) : (
            <RefreshCw
              className={`w-3.5 h-3.5 shrink-0 text-accent ${
                isSyncingWorkouts ? 'animate-spin' : ''
              }`}
              aria-hidden="true"
            />
          )}
          <span className="truncate">{message}</span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {hasConflict ? (
            <>
              <button
                type="button"
                onClick={() => void retryDeadLetterOps()}
                className="h-7 px-2.5 rounded-lg bg-surface/80 border border-danger/30 text-[11.5px] font-semibold text-danger hover:bg-surface transition-colors touch-manipulation"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={dismissDeadLetterOps}
                className="h-7 px-2 rounded-lg text-[11.5px] font-medium text-muted hover:text-ink transition-colors touch-manipulation"
              >
                Dismiss
              </button>
            </>
          ) : hasPending && !isOffline && !isSyncingWorkouts ? (
            <button
              type="button"
              onClick={() => void triggerWorkoutSync()}
              className="h-7 px-2.5 rounded-lg bg-control border border-line text-[11.5px] font-semibold text-accent hover:border-accent/45 transition-colors touch-manipulation"
            >
              Retry
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
