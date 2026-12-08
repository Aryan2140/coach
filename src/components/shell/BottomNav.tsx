'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion, useReducedMotion } from 'framer-motion';
import { Activity, Home, LineChart, Utensils } from 'lucide-react';
import {
  useAppData,
  useWorkoutSession,
} from '@/components/providers/AppDataProvider';
import { readCardioTimerState } from '@/lib/cardio';

interface NavTab {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  isCardio?: boolean;
}

const LEFT_TABS: NavTab[] = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/cardio', label: 'Cardio', icon: Activity, isCardio: true },
];

const RIGHT_TABS: NavTab[] = [
  { href: '/nutrition', label: 'Nutrition', icon: Utensils },
  { href: '/progress', label: 'Progress', icon: LineChart },
];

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
      className="w-6 h-6"
      initial={false}
      animate={
        reducedMotion
          ? { rotate: -45 }
          : { rotate: active ? [-55, -45] : -45 }
      }
      transition={{ type: 'spring', stiffness: 460, damping: 28 }}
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

      {/* Left Plate Group */}
      <motion.g
        initial={false}
        animate={
          reducedMotion
            ? undefined
            : { x: active ? [-1.6, 0] : 0 }
        }
        transition={{ type: 'spring', stiffness: 500, damping: 26 }}
      >
        <rect
          x="5.2"
          y="6.5"
          width="2.6"
          height="11"
          rx="1.2"
          fill="currentColor"
        />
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

      {/* Right Plate Group */}
      <motion.g
        initial={false}
        animate={
          reducedMotion
            ? undefined
            : { x: active ? [1.6, 0] : 0 }
        }
        transition={{ type: 'spring', stiffness: 500, damping: 26 }}
      >
        <rect
          x="16.2"
          y="6.5"
          width="2.6"
          height="11"
          rx="1.2"
          fill="currentColor"
        />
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

  const renderTab = (tab: NavTab) => {
    const active = isActive(tab.href);
    const Icon = tab.icon;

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
          whileTap={
            tab.isCardio && !prefersReducedMotion ? { scale: 0.94 } : undefined
          }
          transition={{ type: 'spring', stiffness: 480, damping: 30 }}
          className="relative flex flex-col items-center justify-center gap-0.5"
        >
          <motion.div
            animate={
              tab.isCardio && active && !prefersReducedMotion
                ? { scale: [1, 1.16, 0.96, 1.06, 1] }
                : { scale: 1 }
            }
            transition={{ duration: 0.38, ease: 'easeOut' }}
            className="relative"
          >
            <Icon
              className="w-[20px] h-[20px]"
              strokeWidth={active ? 2.2 : 1.75}
            />
            {tab.isCardio && cardioRunning && (
              <span
                aria-label="Cardio timer running"
                className="absolute -top-0.5 -right-1 w-1.5 h-1.5 rounded-full bg-accent"
              />
            )}
          </motion.div>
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
            className="relative flex flex-col items-center justify-center -mt-2.5 min-w-[64px] min-h-[56px]"
          >
            <motion.div
              whileTap={
                prefersReducedMotion ? undefined : { scale: 0.92 }
              }
              animate={
                prefersReducedMotion
                  ? undefined
                  : { y: workoutActive ? -2 : 0 }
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
                    prefersReducedMotion
                      ? false
                      : { scale: 0.88, opacity: 0 }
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
            <span
              className={`text-[10px] font-semibold tracking-tight mt-0.5 ${
                workoutActive ? 'text-accent' : 'text-muted'
              }`}
            >
              Workout
            </span>
          </Link>
        </div>

        {RIGHT_TABS.map(renderTab)}
      </nav>
    </div>
  );
}
