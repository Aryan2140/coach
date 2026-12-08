'use client';

import React from 'react';
import { usePreferences } from '@/components/providers/PreferencesProvider';

export function AppShell({
  title,
  subtitle,
  rightSlot,
  compactHeader = false,
  lockViewport = false,
  children,
}: {
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
  compactHeader?: boolean;
  lockViewport?: boolean;
  children: React.ReactNode;
}) {
  const { profile, preferences } = usePreferences();

  const massBadge =
    preferences.show_kg && preferences.show_lbs
      ? 'kg / lbs'
      : preferences.show_lbs
      ? 'lbs'
      : 'kg';

  const energyBadge =
    preferences.show_kcal && preferences.show_kj
      ? 'kcal / kJ'
      : preferences.show_kj
      ? 'kJ'
      : 'kcal';

  return (
    <div
      className={`${
        lockViewport ? 'h-[100dvh] overflow-hidden' : 'min-h-[100dvh]'
      } bg-canvas text-ink flex flex-col`}
    >
      {/* Solid opaque top safe-area fill so iOS standalone status bar matches theme canvas without blur */}
      <div
        aria-hidden="true"
        style={{ backgroundColor: 'var(--bg-canvas)', backgroundImage: 'none' }}
        className="fixed top-0 inset-x-0 z-40 h-[env(safe-area-inset-top)] pointer-events-none"
      />

      {/* Top Solid Status Header */}
      <header
        style={{ backgroundColor: 'var(--bg-canvas)', backgroundImage: 'none' }}
        className="sticky top-0 z-30 shrink-0 border-b border-line pt-[env(safe-area-inset-top)]"
      >
        <div
          className={`mx-auto max-w-5xl px-4 flex items-center justify-between gap-3 ${
            lockViewport
              ? compactHeader
                ? 'min-h-[46px] py-1'
                : 'min-h-[54px] py-1.5'
              : 'h-[56px]'
          }`}
        >
          <div className="flex flex-col min-w-0 justify-center">
            <div className="flex items-center gap-2 min-w-0">
              <h1
                className={
                  lockViewport
                    ? 'text-[19px] font-bold leading-tight tracking-tight text-ink truncate'
                    : 'text-[24px] font-semibold leading-none tracking-[-0.02em] text-ink truncate'
                }
              >
                {title}
              </h1>
              {profile?.username && !compactHeader && !lockViewport && (
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md bg-control border border-line text-[11px] font-medium text-muted shrink-0">
                  @{profile.username}
                </span>
              )}
            </div>
            {subtitle && (
              <p className="text-[12px] text-muted leading-tight truncate mt-0.5 tabular-nums">
                {subtitle}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-control border border-line text-[11px] font-medium text-muted tabular-nums">
              <span className="text-accent">{massBadge}</span>
              <span className="text-line-strong">|</span>
              <span className="text-positive">{energyBadge}</span>
            </span>
            {rightSlot}
          </div>
        </div>
      </header>

      {/* Main Portrait-First Viewport */}
      <main
        className={
          lockViewport
            ? 'flex-1 min-h-0 overflow-hidden mx-auto w-full max-w-5xl px-3.5 pt-2 pb-[calc(66px+env(safe-area-inset-bottom))]'
            : 'flex-1 mx-auto w-full max-w-5xl px-4 pt-3 pb-[calc(82px+env(safe-area-inset-bottom))]'
        }
      >
        {children}
      </main>
    </div>
  );
}
