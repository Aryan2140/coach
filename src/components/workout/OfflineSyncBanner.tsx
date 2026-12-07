'use client';

import React from 'react';
import { CloudOff, RefreshCw } from 'lucide-react';

export function OfflineSyncBanner({
  deleteToast,
  pendingWorkoutSyncCount,
  isOffline,
  isSyncingWorkouts,
  onRetrySync,
}: {
  deleteToast: string | null;
  pendingWorkoutSyncCount: number;
  isOffline: boolean;
  isSyncingWorkouts: boolean;
  onRetrySync: () => void;
}) {
  if (!deleteToast && pendingWorkoutSyncCount === 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="shrink-0 flex items-center justify-between gap-2 px-1"
    >
      {deleteToast ? (
        <span className="text-[12px] font-medium text-positive">{deleteToast}</span>
      ) : (
        <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-muted tabular-nums">
          {isOffline ? (
            <CloudOff className="w-3.5 h-3.5 text-danger" />
          ) : (
            <RefreshCw
              className={`w-3.5 h-3.5 text-accent ${
                isSyncingWorkouts ? 'animate-spin' : ''
              }`}
            />
          )}
          <span>
            {isOffline
              ? `${pendingWorkoutSyncCount} saved locally`
              : `Syncing ${pendingWorkoutSyncCount}…`}
          </span>
        </span>
      )}

      {pendingWorkoutSyncCount > 0 && !isOffline && (
        <button
          type="button"
          onClick={onRetrySync}
          className="min-h-12 px-2 -my-2 text-[12px] font-medium text-accent hover:underline"
        >
          Retry
        </button>
      )}
    </div>
  );
}
