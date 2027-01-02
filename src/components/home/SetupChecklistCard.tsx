'use client';

import React, { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { Bell, CheckCircle2, Circle, Dumbbell, Flame, X } from 'lucide-react';
import {
  COACH_TOUR_EVENT,
  dismissSetupChecklist,
  isSetupChecklistDismissed,
} from '@/lib/onboardingTour';

function subscribeTour(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(COACH_TOUR_EVENT, callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener(COACH_TOUR_EVENT, callback);
    window.removeEventListener('storage', callback);
  };
}

export function SetupChecklistCard({
  userId,
  hasSplit,
  hasCustomMacros,
  onCreateSplit,
}: {
  userId: string;
  hasSplit: boolean;
  hasCustomMacros: boolean;
  onCreateSplit: () => void;
}) {
  const dismissed = useSyncExternalStore(
    subscribeTour,
    () => !userId || isSetupChecklistDismissed(userId),
    () => true
  );

  // Hide once both core setup items are complete or user dismissed it
  if (dismissed || (hasSplit && hasCustomMacros)) return null;

  const doneCount = (hasSplit ? 1 : 0) + (hasCustomMacros ? 1 : 0);

  return (
    <section
      data-testid="setup-checklist-card"
      className="mb-3 glass-card rounded-2xl p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-[14px] font-semibold text-ink">
            Quick Setup ({doneCount}/2)
          </h2>
          <p className="text-[11.5px] text-muted">
            Finish these steps to personalize your targets.
          </p>
        </div>
        <button
          type="button"
          onClick={() => dismissSetupChecklist(userId)}
          aria-label="Dismiss quick setup"
          className="w-9 h-9 rounded-full glass-button flex items-center justify-center text-muted hover:text-ink shrink-0 transition-colors"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-2">
        <button
          type="button"
          onClick={onCreateSplit}
          className="w-full rounded-xl glass-recessed px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:brightness-110 transition-all"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            {hasSplit ? (
              <CheckCircle2 className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
            ) : (
              <Circle className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
            )}
            <span className={`text-[13px] font-medium truncate ${hasSplit ? 'text-muted line-through' : 'text-ink'}`}>
              Create or import your first split
            </span>
          </span>
          <Dumbbell className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
        </button>

        <Link
          href="/nutrition"
          className="w-full rounded-xl glass-recessed px-3 py-2.5 flex items-center justify-between gap-2 hover:brightness-110 transition-all"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            {hasCustomMacros ? (
              <CheckCircle2 className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
            ) : (
              <Circle className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
            )}
            <span className={`text-[13px] font-medium truncate ${hasCustomMacros ? 'text-muted line-through' : 'text-ink'}`}>
              Set your calorie and macro targets
            </span>
          </span>
          <Flame className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
        </Link>

        <Link
          href="/settings?section=notifications"
          className="w-full rounded-xl glass-recessed px-3 py-2.5 flex items-center justify-between gap-2 hover:brightness-110 transition-all"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Circle className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
            <span className="text-[13px] font-medium text-ink truncate">
              Enable timer and reminder alerts (optional)
            </span>
          </span>
          <Bell className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
