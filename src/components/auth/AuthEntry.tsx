'use client';

import React, { useState, useSyncExternalStore } from 'react';
import { useSearchParams } from 'next/navigation';
import { Dumbbell, EyeOff, TrendingUp } from 'lucide-react';
import { CoachLogo } from '@/components/brand/CoachLogo';
import { AuthForm } from '@/components/auth/AuthForm';
import { CoachAimDemo } from '@/components/auth/CoachAimDemo';
import { SwipeMealDemo } from '@/components/auth/SwipeMealDemo';
import { getThemeDefinition } from '@/lib/themes';
import type { ThemeId } from '@/types/database';

interface AuthEntryProps {
  defaultMode?: 'login' | 'register';
}

const FEATURED_THEMES: Array<{ id: ThemeId; shortLabel: string; fullLabel: string }> = [
  { id: 'stone', shortLabel: 'Stone', fullLabel: 'Stone & Slate' },
  { id: 'carbon', shortLabel: 'Carbon', fullLabel: 'Carbon' },
  { id: 'editorial', shortLabel: 'Atelier', fullLabel: 'Atelier' },
  { id: 'matcha', shortLabel: 'Matcha', fullLabel: 'Matcha Cozy' },
];

const PRINCIPLES = [
  {
    title: 'Coach Aim',
    body: 'Double progression tells you the exact weight and reps to beat next set.',
    icon: TrendingUp,
    iconBg: 'bg-accent-tint border-accent/25 text-accent',
  },
  {
    title: 'Zero distractions',
    body: 'No feeds, pop-ups, or crowded menus. Log the set and rest.',
    icon: EyeOff,
    iconBg: 'bg-tone-slate/15 border-tone-slate/25 text-tone-slate',
  },
  {
    title: 'Built for real gyms',
    body: 'Offline-first sets, fast rest timer, and simple macros when you want them.',
    icon: Dumbbell,
    iconBg: 'bg-tone-ochre/15 border-tone-ochre/25 text-tone-ochre',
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

  const principlesSection = (
    <div className="space-y-2.5">
      {PRINCIPLES.map((item) => {
        const Icon = item.icon;
        return (
          <div
            key={item.title}
            className="flex items-start gap-3.5 rounded-2xl bg-surface border border-line px-4 py-3.5"
          >
            <div
              className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${item.iconBg}`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 className="text-[14px] font-semibold text-ink leading-snug">
                {item.title}
              </h3>
              <p className="mt-0.5 text-[13px] leading-snug text-muted">
                {item.body}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-[100dvh] bg-canvas text-ink flex flex-col">
      {/* Persistent slim header: immediate Log in access with zero scrolling */}
      <header className="sticky top-0 z-20 bg-canvas/95 backdrop-blur-sm border-b border-line pt-[env(safe-area-inset-top)]">
        <div className="max-w-[1080px] mx-auto px-4 sm:px-8 h-14 lg:h-16 flex items-center justify-between gap-4">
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
            {isRegister ? 'Log in' : 'Sign up'}
          </button>
        </div>
      </header>

      {!isRegister ? (
        <main className="flex-1 flex items-center justify-center px-5 py-10 pb-[max(env(safe-area-inset-bottom),2.5rem)]">
          <div className="w-full max-w-[400px] lg:rounded-2xl lg:bg-surface lg:border lg:border-line lg:p-7">
            <AuthForm
              mode={activeMode}
              onModeChange={setActiveMode}
              headingAs="h1"
              compactFooter
            />
          </div>
        </main>
      ) : (
        <main className="flex-1 w-full max-w-[1080px] mx-auto px-4 sm:px-8 pt-4 pb-[max(env(safe-area-inset-bottom),2rem)] sm:py-8 lg:py-10">
          {/* 1. Theme choice at the very top, neat 4-column horizontal bar on vertical iPhone */}
          <div
            className="grid grid-cols-4 gap-1.5 sm:inline-flex sm:items-center sm:gap-2 mb-6 lg:mb-8"
            role="group"
            aria-label="Preview app theme"
          >
            {FEATURED_THEMES.map(({ id, shortLabel, fullLabel }) => {
              const def = getThemeDefinition(id);
              const isSelected = activeTheme === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-label={fullLabel}
                  aria-pressed={isSelected}
                  onClick={() => applyPreviewTheme(id)}
                  className={`h-9 px-2 sm:pl-2 sm:pr-3 rounded-full border text-[11px] sm:text-[12px] font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap min-w-0 transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    isSelected
                      ? 'bg-surface border-accent text-ink'
                      : 'bg-surface/50 border-line text-muted hover:text-ink hover:border-line-strong'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="w-3.5 h-3.5 rounded-full border border-black/15 flex items-center justify-center shrink-0"
                    style={{ backgroundColor: def.preview.canvas }}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: def.preview.accent }}
                    />
                  </span>
                  <span className="truncate sm:hidden">{shortLabel}</span>
                  <span className="hidden sm:inline">{fullLabel}</span>
                </button>
              );
            })}
          </div>

          <div className="grid gap-7 lg:grid-cols-[minmax(0,1.08fr)_minmax(380px,420px)] lg:gap-16 xl:gap-20 items-start">
            {/* 2-5. Heading, subheading, Lift Log Leave interactive, Swipe Meal + Macros interactive */}
            <div className="space-y-6 min-w-0">
              <div className="space-y-2 max-w-[540px]">
                <h1 className="font-display text-[28px] sm:text-[34px] lg:text-[40px] font-semibold leading-[1.1] tracking-[-0.03em] text-ink text-balance">
                  Built to guide your session, not slow it down.
                </h1>
                <p className="text-[15px] lg:text-[16px] leading-relaxed text-muted text-pretty">
                  The no-nonsense gym partner. Simple progressive overload so you stay focused on the lift.
                </p>
              </div>

              <div className="space-y-3">
                <h2 className="font-display text-[22px] sm:text-[26px] font-bold tracking-[-0.025em] leading-tight text-ink border-l-4 border-accent pl-3">
                  Lift, Log, Leave
                </h2>
                <CoachAimDemo />
              </div>

              <SwipeMealDemo />

              <div className="hidden lg:block pt-1">{principlesSection}</div>
            </div>

            {/* 6. Create your account form */}
            <div className="w-full lg:sticky lg:top-24 lg:rounded-2xl lg:bg-surface lg:border lg:border-line lg:p-7">
              <AuthForm
                mode={activeMode}
                onModeChange={setActiveMode}
                headingAs="h2"
                compactFooter
              />
            </div>

            {/* 7. Mobile Aim / Distractions / Gym info */}
            <div className="lg:hidden">{principlesSection}</div>
          </div>
        </main>
      )}
    </div>
  );
}
