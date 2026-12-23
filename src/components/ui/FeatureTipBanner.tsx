'use client';

import React, { useSyncExternalStore } from 'react';
import { CoachAiIcon } from '@/components/ui/CoachAiIcon';
import { useAppData } from '@/components/providers/AppDataProvider';
import {
  COACH_TOUR_EVENT,
  FEATURE_TIPS,
  hasCompletedWelcomeTour,
  hasSeenFeatureTip,
  markFeatureTipSeen,
  type FeatureTipId,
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

export function FeatureTipBanner({
  tipId,
  className = '',
}: {
  tipId: FeatureTipId;
  className?: string;
}) {
  const { userId } = useAppData();

  const visible = useSyncExternalStore(
    subscribeTour,
    () =>
      Boolean(userId) &&
      hasCompletedWelcomeTour(userId) &&
      !hasSeenFeatureTip(userId, tipId),
    () => false
  );

  if (!visible) return null;

  const tip = FEATURE_TIPS[tipId];

  return (
    <div
      role="status"
      data-testid={`feature-tip-${tipId}`}
      className={`rounded-2xl bg-accent-tint/90 border border-accent/35 p-3.5 flex items-start justify-between gap-3 ${className}`}
    >
      <div className="space-y-1 min-w-0">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-accent">
          <CoachAiIcon className="w-3.5 h-3.5 shrink-0" />
          <span>{tip.title}</span>
        </div>
        <p className="text-[12px] text-ink leading-snug">{tip.body}</p>
      </div>
      <button
        type="button"
        onClick={() => markFeatureTipSeen(userId, tipId)}
        className="h-8 px-3 rounded-xl bg-surface border border-accent/40 text-[11.5px] font-semibold text-ink hover:border-accent shrink-0 transition-colors"
      >
        Got it
      </button>
    </div>
  );
}
