'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUp,
  Dumbbell,
  Flame,
  Home,
  Layers,
  Plus,
  Settings,
  Utensils,
  Zap,
} from 'lucide-react';
import { useQuickActions } from '@/components/providers/QuickActionProvider';

const LEFT_TABS = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/workout', label: 'Workout', icon: Dumbbell },
] as const;

const RIGHT_TABS = [
  { href: '/nutrition', label: 'Nutrition', icon: Utensils },
  { href: '/settings', label: 'Settings', icon: Settings },
] as const;

export function BottomNav() {
  const pathname = usePathname();
  const { openLogMacros, openLogUnscheduled, openCreateSplit } = useQuickActions();
  const [menuOpen, setMenuOpen] = useState(false);

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const quickActions = [
    {
      id: 'log-macros',
      label: 'Log Macros',
      onClick: () => {
        setMenuOpen(false);
        openLogMacros();
      },
      icon: Flame,
      toneClass: 'bg-danger/12 text-danger border-danger/25',
    },
    {
      id: 'unscheduled-exercise',
      label: 'Unscheduled Set',
      onClick: () => {
        setMenuOpen(false);
        openLogUnscheduled();
      },
      icon: Zap,
      toneClass: 'bg-accent-tint text-accent border-accent/25',
    },
    {
      id: 'create-split',
      label: 'New Split',
      onClick: () => {
        setMenuOpen(false);
        openCreateSplit();
      },
      icon: Layers,
      toneClass: 'bg-secondary/12 text-secondary border-secondary/25',
    },
  ] as const;

  return (
    <>
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            key="fab-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setMenuOpen(false)}
            className="fixed inset-0 z-40 bg-[var(--bg-overlay)] backdrop-blur-sm"
          />
        )}
      </AnimatePresence>

      <div className="fixed inset-x-0 bottom-0 z-50 bg-[var(--bg-nav)] backdrop-blur-md border-t border-line pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto max-w-lg relative">
          <AnimatePresence>
            {menuOpen && (
              <motion.div
                key="fab-menu"
                initial={{ opacity: 0, y: 16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className="absolute bottom-full inset-x-0 mb-3 px-4 flex flex-col items-center gap-2"
              >
                {quickActions.map((action, idx) => {
                  const Icon = action.icon;
                  return (
                    <motion.button
                      key={action.id}
                      type="button"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 8 }}
                      transition={{
                        type: 'spring',
                        stiffness: 440,
                        damping: 28,
                        delay: (quickActions.length - 1 - idx) * 0.03,
                      }}
                      onClick={action.onClick}
                      className="w-full max-w-[290px] min-h-12 flex items-center justify-between gap-3 px-4 py-2 rounded-2xl bg-surface border border-line-strong [box-shadow:var(--shadow-nav)] active:scale-[0.98] transition-transform hover:border-accent/40"
                    >
                      <span className="flex items-center gap-3">
                        <span
                          className={`w-8 h-8 rounded-xl border flex items-center justify-center ${action.toneClass}`}
                        >
                          <Icon className="w-4 h-4" />
                        </span>
                        <span className="text-[14px] font-medium text-ink tracking-tight">
                          {action.label}
                        </span>
                      </span>
                    </motion.button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>

          <nav
            aria-label="Primary Navigation"
            className="grid grid-cols-[1fr_1fr_auto_1fr_1fr] items-center h-[58px] px-1"
          >
            {LEFT_TABS.map((tab) => {
              const active = isActive(tab.href);
              const Icon = tab.icon;
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  prefetch={true}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setMenuOpen(false)}
                  className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] min-w-[48px] transition-colors ${
                    active ? 'text-accent' : 'text-muted hover:text-ink'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 inset-x-4 h-[2px] rounded-full bg-accent"
                    />
                  )}
                  <Icon
                    className="w-5 h-5"
                    strokeWidth={active ? 2.25 : 1.75}
                    fill={active ? 'currentColor' : 'none'}
                    fillOpacity={active ? 0.18 : 0}
                  />
                  <span
                    className={`text-[11px] leading-none ${
                      active ? 'font-semibold' : 'font-medium'
                    }`}
                  >
                    {tab.label}
                  </span>
                </Link>
              );
            })}

            <div className="px-4 flex items-center justify-center">
              <motion.button
                type="button"
                aria-label={menuOpen ? 'Close quick actions' : 'Quick actions'}
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((prev) => !prev)}
                whileTap={{ scale: 0.95 }}
                className={`relative w-12 h-12 rounded-full border flex items-center justify-center focus:outline-none transition-colors duration-200 ${
                  menuOpen
                    ? 'bg-elevated border-accent text-accent'
                    : 'bg-accent border-accent text-on-accent [box-shadow:var(--shadow-card)]'
                }`}
              >
                <motion.span
                  animate={{
                    rotate: menuOpen ? 180 : 0,
                    opacity: menuOpen ? 0 : 1,
                    scale: menuOpen ? 0.5 : 1,
                  }}
                  transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                  className="absolute flex items-center justify-center"
                >
                  <Plus className="w-5 h-5" strokeWidth={2.4} />
                </motion.span>
                <motion.span
                  animate={{
                    rotate: menuOpen ? 0 : -180,
                    opacity: menuOpen ? 1 : 0,
                    scale: menuOpen ? 1 : 0.5,
                  }}
                  transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                  className="absolute flex items-center justify-center"
                >
                  <ArrowUp className="w-5 h-5" strokeWidth={2.4} />
                </motion.span>
              </motion.button>
            </div>

            {RIGHT_TABS.map((tab) => {
              const active = isActive(tab.href);
              const Icon = tab.icon;
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  prefetch={true}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setMenuOpen(false)}
                  className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] min-w-[48px] transition-colors ${
                    active ? 'text-accent' : 'text-muted hover:text-ink'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 inset-x-4 h-[2px] rounded-full bg-accent"
                    />
                  )}
                  <Icon
                    className="w-5 h-5"
                    strokeWidth={active ? 2.25 : 1.75}
                    fill={active ? 'currentColor' : 'none'}
                    fillOpacity={active ? 0.18 : 0}
                  />
                  <span
                    className={`text-[11px] leading-none ${
                      active ? 'font-semibold' : 'font-medium'
                    }`}
                  >
                    {tab.label}
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>
      </div>
    </>
  );
}
