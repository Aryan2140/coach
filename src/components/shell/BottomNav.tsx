'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion, useReducedMotion } from 'framer-motion';
import {
  useAppData,
  useWorkoutSession,
} from '@/components/providers/AppDataProvider';
import { readCardioTimerState } from '@/lib/cardio';

type NavTabKind = 'home' | 'nutrition' | 'cardio' | 'progress';

interface NavTab {
  href: string;
  label: string;
  kind: NavTabKind;
}

const LEFT_TABS: NavTab[] = [
  { href: '/', label: 'Home', kind: 'home' },
  { href: '/nutrition', label: 'Nutrition', kind: 'nutrition' },
];

const RIGHT_TABS: NavTab[] = [
  { href: '/cardio', label: 'Cardio', kind: 'cardio' },
  { href: '/progress', label: 'Progress', kind: 'progress' },
];

function AnimatedHomeIcon({
  active,
  reducedMotion,
}: {
  active: boolean;
  reducedMotion: boolean;
}) {
  const sw = active ? 2.2 : 1.75;
  return (
    <motion.svg
      viewBox="0 0 24 24"
      fill="none"
      className="w-[20px] h-[20px]"
      initial={false}
      animate={
        reducedMotion
          ? { y: 0 }
          : { y: active ? [0, -2.5, 0.5, 0] : 0, scale: active ? [1, 1.08, 1] : 1 }
      }
      transition={{ duration: 0.36, ease: 'easeOut' }}
    >
      <motion.path
        d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6.5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1V21H4a1 1 0 0 1-1-1v-9.5Z"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={false}
        animate={
          reducedMotion
            ? { fillOpacity: active ? 0.14 : 0 }
            : { fillOpacity: active ? 0.14 : 0 }
        }
        fill="currentColor"
      />
      <motion.path
        d="M9.5 21v-6a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v6"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={false}
        animate={
          reducedMotion ? undefined : { opacity: active ? [0.4, 1] : 0.75 }
        }
        transition={{ duration: 0.25 }}
      />
    </motion.svg>
  );
}

function AnimatedNutritionIcon({
  active,
  reducedMotion,
}: {
  active: boolean;
  reducedMotion: boolean;
}) {
  const sw = active ? 2.2 : 1.75;
  return (
    <svg viewBox="0 0 24 24" fill="none" className="w-[20px] h-[20px] overflow-visible">
      {/* Fork */}
      <motion.g
        style={{ transformOrigin: '8px 18px' }}
        initial={false}
        animate={
          reducedMotion
            ? { rotate: 0 }
            : { rotate: active ? [0, -11, 5, 0] : 0, y: active ? [0, -1, 0] : 0 }
        }
        transition={{ duration: 0.42, ease: 'easeOut' }}
      >
        <path
          d="M5 3v6a3 3 0 0 0 6 0V3M8 3v18"
          stroke="currentColor"
          strokeWidth={sw}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </motion.g>
      {/* Knife */}
      <motion.g
        style={{ transformOrigin: '17px 18px' }}
        initial={false}
        animate={
          reducedMotion
            ? { rotate: 0 }
            : { rotate: active ? [0, 11, -5, 0] : 0, y: active ? [0, -1, 0] : 0 }
        }
        transition={{ duration: 0.42, ease: 'easeOut', delay: active ? 0.04 : 0 }}
      >
        <path
          d="M17.5 3c-1.8 2-2.5 5-2.5 8.5v2h2.5V21"
          stroke="currentColor"
          strokeWidth={sw}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </motion.g>
    </svg>
  );
}

function AnimatedCardioIcon({
  active,
  running,
  reducedMotion,
}: {
  active: boolean;
  running: boolean;
  reducedMotion: boolean;
}) {
  const sw = active ? 2.1 : 1.75;
  const beating = (active || running) && !reducedMotion;

  return (
    <motion.svg
      viewBox="0 0 24 24"
      fill="none"
      className="w-[21px] h-[21px] overflow-visible"
      initial={false}
      animate={
        beating
          ? { scale: [1, 1.15, 0.96, 1.09, 1, 1] }
          : { scale: 1 }
      }
      transition={
        beating
          ? {
              duration: running ? 1.05 : 1.4,
              repeat: Infinity,
              repeatDelay: running ? 0.15 : 0.9,
              times: [0, 0.16, 0.28, 0.42, 0.58, 1],
              ease: 'easeInOut',
            }
          : { duration: 0.2 }
      }
    >
      {/* Subtle Heart Outline */}
      <motion.path
        d="M12 20.2s-7.4-4.7-9.2-9C1.2 7.5 3.6 4 7.3 4c2.1 0 3.7 1.1 4.7 2.6C13 5.1 14.6 4 16.7 4c3.7 0 6.1 3.5 4.5 7.2-1.8 4.3-9.2 9-9.2 9Z"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinejoin="round"
        fill="currentColor"
        initial={false}
        animate={{ fillOpacity: active ? 0.16 : 0 }}
      />
      {/* Faint baseline ECG trace */}
      <path
        d="M4.2 12.2h3.1l1.4-2.8 2 5.4 1.8-4 1.1 1.4h6.2"
        stroke="currentColor"
        strokeWidth={1.3}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeOpacity={0.28}
      />
      {/* Sweeping live monitor waveform */}
      <motion.path
        d="M4.2 12.2h3.1l1.4-2.8 2 5.4 1.8-4 1.1 1.4h6.2"
        stroke="currentColor"
        strokeWidth={active ? 2 : 1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={false}
        animate={
          beating
            ? {
                pathLength: [0, 0.55, 0.35, 0],
                pathOffset: [0, 0.35, 0.72, 1],
                opacity: [0.3, 1, 1, 0.2],
              }
            : { pathLength: 1, pathOffset: 0, opacity: 1 }
        }
        transition={
          beating
            ? {
                duration: running ? 1.05 : 1.4,
                repeat: Infinity,
                repeatDelay: running ? 0.15 : 0.9,
                ease: 'easeInOut',
              }
            : { duration: 0.2 }
        }
      />
    </motion.svg>
  );
}

function AnimatedProgressIcon({
  active,
  reducedMotion,
}: {
  active: boolean;
  reducedMotion: boolean;
}) {
  const sw = active ? 2.2 : 1.75;
  return (
    <svg viewBox="0 0 24 24" fill="none" className="w-[20px] h-[20px] overflow-visible">
      <path
        d="M3.5 3.5v16a1 1 0 0 0 1 1h16"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <motion.path
        d="M7 15.5l4-4 3 2.5 5.5-6"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={false}
        animate={
          reducedMotion
            ? { pathLength: 1 }
            : { pathLength: active ? [0, 1] : 1 }
        }
        transition={{ duration: 0.45, ease: 'easeOut' }}
      />
      <motion.circle
        cx="19.5"
        cy="8"
        r="2"
        fill="currentColor"
        initial={false}
        animate={
          reducedMotion
            ? { scale: active ? 1 : 0 }
            : { scale: active ? [0, 1.35, 1] : 0 }
        }
        transition={{ duration: 0.35, delay: active ? 0.28 : 0, ease: 'easeOut' }}
      />
    </svg>
  );
}

function BarbellIcon({
  active,
  reducedMotion,
}: {
  active: boolean;
  reducedMotion: boolean;
}) {
  return (
    <motion.svg
      viewBox="0 0 24 24"
      fill="none"
      className="w-6 h-6 overflow-visible"
      initial={false}
      animate={
        reducedMotion
          ? { rotate: -45, scale: 1 }
          : {
              rotate: active ? [-55, -39, -47, -45] : -45,
              scale: active ? [0.94, 1.07, 0.99, 1] : 1,
            }
      }
      transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
    >
      {/* Centre Handle Shaft */}
      <rect
        x="6.5"
        y="10.75"
        width="11"
        height="2.5"
        rx="1.25"
        fill="currentColor"
      />

      {/* Left Inner Plate */}
      <motion.rect
        x="5.2"
        y="6.5"
        width="2.6"
        height="11"
        rx="1.2"
        fill="currentColor"
        initial={false}
        animate={reducedMotion ? undefined : { x: active ? [-1.8, 0.35, 0] : 0 }}
        transition={{ duration: 0.42, ease: 'easeOut' }}
      />
      {/* Left Outer Plates (slightly staggered clack) */}
      <motion.g
        initial={false}
        animate={reducedMotion ? undefined : { x: active ? [-2.7, 0.25, 0] : 0 }}
        transition={{ duration: 0.46, delay: active ? 0.05 : 0, ease: 'easeOut' }}
      >
        <rect
          x="2.3"
          y="8.25"
          width="2.3"
          height="7.5"
          rx="1.1"
          fill="currentColor"
        />
        <rect
          x="0.7"
          y="10.75"
          width="1.3"
          height="2.5"
          rx="0.65"
          fill="currentColor"
        />
      </motion.g>

      {/* Right Inner Plate */}
      <motion.rect
        x="16.2"
        y="6.5"
        width="2.6"
        height="11"
        rx="1.2"
        fill="currentColor"
        initial={false}
        animate={reducedMotion ? undefined : { x: active ? [1.8, -0.35, 0] : 0 }}
        transition={{ duration: 0.42, ease: 'easeOut' }}
      />
      {/* Right Outer Plates (slightly staggered clack) */}
      <motion.g
        initial={false}
        animate={reducedMotion ? undefined : { x: active ? [2.7, -0.25, 0] : 0 }}
        transition={{ duration: 0.46, delay: active ? 0.05 : 0, ease: 'easeOut' }}
      >
        <rect
          x="19.4"
          y="8.25"
          width="2.3"
          height="7.5"
          rx="1.1"
          fill="currentColor"
        />
        <rect
          x="22"
          y="10.75"
          width="1.3"
          height="2.5"
          rx="0.65"
          fill="currentColor"
        />
      </motion.g>
    </motion.svg>
  );
}

export function BottomNav() {
  const pathname = usePathname();
  const prefersReducedMotion = Boolean(useReducedMotion());
  const { userId } = useAppData();
  const { loggedSlots, sessionCompleted } = useWorkoutSession();
  const [cardioRunning, setCardioRunning] = useState(false);

  useEffect(() => {
    if (!userId) return;
    const sync = () => {
      const state = readCardioTimerState(userId);
      setCardioRunning(Boolean(state?.running));
    };
    sync();
    const id = window.setInterval(sync, 1500);
    return () => window.clearInterval(id);
  }, [userId, pathname]);

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const workoutActive = isActive('/workout');
  const hasInProgressWorkout =
    !workoutActive && !sessionCompleted && Object.keys(loggedSlots).length > 0;

  const renderIcon = (kind: NavTabKind, active: boolean) => {
    switch (kind) {
      case 'home':
        return <AnimatedHomeIcon active={active} reducedMotion={prefersReducedMotion} />;
      case 'nutrition':
        return (
          <AnimatedNutritionIcon active={active} reducedMotion={prefersReducedMotion} />
        );
      case 'cardio':
        return (
          <AnimatedCardioIcon
            active={active}
            running={cardioRunning}
            reducedMotion={prefersReducedMotion}
          />
        );
      case 'progress':
        return (
          <AnimatedProgressIcon active={active} reducedMotion={prefersReducedMotion} />
        );
    }
  };

  const renderTab = (tab: NavTab) => {
    const active = isActive(tab.href);

    return (
      <Link
        key={tab.href}
        href={tab.href}
        aria-current={active ? 'page' : undefined}
        className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] min-w-[48px] transition-colors ${
          active ? 'text-accent' : 'text-muted hover:text-ink'
        }`}
      >
        {active && (
          <motion.span
            layoutId={prefersReducedMotion ? undefined : 'bottom-nav-indicator'}
            aria-hidden
            className="absolute top-0 inset-x-4 h-[2px] rounded-full bg-accent"
          />
        )}
        <motion.div
          whileTap={prefersReducedMotion ? undefined : { scale: 0.92 }}
          transition={{ type: 'spring', stiffness: 480, damping: 30 }}
          className="relative flex flex-col items-center justify-center gap-0.5"
        >
          <div className="relative flex items-center justify-center">
            {renderIcon(tab.kind, active)}
            {tab.kind === 'cardio' && cardioRunning && (
              <span
                aria-label="Cardio timer running"
                className="absolute -top-0.5 -right-1 w-1.5 h-1.5 rounded-full bg-accent"
              />
            )}
          </div>
          <span className="text-[10px] font-medium tracking-tight">
            {tab.label}
          </span>
        </motion.div>
      </Link>
    );
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-50 bg-[var(--bg-nav)] backdrop-blur-md border-t border-line pb-[env(safe-area-inset-bottom)]">
      <nav
        aria-label="Primary Navigation"
        className="grid grid-cols-[1fr_1fr_auto_1fr_1fr] items-center h-[58px] px-1 max-w-lg mx-auto"
      >
        {LEFT_TABS.map(renderTab)}

        <div className="flex items-center justify-center px-2">
          <Link
            href="/workout"
            aria-label="Workout"
            aria-current={workoutActive ? 'page' : undefined}
            className="relative flex flex-col items-center justify-center -mt-2 min-w-[64px] min-h-[56px]"
          >
            <motion.div
              whileTap={prefersReducedMotion ? undefined : { scale: 0.92 }}
              animate={
                prefersReducedMotion ? undefined : { y: workoutActive ? -2 : 0 }
              }
              transition={{ type: 'spring', stiffness: 500, damping: 32 }}
              className="relative flex items-center justify-center"
            >
              {/* In-progress session breathing ring */}
              {hasInProgressWorkout && !prefersReducedMotion && (
                <motion.span
                  aria-hidden
                  animate={{ opacity: [0.18, 0, 0.18], scale: [1, 1.12, 1] }}
                  transition={{
                    duration: 3.5,
                    repeat: Infinity,
                    ease: 'easeInOut',
                  }}
                  className="absolute inset-0 rounded-full border-2 border-accent pointer-events-none"
                />
              )}

              {/* Active hairline focus ring */}
              {workoutActive && (
                <motion.span
                  aria-hidden
                  initial={
                    prefersReducedMotion ? false : { scale: 0.88, opacity: 0 }
                  }
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                  className="absolute -inset-1 rounded-full border border-accent/50 pointer-events-none"
                />
              )}

              <div className="w-16 h-16 rounded-full bg-accent text-on-accent flex items-center justify-center shadow-lg border-4 border-[var(--bg-canvas)]">
                <BarbellIcon
                  active={workoutActive}
                  reducedMotion={prefersReducedMotion}
                />
              </div>
            </motion.div>
          </Link>
        </div>

        {RIGHT_TABS.map(renderTab)}
      </nav>
    </div>
  );
}
