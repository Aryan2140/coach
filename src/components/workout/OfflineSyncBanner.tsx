'use client';

import React from 'react';

export function OfflineSyncBanner({
  deleteToast,
}: {
  deleteToast: string | null;
  pendingWorkoutSyncCount?: number;
  isOffline?: boolean;
  isSyncingWorkouts?: boolean;
  onRetrySync?: () => void;
}) {
  if (!deleteToast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="shrink-0 flex items-center justify-between gap-2 px-1"
    >
      <span className="text-[12px] font-medium text-positive">{deleteToast}</span>
    </div>
  );
}
