'use client';

import React, { useState, useSyncExternalStore } from 'react';
import { Bell, Dumbbell, Flame, Users, X } from 'lucide-react';
import { useAppData } from '@/components/providers/AppDataProvider';
import {
  COACH_TOUR_EVENT,
  hasCompletedWelcomeTour,
  markWelcomeTourCompleted,
  WELCOME_TOUR_SLIDES,
} from '@/lib/onboardingTour';

const SLIDE_ICONS = [Dumbbell, Flame, Users, Bell];

function subscribeTour(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(COACH_TOUR_EVENT, callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener(COACH_TOUR_EVENT, callback);
    window.removeEventListener('storage', callback);
  };
}

export function WelcomeTourModal() {
  const { userId } = useAppData();
  const [step, setStep] = useState(0);

  const shouldShow = useSyncExternalStore(
    subscribeTour,
    () => Boolean(userId) && !hasCompletedWelcomeTour(userId),
    () => false
  );

  if (!shouldShow) return null;

  const safeStep = Math.min(step, WELCOME_TOUR_SLIDES.length - 1);
  const slide = WELCOME_TOUR_SLIDES[safeStep];
  const Icon = SLIDE_ICONS[safeStep] ?? Dumbbell;
  const isLast = safeStep === WELCOME_TOUR_SLIDES.length - 1;

  const handleClose = () => {
    setStep(0);
    markWelcomeTourCompleted(userId);
  };

  const handleNext = () => {
    if (isLast) {
      handleClose();
    } else {
      setStep((s) => Math.min(WELCOME_TOUR_SLIDES.length - 1, s + 1));
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-tour-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4"
    >
      <div className="w-full max-w-sm rounded-2xl bg-surface border border-line-strong p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-tint border border-accent/30 px-2.5 py-0.5 text-[11px] font-semibold text-accent">
            Quick Tour {safeStep + 1}/{WELCOME_TOUR_SLIDES.length}
          </span>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close tour"
            className="w-8 h-8 rounded-lg bg-control border border-line flex items-center justify-center text-muted hover:text-ink transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-2.5">
          <div className="w-10 h-10 rounded-xl bg-accent-tint border border-accent/30 flex items-center justify-center text-accent">
            <Icon className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2
            id="welcome-tour-title"
            className="text-[17px] font-semibold text-ink leading-snug"
          >
            {slide.title}
          </h2>
          <p className="text-[13px] text-muted leading-relaxed">
            {slide.body}
          </p>
        </div>

        <div className="flex items-center justify-between pt-1">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {WELCOME_TOUR_SLIDES.map((s, idx) => (
              <span
                key={s.id}
                className={`h-1.5 rounded-full transition-all ${
                  idx === safeStep ? 'w-5 bg-accent' : 'w-1.5 bg-line-strong'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {!isLast && (
              <button
                type="button"
                onClick={handleClose}
                className="h-9 px-3 rounded-xl bg-control border border-line text-[12px] font-medium text-muted hover:text-ink transition-colors"
              >
                Skip
              </button>
            )}
            <button
              type="button"
              onClick={handleNext}
              className="h-9 px-4 rounded-xl bg-accent text-on-accent text-[12px] font-semibold hover:brightness-105 transition-all"
            >
              {isLast ? 'Got it' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
