'use client';

import React, { useState } from 'react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { OfflineStatusBanner } from '@/components/shell/OfflineStatusBanner';
import { WelcomeTourModal } from '@/components/shell/WelcomeTourModal';

export function AppShell({
  title,
  subtitle,
  rightSlot,
  compactHeader = false,
  lockViewport = false,
  compactBottomClearance = false,
  children,
}: {
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
  compactHeader?: boolean;
  lockViewport?: boolean;
  compactBottomClearance?: boolean;
  children: React.ReactNode;
}) {
  const { profile, preferences } = usePreferences();
  const [isScrolled, setIsScrolled] = useState(false);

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

  const handleScroll = (e: React.UIEvent<HTMLElement>) => {
    const next = e.currentTarget.scrollTop > 8;
    if (next !== isScrolled) {
      setIsScrolled(next);
    }
  };

  return (
    <div className="relative z-10 h-[100dvh] overflow-hidden bg-transparent text-ink flex flex-col">
      {/* Transparent resting header over the open heartbeat aura; frosted veil appears only on scroll */}
      <header
        className={`shrink-0 z-30 pt-[env(safe-area-inset-top)] border-b transition-[background-color,border-color,backdrop-filter] duration-200 ${
          isScrolled
            ? 'bg-[var(--surface-dock)] backdrop-blur-md border-[var(--border-hairline)]'
            : 'bg-transparent border-transparent'
        }`}
      >
        <div
          className={`mx-auto max-w-5xl px-4 flex items-center justify-between gap-3 ${
            lockViewport
              ? compactHeader
                ? 'min-h-[46px] py-1'
                : 'min-h-[54px] py-1.5'
              : 'min-h-[54px] py-1.5'
          }`}
        >
          <div className="flex flex-col min-w-0 justify-center">
            <div className="flex items-center gap-2 min-w-0">
              <h1
                className={
                  lockViewport
                    ? 'text-[19px] font-bold leading-[1.2] py-0.5 tracking-tight text-ink truncate'
                    : 'text-[26px] font-bold leading-[1.12] tracking-[-0.025em] text-ink truncate'
                }
              >
                {title}
              </h1>
              {profile?.username && !compactHeader && !lockViewport && (
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full glass-button text-[11px] font-medium text-muted shrink-0">
                  @{profile.username}
                </span>
              )}
            </div>
            {subtitle && (
              <p className="text-[12.5px] text-muted leading-tight truncate mt-0.5 tabular-nums">
                {subtitle}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full glass-button text-[11px] font-medium text-muted tabular-nums">
              <span className="text-ink">{massBadge}</span>
              <span className="text-muted/50">|</span>
              <span className="text-ink">{energyBadge}</span>
            </span>
            {rightSlot}
          </div>
        </div>
      </header>

      <OfflineStatusBanner />

      {/* Main Portrait-First Viewport */}
      <main
        data-app-scroll-container="true"
        onScroll={handleScroll}
        className={
          lockViewport
            ? 'flex-1 min-h-0 overflow-hidden mx-auto w-full max-w-5xl px-4 pt-1.5 pb-[calc(86px+env(safe-area-inset-bottom))]'
            : compactBottomClearance
            ? 'flex-1 min-h-0 overflow-y-auto overscroll-y-contain mx-auto w-full max-w-5xl px-4 pt-1 pb-[calc(84px+env(safe-area-inset-bottom))]'
            : 'flex-1 min-h-0 overflow-y-auto overscroll-y-contain mx-auto w-full max-w-5xl px-4 pt-1.5 pb-[calc(92px+env(safe-area-inset-bottom))]'
        }
      >
        {children}
      </main>
      <WelcomeTourModal />
    </div>
  );
}
