'use client';

import React from 'react';
import { BottomNav } from '@/components/shell/BottomNav';
import { usePreferences } from '@/components/providers/PreferencesProvider';

export function AppShell({
  title,
  subtitle,
  rightSlot,
  children,
}: {
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { profile, preferences } = usePreferences();

  const massBadge =
    preferences.show_kg && preferences.show_lbs
      ? 'KG · LBS'
      : preferences.show_lbs
      ? 'LBS'
      : 'KG';

  const energyBadge =
    preferences.show_kcal && preferences.show_kj
      ? 'KCAL · KJ'
      : preferences.show_kj
      ? 'KJ'
      : 'KCAL';

  return (
    <div className="min-h-[100dvh] bg-[#0A0A0C] text-[#F5F5F7] flex flex-col">
      {/* Top Compact Status Bar */}
      <header className="sticky top-0 z-30 bg-[#0A0A0C]/85 backdrop-blur-xl border-b border-white/[0.06] pt-[env(safe-area-inset-top)]">
        <div className="mx-auto max-w-4xl px-4 h-14 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-[17px] font-semibold tracking-tight text-[#F5F5F7] truncate">
                {title}
              </h1>
              {profile?.username && (
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md bg-[#141418] border border-white/[0.08] text-[11px] font-mono text-[#8E8E98]">
                  @{profile.username}
                </span>
              )}
            </div>
            {subtitle && (
              <p className="text-[11px] font-mono text-[#8E8E98] truncate">{subtitle}</p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#141418] border border-white/[0.08] text-[10px] font-mono tracking-wider text-[#8E8E98]">
              <span className="text-[#00E5FF]">{massBadge}</span>
              <span className="text-white/20">|</span>
              <span className="text-[#B8FF3B]">{energyBadge}</span>
            </span>
            {rightSlot}
          </div>
        </div>
      </header>

      {/* Main Responsive Viewport */}
      <main className="flex-1 mx-auto w-full max-w-4xl px-4 pt-4 pb-28">
        {children}
      </main>

      <BottomNav />
    </div>
  );
}
