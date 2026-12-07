'use client';

import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import { UnitDisplay } from '@/components/ui/UnitDisplay';

export function WorkoutSessionComplete({
  splitName,
  loggedCount,
  sessionVolumeKg,
  pendingWorkoutSyncCount,
  isOffline,
  onReviewLast,
  onOpenLogged,
  onNewSession,
}: {
  splitName: string;
  loggedCount: number;
  sessionVolumeKg: number;
  pendingWorkoutSyncCount: number;
  isOffline: boolean;
  onReviewLast: () => void;
  onOpenLogged: () => void;
  onNewSession: () => void;
}) {
  return (
    <div className="h-full flex flex-col items-center justify-center text-center px-4 gap-4">
      <div className="w-14 h-14 rounded-full bg-positive/15 border border-positive/40 flex items-center justify-center text-positive">
        <CheckCircle2 className="w-7 h-7" />
      </div>
      <div className="space-y-1">
        <div className="text-[12px] font-semibold text-positive">
          Session Complete
        </div>
        <h2 className="text-[22px] font-bold text-ink">{splitName}</h2>
        <div className="text-[13px] font-medium text-muted flex items-center justify-center gap-2 tabular-nums">
          <span>{loggedCount} sets</span>
          <span>·</span>
          <UnitDisplay type="mass" value={sessionVolumeKg} className="text-[13px]" />
        </div>
        {pendingWorkoutSyncCount > 0 && (
          <div className="text-[12px] font-medium text-accent pt-1 tabular-nums">
            {isOffline
              ? `${pendingWorkoutSyncCount} saved offline. Syncs automatically.`
              : `Syncing ${pendingWorkoutSyncCount} updates…`}
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={onReviewLast}
          className="h-12 px-4 rounded-xl bg-surface border border-line-strong text-ink text-[13px] font-medium"
        >
          Review Last
        </button>
        <button
          type="button"
          onClick={onOpenLogged}
          className="h-12 px-4 rounded-xl bg-surface border border-line-strong text-ink text-[13px] font-medium"
        >
          Edit Logged
        </button>
        <button
          type="button"
          onClick={onNewSession}
          className="h-12 px-4 rounded-xl bg-accent text-on-accent text-[13px] font-semibold"
        >
          New Session
        </button>
      </div>
    </div>
  );
}
