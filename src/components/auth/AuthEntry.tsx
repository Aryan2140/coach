'use client';

import React, { useRef, useState, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { ArrowDown, ChevronDown, Dumbbell, EyeOff, Loader2, TrendingUp, WifiOff } from 'lucide-react';
import { CoachLogo } from '@/components/brand/CoachLogo';
import { AuthForm } from '@/components/auth/AuthForm';
import { CoachAimDemo } from '@/components/auth/CoachAimDemo';
import { DEMO_MEALS, MacrosTabDemo, MealsTabDemo } from '@/components/auth/SwipeMealDemo';
import { lookupExercise3D } from '@/lib/exercise3dMap';
import { getThemeDefinition } from '@/lib/themes';
import type { ThemeId } from '@/types/database';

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

interface AuthEntryProps {
  defaultMode?: 'login' | 'register';
}

type PreviewTabId = 'lift' | 'meals' | 'form';

const PREVIEW_TABS: Array<{ id: PreviewTabId; label: string }> = [
  { id: 'lift', label: 'Lift' },
  { id: 'meals', label: 'Meals & Macros' },
  { id: 'form', label: '3D Form' },
];

const PREVIEW_3D_EXERCISE_NAME = 'Incline Dumbbell Curl 45°';
const PREVIEW_3D_ENTRY = lookupExercise3D(PREVIEW_3D_EXERCISE_NAME);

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

const FAQ_ITEMS = [
  {
    question: 'Does it work with no reception?',
    answer: 'Yes, offline-first set logging that syncs later.',
  },
  {
    question: 'Do I need to download it from the App Store?',
    answer: 'No, it runs and installs straight from your browser.',
  },
  {
    question: 'Can I import or customise my own split?',
    answer: 'Yes, bring your own routine or use a starter split.',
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
  const signupSectionRef = useRef<HTMLElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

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

  const [activeTab, setActiveTab] = useState<PreviewTabId>('lift');
  const [loggedMealCount, setLoggedMealCount] = useState(0);

  const activeTheme = useSyncExternalStore(
    subscribeToTheme,
    getCurrentThemeSnapshot,
    getServerThemeSnapshot
  );

  const isOnline = useSyncExternalStore(
    subscribeOnline,
    getOnlineSnapshot,
    getServerOnlineSnapshot
  );

  const isRegister = activeMode === 'register';

  const handleToggleMode = () => {
    setActiveMode((prev) => (prev === 'register' ? 'login' : 'register'));
  };

  const handleScrollToSignup = () => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    signupSectionRef.current?.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'start',
    });
  };

  const handleTabKeyDown = (e: React.KeyboardEvent, index: number) => {
    let nextIndex = -1;
    if (e.key === 'ArrowRight') {
      nextIndex = (index + 1) % PREVIEW_TABS.length;
    } else if (e.key === 'ArrowLeft') {
      nextIndex = (index - 1 + PREVIEW_TABS.length) % PREVIEW_TABS.length;
    } else if (e.key === 'Home') {
      nextIndex = 0;
    } else if (e.key === 'End') {
      nextIndex = PREVIEW_TABS.length - 1;
    }
    if (nextIndex === -1) return;
    e.preventDefault();
    const nextTab = PREVIEW_TABS[nextIndex];
    setActiveTab(nextTab.id);
    tabRefs.current[nextIndex]?.focus();
  };

  return (
    <div className="min-h-[100dvh] bg-canvas text-ink flex flex-col">
      {/* 1. Header: Logo + COACH left, Log in button right */}
      <header className="sticky top-0 z-20 bg-canvas/95 backdrop-blur-sm border-b border-line pt-[env(safe-area-inset-top)]">
        <div className="max-w-[960px] mx-auto px-4 sm:px-8 h-14 lg:h-16 flex items-center justify-between gap-4">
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
        <main className="flex-1 w-full max-w-[560px] mx-auto px-4 sm:px-6 pt-7 pb-[max(env(safe-area-inset-bottom),3rem)] sm:pt-12 sm:pb-16 space-y-10 sm:space-y-12">
          {/* 2. Hero */}
          <section className="space-y-5">
            <div className="space-y-2.5">
              <h1 className="font-display text-[30px] sm:text-[38px] font-semibold leading-[1.08] tracking-[-0.03em] text-ink text-balance">
                Built to guide your session, not slow it down.
              </h1>
              <p className="text-[15px] sm:text-[16px] leading-relaxed text-muted text-pretty">
                The no-nonsense gym partner. Simple progressive overload so you stay focused on the lift.
              </p>
            </div>

            <button
              type="button"
              onClick={handleScrollToSignup}
              className="group relative w-full sm:w-auto sm:min-w-[220px] sm:px-7 h-[52px] rounded-2xl bg-[linear-gradient(180deg,color-mix(in_srgb,var(--accent-primary)_90%,white_10%)_0%,var(--accent-primary)_100%)] text-on-accent text-[15px] font-semibold tracking-[-0.01em] inline-flex items-center justify-center gap-2 ring-1 ring-inset ring-white/20 shadow-[0_1px_2px_rgba(0,0,0,0.08),0_10px_24px_-10px_color-mix(in_srgb,var(--accent-primary)_70%,transparent)] hover:brightness-[1.06] hover:shadow-[0_2px_4px_rgba(0,0,0,0.12),0_14px_28px_-10px_color-mix(in_srgb,var(--accent-primary)_82%,transparent)] active:scale-[0.985] motion-safe:transition-[filter,transform,box-shadow] touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
            >
              <span>Create Account</span>
              <ArrowDown
                className="w-4 h-4 shrink-0 opacity-90 motion-safe:transition-transform motion-safe:duration-200 group-hover:translate-y-0.5"
                aria-hidden="true"
              />
            </button>
          </section>

          {/* 3. Interactive Preview */}
          <section aria-label="Interactive app preview" className="space-y-4">
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
                Try it:
              </p>
              <div
                role="tablist"
                aria-label="Preview features"
                className="w-full grid grid-cols-3 gap-1 p-1 rounded-2xl bg-surface border border-line"
              >
                {PREVIEW_TABS.map((tab, index) => {
                  const isSelected = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      ref={(el) => {
                        tabRefs.current[index] = el;
                      }}
                      id={`preview-tab-${tab.id}`}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      aria-controls={`preview-panel-${tab.id}`}
                      tabIndex={isSelected ? 0 : -1}
                      onClick={() => setActiveTab(tab.id)}
                      onKeyDown={(e) => handleTabKeyDown(e, index)}
                      className={`h-9 px-1.5 rounded-xl border text-[12px] font-semibold whitespace-nowrap transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                        isSelected
                          ? 'bg-accent-tint border-accent/40 text-accent'
                          : 'border-transparent text-muted hover:text-ink'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              id={`preview-panel-${activeTab}`}
              role="tabpanel"
              aria-labelledby={`preview-tab-${activeTab}`}
              className="w-full"
            >
              {activeTab === 'lift' && <CoachAimDemo />}

              {activeTab === 'meals' && (
                <div className="space-y-3">
                  <MealsTabDemo
                    loggedCount={loggedMealCount}
                    onCompleteMeal={() =>
                      setLoggedMealCount((prev) =>
                        Math.min(DEMO_MEALS.length, prev + 1)
                      )
                    }
                    onUndoMeal={() =>
                      setLoggedMealCount((prev) => Math.max(0, prev - 1))
                    }
                  />
                  <MacrosTabDemo loggedCount={loggedMealCount} />
                </div>
              )}

              {activeTab === 'form' && (
                <div className="rounded-2xl bg-surface border border-line overflow-hidden">
                  <div className="px-4 py-3.5 border-b border-line flex items-baseline justify-between gap-3">
                    <span className="text-[14px] font-semibold text-ink truncate">
                      {PREVIEW_3D_EXERCISE_NAME}
                    </span>
                    <span className="text-[12px] text-muted shrink-0">
                      Dumbbell
                    </span>
                  </div>
                  <div className="p-3">
                    {!isOnline ? (
                      <div className="h-[220px] rounded-xl bg-canvas border border-line flex items-center justify-center gap-2 px-4 text-[12px] text-muted">
                        <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Offline - Reconnect to view Form</span>
                      </div>
                    ) : PREVIEW_3D_ENTRY ? (
                      <Exercise3DViewer
                        clipId={PREVIEW_3D_ENTRY.id}
                        shares={PREVIEW_3D_ENTRY.shares}
                      />
                    ) : (
                      <div className="h-[220px] rounded-xl bg-canvas border border-line flex items-center justify-center px-4 text-center">
                        <p className="text-[12px] text-muted">
                          3D form preview unavailable right now.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Compact theme pills directly underneath the preview card */}
            <div className="space-y-2 pt-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
                Theme
              </p>
              <div
                className="w-full grid grid-cols-4 gap-1.5"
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
                      className={`h-9 px-2 rounded-full border text-[11px] sm:text-[12px] font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap min-w-0 transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                        isSelected
                          ? 'bg-surface border-accent text-ink'
                          : 'bg-surface/50 border-line text-muted hover:text-ink hover:border-line-strong'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="w-3 h-3 rounded-full border border-black/15 flex items-center justify-center shrink-0"
                        style={{ backgroundColor: def.preview.canvas }}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: def.preview.accent }}
                        />
                      </span>
                      <span className="truncate">{shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 4. Value Cards */}
          <section aria-label="Key principles" className="space-y-2.5">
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
                    <h2 className="text-[14px] font-semibold text-ink leading-snug">
                      {item.title}
                    </h2>
                    <p className="mt-0.5 text-[13px] leading-snug text-muted">
                      {item.body}
                    </p>
                  </div>
                </div>
              );
            })}
          </section>

          {/* 5. Sign-up Form */}
          <section
            id="signup-form"
            ref={signupSectionRef}
            className="scroll-mt-20 lg:rounded-2xl lg:bg-surface lg:border lg:border-line lg:p-7"
          >
            <AuthForm
              mode={activeMode}
              onModeChange={setActiveMode}
              headingAs="h2"
              compactFooter
            />
          </section>

          {/* 6. Mini FAQ */}
          <section aria-label="Frequently asked questions">
            <div className="rounded-2xl bg-surface border border-line divide-y divide-line overflow-hidden">
              {FAQ_ITEMS.map((item) => (
                <details key={item.question} className="group">
                  <summary className="list-none [&::-webkit-details-marker]:hidden cursor-pointer px-4 py-3.5 min-h-[48px] flex items-center justify-between gap-3 text-[14px] font-medium text-ink hover:bg-control/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset">
                    <span>{item.question}</span>
                    <ChevronDown
                      className="w-4 h-4 text-muted shrink-0 transition-transform duration-200 group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </summary>
                  <p className="px-4 pb-3.5 text-[13px] leading-relaxed text-muted">
                    {item.answer}
                  </p>
                </details>
              ))}
            </div>
          </section>
        </main>
      )}
    </div>
  );
}
