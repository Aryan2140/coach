import React from 'react';
import { CoachLogo } from '@/components/brand/CoachLogo';

interface AuthScreenLayoutProps {
  children: React.ReactNode;
}

const CAPABILITIES = [
  'Progressive overload',
  'Macro tracker',
  'Offline-ready',
] as const;

/**
 * Responsive auth layout:
 * - Mobile: compact brand header with soft accent glow, a slim product log
 *   preview strip, and an elevated form card tuned to stay above the keyboard.
 * - Desktop (lg+): split screen pairing brand identity, capability chips,
 *   and a live-style training and macro ledger preview with the auth card.
 */
export function AuthScreenLayout({ children }: AuthScreenLayoutProps) {
  return (
    <main className="relative min-h-[100dvh] bg-canvas text-ink grid lg:grid-cols-[minmax(400px,44%)_1fr] overflow-x-hidden">
      {/* Desktop brand panel */}
      <aside
        aria-label="COACH overview"
        className="relative hidden lg:flex flex-col justify-between bg-surface border-r border-line p-10 xl:p-14 overflow-hidden"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -left-24 w-96 h-96 rounded-full opacity-90"
          style={{
            background:
              'radial-gradient(circle, color-mix(in srgb, var(--accent-primary) 16%, transparent) 0%, transparent 70%)',
          }}
        />

        <div className="relative flex items-center gap-3">
          <CoachLogo size={38} />
          <span
            translate="no"
            className="font-display text-[17px] font-semibold tracking-[-0.02em] text-ink"
          >
            COACH
          </span>
        </div>

        <div className="relative max-w-[380px] space-y-7">
          <div className="space-y-3">
            <h2 className="font-display text-[32px] font-semibold leading-[1.12] tracking-[-0.03em] text-ink text-balance">
              Structured lifting and nutrition, without the noise.
            </h2>
            <p className="text-[15px] leading-relaxed text-muted text-pretty">
              Track working sets, dial in daily macros, and see steady load progression in one calm workspace.
            </p>
          </div>

          <ul className="flex flex-wrap gap-2" aria-label="Key capabilities">
            {CAPABILITIES.map((item) => (
              <li
                key={item}
                className="px-3 py-1 rounded-full bg-canvas border border-line text-[12px] font-medium text-muted"
              >
                {item}
              </li>
            ))}
          </ul>

          {/* Product snapshot with progression sparkline and segmented macro bar */}
          <div className="rounded-2xl bg-canvas border border-line divide-y divide-line">
            <div className="px-4 py-3.5 space-y-2.5">
              <div className="flex items-baseline justify-between gap-4">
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

              <div className="flex items-center justify-between gap-3 pt-0.5">
                <span className="text-[11px] text-muted">4-week load trend</span>
                <svg
                  width="112"
                  height="22"
                  viewBox="0 0 112 22"
                  fill="none"
                  aria-hidden="true"
                  className="shrink-0"
                >
                  <path
                    d="M4 17L36 14L68 10L106 4"
                    stroke="var(--accent-primary)"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <circle cx="4" cy="17" r="2.2" fill="var(--border-strong)" />
                  <circle cx="36" cy="14" r="2.2" fill="var(--border-strong)" />
                  <circle cx="68" cy="10" r="2.2" fill="var(--border-strong)" />
                  <circle cx="106" cy="4" r="3.2" fill="var(--accent-primary)" />
                </svg>
              </div>
            </div>

            <div className="px-4 py-3.5 space-y-2.5">
              <div className="flex items-baseline justify-between gap-4">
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

              <div
                aria-hidden="true"
                className="h-1.5 w-full rounded-full bg-control overflow-hidden flex gap-0.5"
              >
                <span className="h-full bg-tone-sage rounded-l-full" style={{ width: '36%' }} />
                <span className="h-full bg-tone-slate" style={{ width: '43%' }} />
                <span className="h-full bg-tone-ochre rounded-r-full" style={{ width: '20%' }} />
              </div>
            </div>
          </div>
        </div>

        <p className="relative text-[12px] text-muted">
          Offline-ready training log &amp; macro tracker
        </p>
      </aside>

      {/* Form column */}
      <section className="relative flex flex-col justify-between px-4 py-6 sm:px-8 sm:py-8 pt-[max(env(safe-area-inset-top),1.5rem)] pb-[max(env(safe-area-inset-bottom),1.5rem)]">
        {/* Soft ambient accent glow behind mobile brand mark */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[320px] h-[200px] lg:hidden"
          style={{
            background:
              'radial-gradient(ellipse at top, color-mix(in srgb, var(--accent-primary) 14%, transparent) 0%, transparent 72%)',
          }}
        />

        {/* Mobile brand header + compact live-log preview strip */}
        <div className="relative w-full max-w-[400px] mx-auto space-y-4 lg:hidden">
          <div className="flex flex-col items-center text-center gap-2">
            <div className="flex items-center gap-2.5">
              <CoachLogo size={36} />
              <span
                translate="no"
                className="font-display text-[18px] font-semibold tracking-[-0.02em] text-ink"
              >
                COACH
              </span>
            </div>
            <p className="text-[13px] text-muted">
              Structured lifting &amp; macros in one calm log.
            </p>
          </div>

          <div
            aria-hidden="true"
            className="grid grid-cols-2 rounded-2xl bg-surface border border-line divide-x divide-line shadow-[var(--shadow-card)]"
          >
            <div className="px-3.5 py-2.5 min-w-0">
              <div className="text-[11px] text-muted truncate">Next working set</div>
              <div className="mt-0.5 flex items-baseline gap-1.5 tabular-nums">
                <span className="text-[13px] font-semibold text-ink">36 kg × 9</span>
                <span className="text-[11px] font-medium text-accent">+2.5</span>
              </div>
            </div>
            <div className="px-3.5 py-2.5 min-w-0">
              <div className="text-[11px] text-muted truncate">Daily macros</div>
              <div className="mt-0.5 flex items-center justify-between gap-2 tabular-nums">
                <span className="text-[13px] font-semibold text-ink">2,390 kcal</span>
              </div>
              <div className="mt-1.5 h-1 w-full rounded-full bg-control overflow-hidden flex gap-0.5">
                <span className="h-full bg-tone-sage rounded-l-full" style={{ width: '36%' }} />
                <span className="h-full bg-tone-slate" style={{ width: '43%' }} />
                <span className="h-full bg-tone-ochre rounded-r-full" style={{ width: '20%' }} />
              </div>
            </div>
          </div>
        </div>

        <div className="relative flex-1 flex items-center justify-center py-5 lg:py-0">
          <div className="w-full max-w-[400px] rounded-2xl bg-surface border border-line p-5 sm:p-7 shadow-[var(--shadow-card)]">
            {children}
          </div>
        </div>

        <ul
          className="relative flex flex-wrap items-center justify-center gap-1.5 pt-1 lg:hidden"
          aria-label="Key capabilities"
        >
          {CAPABILITIES.map((item) => (
            <li
              key={item}
              className="px-2.5 py-1 rounded-full bg-surface/80 border border-line text-[11px] font-medium text-muted"
            >
              {item}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
