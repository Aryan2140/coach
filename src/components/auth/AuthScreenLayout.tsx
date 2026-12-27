import React from 'react';
import { CoachLogo } from '@/components/brand/CoachLogo';

interface AuthScreenLayoutProps {
  children: React.ReactNode;
}

/**
 * Minimal centered shell for secondary auth routes (e.g. password reset).
 */
export function AuthScreenLayout({ children }: AuthScreenLayoutProps) {
  return (
    <div className="min-h-[100dvh] bg-canvas text-ink flex flex-col">
      <header className="border-b border-line pt-[env(safe-area-inset-top)]">
        <div className="max-w-[1080px] mx-auto px-5 sm:px-8 h-14 flex items-center gap-2.5">
          <CoachLogo size={30} />
          <span
            translate="no"
            className="font-display text-[16px] font-semibold tracking-[-0.02em] text-ink"
          >
            COACH
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-5 py-10 pb-[max(env(safe-area-inset-bottom),2.5rem)]">
        <div className="w-full max-w-[400px] sm:rounded-2xl sm:bg-surface sm:border sm:border-line sm:p-7">
          {children}
        </div>
      </main>
    </div>
  );
}
