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
      label: 'Log Custom Meal / Macros',
      onClick: () => {
        setMenuOpen(false);
        openLogMacros();
      },
      icon: Flame,
      accent: '#FF5A5F',
      badgeBg: 'bg-[#FF5A5F]/15 text-[#FF5A5F] border-[#FF5A5F]/30',
    },
    {
      id: 'unscheduled-exercise',
      label: 'Log Unscheduled Exercise',
      onClick: () => {
        setMenuOpen(false);
        openLogUnscheduled();
      },
      icon: Zap,
      accent: '#00E5FF',
      badgeBg: 'bg-[#00E5FF]/15 text-[#00E5FF] border-[#00E5FF]/30',
    },
    {
      id: 'create-split',
      label: 'Create New Split',
      onClick: () => {
        setMenuOpen(false);
        openCreateSplit();
      },
      icon: Layers,
      accent: '#9D6BFF',
      badgeBg: 'bg-[#9D6BFF]/15 text-[#9D6BFF] border-[#9D6BFF]/30',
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
            transition={{ duration: 0.18 }}
            onClick={() => setMenuOpen(false)}
            className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm"
          />
        )}
      </AnimatePresence>

      <div className="fixed inset-x-0 bottom-0 z-50 pointer-events-none">
        <div className="mx-auto max-w-lg px-3 pb-[max(env(safe-area-inset-bottom),0.55rem)] relative">
          <AnimatePresence>
            {menuOpen && (
              <motion.div
                key="fab-menu"
                initial={{ opacity: 0, y: 20, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 16, scale: 0.94 }}
                transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                className="pointer-events-auto mb-3.5 flex flex-col items-center gap-2"
              >
                {quickActions.map((action, idx) => {
                  const Icon = action.icon;
                  return (
                    <motion.button
                      key={action.id}
                      type="button"
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 10 }}
                      transition={{
                        type: 'spring',
                        stiffness: 440,
                        damping: 28,
                        delay: (quickActions.length - 1 - idx) * 0.035,
                      }}
                      onClick={action.onClick}
                      className="w-full max-w-[300px] flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-[#141418]/95 border border-white/[0.10] shadow-[0_12px_36px_rgba(0,0,0,0.65)] active:scale-[0.98] transition-transform hover:border-white/20"
                    >
                      <span className="flex items-center gap-3">
                        <span
                          className={`w-8 h-8 rounded-xl border flex items-center justify-center ${action.badgeBg}`}
                        >
                          <Icon className="w-4 h-4" />
                        </span>
                        <span className="text-[14px] font-medium text-[#F5F5F7] tracking-tight">
                          {action.label}
                        </span>
                      </span>
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: action.accent }}
                      />
                    </motion.button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>

          <nav
            aria-label="Primary Navigation"
            className="pointer-events-auto relative grid grid-cols-5 items-center h-[60px] landscape:h-[50px] rounded-[22px] bg-[#141418]/92 backdrop-blur-xl border border-white/[0.09] shadow-[0_14px_40px_rgba(0,0,0,0.75)] px-1.5"
          >
            {LEFT_TABS.map((tab) => {
              const active = isActive(tab.href);
              const Icon = tab.icon;
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  prefetch={true}
                  onClick={() => setMenuOpen(false)}
                  className={`flex flex-col items-center justify-center gap-0.5 h-11 landscape:h-9 rounded-2xl transition-colors ${
                    active ? 'text-[#00E5FF]' : 'text-[#8E8E98] hover:text-[#F5F5F7]'
                  }`}
                >
                  <Icon className="w-5 h-5 landscape:w-4 landscape:h-4" strokeWidth={active ? 2.25 : 1.75} />
                  <span className="text-[10px] landscape:text-[9px] font-medium tracking-wide">
                    {tab.label}
                  </span>
                </Link>
              );
            })}

            <div className="flex items-center justify-center">
              <motion.button
                type="button"
                aria-label={menuOpen ? 'Close quick actions' : 'Open quick actions'}
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((prev) => !prev)}
                whileTap={{ scale: 0.92 }}
                animate={{
                  backgroundColor: menuOpen ? '#1C1C22' : '#00E5FF',
                  borderColor: menuOpen ? 'rgba(0, 229, 255, 0.55)' : 'rgba(0, 229, 255, 0.9)',
                }}
                transition={{ duration: 0.2 }}
                className="relative -mt-5 w-14 h-14 landscape:-mt-3.5 landscape:w-11 landscape:h-11 rounded-full border flex items-center justify-center shadow-[0_8px_24px_rgba(0,229,255,0.28)] focus:outline-none"
              >
                <motion.span
                  animate={{
                    rotate: menuOpen ? 180 : 0,
                    opacity: menuOpen ? 0 : 1,
                    scale: menuOpen ? 0.5 : 1,
                  }}
                  transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                  className="absolute flex items-center justify-center text-[#0A0A0C]"
                >
                  <Plus className="w-6 h-6 landscape:w-5 landscape:h-5" strokeWidth={2.5} />
                </motion.span>
                <motion.span
                  animate={{
                    rotate: menuOpen ? 0 : -180,
                    opacity: menuOpen ? 1 : 0,
                    scale: menuOpen ? 1 : 0.5,
                  }}
                  transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                  className="absolute flex items-center justify-center text-[#00E5FF]"
                >
                  <ArrowUp className="w-6 h-6 landscape:w-5 landscape:h-5" strokeWidth={2.5} />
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
                  onClick={() => setMenuOpen(false)}
                  className={`flex flex-col items-center justify-center gap-0.5 h-11 landscape:h-9 rounded-2xl transition-colors ${
                    active ? 'text-[#00E5FF]' : 'text-[#8E8E98] hover:text-[#F5F5F7]'
                  }`}
                >
                  <Icon className="w-5 h-5 landscape:w-4 landscape:h-4" strokeWidth={active ? 2.25 : 1.75} />
                  <span className="text-[10px] landscape:text-[9px] font-medium tracking-wide">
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
