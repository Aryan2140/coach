'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Activity,
  Dumbbell,
  Home,
  Settings,
  Utensils,
} from 'lucide-react';

interface NavTab {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  animated?: boolean;
}

const LEFT_TABS: NavTab[] = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/cardio', label: 'Cardio', icon: Activity, animated: true },
];

const RIGHT_TABS: NavTab[] = [
  { href: '/nutrition', label: 'Nutrition', icon: Utensils },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export function BottomNav() {
  const pathname = usePathname();
  const prefersReducedMotion = useReducedMotion();

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const workoutActive = isActive('/workout');

  const renderTab = (tab: NavTab) => {
    const active = isActive(tab.href);
    const Icon = tab.icon;
    const tapProps =
      tab.animated && !prefersReducedMotion
        ? {
            whileTap: { scale: 0.9 },
            transition: { type: 'spring' as const, stiffness: 450, damping: 26 },
          }
        : {};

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
          {...tapProps}
          className="flex flex-col items-center justify-center gap-0.5"
        >
          <Icon className="w-[20px] h-[20px]" strokeWidth={active ? 2.2 : 1.75} />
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
            className="flex flex-col items-center justify-center -mt-2.5 min-w-[64px] min-h-[56px]"
          >
            <motion.div
              whileTap={prefersReducedMotion ? undefined : { scale: 0.92 }}
              animate={
                prefersReducedMotion
                  ? undefined
                  : { scale: workoutActive ? 1.04 : 1 }
              }
              transition={{ type: 'spring', stiffness: 420, damping: 24 }}
              className={`w-16 h-16 rounded-full bg-accent text-on-accent flex items-center justify-center shadow-lg border-4 border-[var(--bg-canvas)] transition-shadow ${
                workoutActive ? 'ring-2 ring-accent/40' : ''
              }`}
            >
              <Dumbbell className="w-7 h-7" strokeWidth={2.2} />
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
