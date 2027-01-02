'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { CARDIO_TIMER_EVENT, readCardioTimerState } from '@/lib/cardio';

export type AuraPace = 'resting' | 'workout' | 'cardio';

const PACE_PLAYBACK_RATES: Record<AuraPace, number> = {
  resting: 1.0, // ~60 BPM
  workout: 1.75, // ~105 BPM
  cardio: 2.42, // ~145 BPM
};

const RAMP_DURATION_MS = 900;

export function AmbientHeartbeatAura({
  userId,
  paceOverride,
}: {
  userId?: string;
  paceOverride?: AuraPace;
}) {
  const pathname = usePathname() ?? '/';
  const [cardioRunning, setCardioRunning] = useState(false);
  const pulseRefs = useRef<Array<HTMLDivElement | null>>([]);
  const currentRateRef = useRef<number>(PACE_PLAYBACK_RATES.resting);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!userId) return;
    const sync = () => {
      const state = readCardioTimerState(userId);
      setCardioRunning(Boolean(state?.running));
    };
    sync();
    window.addEventListener(CARDIO_TIMER_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(CARDIO_TIMER_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [userId, pathname]);

  const pace: AuraPace =
    paceOverride ??
    (pathname.startsWith('/cardio') || cardioRunning
      ? 'cardio'
      : pathname.startsWith('/workout')
      ? 'workout'
      : 'resting');

  useEffect(() => {
    const targetRate = PACE_PLAYBACK_RATES[pace];
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      currentRateRef.current = targetRate;
      return;
    }

    const applyRate = (rate: number) => {
      for (const el of pulseRefs.current) {
        if (!el || typeof el.getAnimations !== 'function') continue;
        const animations = el.getAnimations();
        for (const anim of animations) {
          if (typeof anim.updatePlaybackRate === 'function') {
            anim.updatePlaybackRate(rate);
          } else {
            anim.playbackRate = rate;
          }
        }
      }
    };

    const startRate = currentRateRef.current;
    if (Math.abs(targetRate - startRate) < 0.01) {
      applyRate(targetRate);
      return;
    }

    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / RAMP_DURATION_MS);
      // Cubic ease-out for calm physiological tempo transition
      const eased = 1 - Math.pow(1 - t, 3);
      const nextRate = startRate + (targetRate - startRate) * eased;
      currentRateRef.current = nextRate;
      applyRate(nextRate);

      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        rafRef.current = null;
      }
    };

    rafRef.current = window.requestAnimationFrame(step);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [pace]);

  return (
    <div
      aria-hidden="true"
      data-aura-pace={pace}
      className="ambient-heartbeat-aura fixed inset-0 z-0 pointer-events-none overflow-hidden select-none"
    >
      {/* Subtle top-half diffused light mesh wash behind Today's Split & POSTERIOR */}
      <div
        className="absolute inset-x-0 top-0 h-[62vh] pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 88% 68% at 52% 16%, color-mix(in oklab, var(--aura-primary) 42%, transparent) 0%, color-mix(in oklab, var(--aura-secondary) 22%, transparent) 48%, transparent 82%)',
        }}
      />

      {/* Pool 1: Primary Hero Emerald/Teal Bloom (concentrated behind Today's Split & POSTERIOR) */}
      <div
        className="aura-drift-1 absolute -top-[14%] left-[4%] w-[112vw] max-w-[780px] aspect-square"
      >
        <div
          ref={(el) => {
            pulseRefs.current[0] = el;
          }}
          className="aura-pulse w-full h-full rounded-full"
          style={{
            background:
              'radial-gradient(circle at 50% 45%, var(--aura-primary) 0%, color-mix(in oklab, var(--aura-primary) 68%, var(--aura-secondary)) 28%, transparent 68%)',
            filter: 'blur(54px)',
          }}
        />
      </div>

      {/* Pool 2: Secondary Teal-Emerald Light Pool (refracting through Hero & Next Meal cards) */}
      <div
        className="aura-drift-2 absolute top-[18%] -left-[22%] w-[98vw] max-w-[680px] aspect-square"
      >
        <div
          ref={(el) => {
            pulseRefs.current[1] = el;
          }}
          className="aura-pulse w-full h-full rounded-full"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, var(--aura-secondary) 0%, color-mix(in oklab, var(--aura-secondary) 55%, var(--aura-primary)) 26%, transparent 70%)',
            filter: 'blur(62px)',
            animationDelay: '-0.12s',
          }}
        />
      </div>

      {/* Pool 3: Soft Lower-Right Periphery Pool (subtle refraction behind Daily Macros & floating dock) */}
      <div
        className="aura-drift-3 absolute -bottom-[18%] -right-[16%] w-[86vw] max-w-[560px] aspect-square"
      >
        <div
          ref={(el) => {
            pulseRefs.current[2] = el;
          }}
          className="aura-pulse w-full h-full rounded-full"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, var(--aura-secondary) 0%, transparent 70%)',
            filter: 'blur(66px)',
            animationDelay: '-0.24s',
          }}
        />
      </div>

      {/* Subtle OLED anti-banding noise/grain overlay (2%-3% opacity) */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          opacity: 'var(--aura-grain-opacity)',
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 180 180' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
          backgroundRepeat: 'repeat',
          backgroundSize: '180px 180px',
        }}
      />
    </div>
  );
}
