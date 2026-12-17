import React from 'react';
import { CoachLogo } from '@/components/brand/CoachLogo';

interface AuthScreenLayoutProps {
  children: React.ReactNode;
}

/**
 * Responsive auth layout:
 * - Mobile: uncluttered single-column canvas with generous top breathing room.
 * - Desktop (lg+): quiet architectural split screen pairing brand identity
 *   and a restrained product log preview with the focused auth column.
 */
export function AuthScreenLayout({ children }: AuthScreenLayoutProps) {
  return (
    <main className="min-h-[100dvh] bg-canvas text-ink grid lg:grid-cols-[minmax(380px,42%)_1fr]">
      {/* Desktop brand panel */}
      <aside
        aria-label="COACH overview"
        className="hidden lg:flex flex-col justify-between bg-surface border-r border-line p-10 xl:p-14"
      >
        <div className="flex items-center gap-3">
          <CoachLogo size={36} />
          <span
            translate="no"
            className="font-display text-[17px] font-semibold tracking-[-0.02em] text-ink"
          >
            COACH
          </span>
        </div>

        <div className="max-w-[360px] space-y-8">
          <div className="space-y-3">
            <h2 className="font-display text-[32px] font-semibold leading-[1.12] tracking-[-0.03em] text-ink text-balance">
              Structured lifting and nutrition, without the noise.
            </h2>
            <p className="text-[15px] leading-relaxed text-muted text-pretty">
              Track working sets, dial in daily macros, and see steady load progression in one calm workspace.
            </p>
          </div>

          {/* Restrained product snapshot — hairline rows, tabular numerals */}
          <div className="rounded-2xl bg-canvas border border-line divide-y divide-line">
            <div className="px-4 py-3.5 flex items-baseline justify-between gap-4">
              <div className="min-w-0">
                <div className="text-[13px] font-medium text-ink truncate">
                  Incline Dumbbell Press
                </div>
                <div className="text-[12px] text-muted">
                  Top working set
                </div>
              </div>
              <div className="text-right shrink-0 tabular-nums">
                <div className="text-[14px] font-semibold text-ink">
                  36 kg × 9
                </div>
                <div className="text-[11px] font-medium text-accent">
                  +2.5 kg next session
                </div>
              </div>
            </div>

            <div className="px-4 py-3.5 flex items-baseline justify-between gap-4">
              <div className="min-w-0">
                <div className="text-[13px] font-medium text-ink truncate">
                  Daily intake
                </div>
                <div className="text-[12px] text-muted tabular-nums">
                  185g P / 260g C / 68g F
                </div>
              </div>
              <div className="text-right shrink-0 tabular-nums">
                <div className="text-[14px] font-semibold text-ink">
                  2,390 kcal
                </div>
                <div className="text-[11px] text-muted">
                  of 2,400 target
                </div>
              </div>
            </div>
          </div>
        </div>

        <p className="text-[12px] text-muted">
          Offline-ready training log &amp; macro tracker
        </p>
      </aside>

      {/* Form column */}
      <section className="flex flex-col justify-between px-6 py-8 sm:px-10 pt-[max(env(safe-area-inset-top),2rem)] pb-[max(env(safe-area-inset-bottom),2rem)]">
        {/* Mobile top brand bar */}
        <div className="flex items-center justify-center gap-2.5 lg:hidden">
          <CoachLogo size={36} />
          <span
            translate="no"
            className="font-display text-[17px] font-semibold tracking-[-0.02em] text-ink"
          >
            COACH
          </span>
        </div>

        <div className="flex-1 flex items-center justify-center py-8 lg:py-0">
          <div className="w-full max-w-[380px]">{children}</div>
        </div>

        <div className="h-4 lg:hidden" aria-hidden="true" />
      </section>
    </main>
  );
}
