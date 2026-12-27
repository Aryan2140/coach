'use client';

import React, { useState, useSyncExternalStore } from 'react';
import { useSearchParams } from 'next/navigation';
import { CoachLogo } from '@/components/brand/CoachLogo';
import { AuthForm } from '@/components/auth/AuthForm';
import { CoachAimDemo } from '@/components/auth/CoachAimDemo';
import { getThemeDefinition } from '@/lib/themes';
import type { ThemeId } from '@/types/database';

interface AuthEntryProps {
  defaultMode?: 'login' | 'register';
}

const FEATURED_THEMES: Array<{ id: ThemeId; label: string }> = [
  { id: 'stone', label: 'Stone & Slate' },
  { id: 'carbon', label: 'Carbon' },
  { id: 'editorial', label: 'Atelier' },
  { id: 'matcha', label: 'Matcha Cozy' },
];

const PRINCIPLES = [
  {
    title: 'Coach Aim',
    body: 'Simple double progression tells you the exact weight and reps to beat next set.',
  },
  {
    title: 'Zero distractions',
    body: 'No social feeds, pop-ups, or crowded menus. Open the app, log the set, rest.',
  },
  {
    title: 'Built for real gyms',
    body: 'Offline-first logging, a fast rest timer, and clean macro tracking when you want it.',
  },
] as const;

function subscribeToTheme(callback: () => void): () => void {
  if (typeof document === 'undefined') return () => {};
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  return () => observer.disconnect();
}

function getCurrentThemeSnapshot(): string {
  if (typeof document === 'undefined') return 'stone';
  return document.documentElement.dataset.theme || 'stone';
}

function getServerThemeSnapshot(): string {
  return 'stone';
}

function applyPreviewTheme(themeId: ThemeId): void {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  html.dataset.theme = themeId;

  const def = getThemeDefinition(themeId);
  if (def.mode === 'dark') {
    html.dataset.colorMode = 'dark';
  } else if (def.mode === 'light') {
    html.dataset.colorMode = 'light';
  } else {
    try {
      const savedMode = localStorage.getItem('coach_color_mode');
      if (savedMode === 'light' || savedMode === 'dark') {
        html.dataset.colorMode = savedMode;
      } else {
        const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
        html.dataset.colorMode = prefersDark ? 'dark' : 'light';
      }
    } catch {
      // Ignore storage access errors
    }
  }

  try {
    localStorage.setItem('coach_theme', themeId);
  } catch {
    // Ignore storage access errors
  }
}

export function AuthEntry({ defaultMode = 'register' }: AuthEntryProps) {
  const searchParams = useSearchParams();
  const [activeMode, setActiveMode] = useState<'login' | 'register'>(() => {
    if (
      searchParams.get('forgot') === '1' ||
      searchParams.get('error') === 'invalid_or_expired_link' ||
      searchParams.get('mode') === 'login'
    ) {
      return 'login';
    }
    return defaultMode;
  });

  const activeTheme = useSyncExternalStore(
    subscribeToTheme,
    getCurrentThemeSnapshot,
    getServerThemeSnapshot
  );

  const isRegister = activeMode === 'register';

  const handleToggleMode = () => {
    setActiveMode((prev) => (prev === 'register' ? 'login' : 'register'));
  };

  const themeSwitcher = (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Preview app theme">
      {FEATURED_THEMES.map(({ id, label }) => {
        const def = getThemeDefinition(id);
        const isSelected = activeTheme === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={isSelected}
            onClick={() => applyPreviewTheme(id)}
            className={`h-9 pl-2 pr-3 rounded-full border text-[12px] font-medium inline-flex items-center gap-2 transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              isSelected
                ? 'bg-surface border-accent text-ink'
                : 'bg-transparent border-line text-muted hover:text-ink hover:border-line-strong'
            }`}
          >
            <span
              aria-hidden="true"
              className="w-4 h-4 rounded-full border border-black/15 flex items-center justify-center shrink-0"
              style={{ backgroundColor: def.preview.canvas }}
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: def.preview.accent }}
              />
            </span>
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );

  const showcaseContent = (
    <div className="space-y-8">
      <div className="space-y-3">
        <p className="text-[13px] font-semibold text-accent">Lift, Log, Leave</p>
        <CoachAimDemo />
      </div>

      <dl className="divide-y divide-line border-t border-b border-line">
        {PRINCIPLES.map((item) => (
          <div key={item.title} className="py-4 space-y-1">
            <dt className="text-[14px] font-semibold text-ink">{item.title}</dt>
            <dd className="text-[13px] leading-relaxed text-muted">{item.body}</dd>
          </div>
        ))}
      </dl>

      <div className="space-y-2.5">
        <p className="text-[12px] font-medium text-muted">Choose your look</p>
        {themeSwitcher}
      </div>
    </div>
  );

  return (
    <div className="min-h-[100dvh] bg-canvas text-ink flex flex-col">
      {/* Persistent slim header: immediate Log in access with zero scrolling */}
      <header className="sticky top-0 z-20 bg-canvas/95 backdrop-blur-sm border-b border-line pt-[env(safe-area-inset-top)]">
        <div className="max-w-[1080px] mx-auto px-5 sm:px-8 h-14 lg:h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <CoachLogo size={30} />
            <span
              translate="no"
              className="font-display text-[16px] font-semibold tracking-[-0.02em] text-ink"
            >
              COACH
            </span>
          </div>

          <button
            type="button"
            onClick={handleToggleMode}
            className="h-9 px-4 rounded-xl bg-accent-tint border border-accent/40 text-accent text-[13px] font-semibold whitespace-nowrap shrink-0 hover:brightness-95 active:scale-[0.98] transition-[filter,transform] touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
          >
            {isRegister ? 'Log in' : 'Create account'}
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1080px] mx-auto px-5 sm:px-8 py-6 sm:py-10 lg:py-14 pb-[max(env(safe-area-inset-bottom),2rem)]">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1.08fr)_minmax(380px,420px)] lg:gap-16 xl:gap-20 items-start">
          {/* Brand headline + desktop showcase */}
          <div className="space-y-8 min-w-0">
            <div className="space-y-2.5 max-w-[540px]">
              <h1 className="font-display text-[28px] sm:text-[34px] lg:text-[40px] font-semibold leading-[1.1] tracking-[-0.03em] text-ink text-balance">
                Built to guide your session, not slow it down.
              </h1>
              <p className="text-[15px] lg:text-[16px] leading-relaxed text-muted text-pretty">
                The no-nonsense gym partner. Simple progressive overload so you stay focused on the lift.
              </p>
            </div>

            <div className="hidden lg:block">{showcaseContent}</div>
          </div>

          {/* Sign-up / Log-in form: immediately above the fold on mobile, right column on desktop */}
          <div className="w-full lg:sticky lg:top-24 lg:rounded-2xl lg:bg-surface lg:border lg:border-line lg:p-7">
            <AuthForm
              mode={activeMode}
              onModeChange={setActiveMode}
              headingAs="h2"
              compactFooter
            />
          </div>

          {/* Mobile below-the-fold showcase */}
          <div className="pt-8 border-t border-line lg:hidden">{showcaseContent}</div>
        </div>
      </main>
    </div>
  );
}
