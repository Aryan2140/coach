'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import dynamic from 'next/dynamic';
import { usePreferences } from '@/components/providers/PreferencesProvider';

const QuickCreateSplitSheet = dynamic(
  () =>
    import('@/components/quick-actions/QuickCreateSplitSheet').then(
      (m) => m.QuickCreateSplitSheet
    ),
  { ssr: false }
);
const QuickNutritionSheet = dynamic(
  () =>
    import('@/components/quick-actions/QuickNutritionSheet').then(
      (m) => m.QuickNutritionSheet
    ),
  { ssr: false }
);
const QuickUnscheduledExerciseSheet = dynamic(
  () =>
    import('@/components/quick-actions/QuickUnscheduledExerciseSheet').then(
      (m) => m.QuickUnscheduledExerciseSheet
    ),
  { ssr: false }
);

type SheetKind = 'none' | 'log_macros' | 'log_unscheduled' | 'create_split';

interface QuickActionContextValue {
  openLogMacros: () => void;
  openLogUnscheduled: () => void;
  openCreateSplit: () => void;
}

const QuickActionContext = createContext<QuickActionContextValue | null>(null);

export function QuickActionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { preferences } = usePreferences();
  const [activeSheet, setActiveSheet] = useState<SheetKind>('none');
  const [openNonce, setOpenNonce] = useState(0);

  const closeSheet = useCallback(() => setActiveSheet('none'), []);

  const openLogMacros = useCallback(() => {
    setOpenNonce((n) => n + 1);
    setActiveSheet('log_macros');
  }, []);

  const openLogUnscheduled = useCallback(() => {
    setOpenNonce((n) => n + 1);
    setActiveSheet('log_unscheduled');
  }, []);

  const openCreateSplit = useCallback(() => {
    setOpenNonce((n) => n + 1);
    setActiveSheet('create_split');
  }, []);

  // Support PWA Home Screen shortcut `/nutrition?action=log` without requiring Suspense
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('action') !== 'log') return;
    url.searchParams.delete('action');
    const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState(window.history.state, '', cleanUrl);
    const timer = window.setTimeout(() => {
      openLogMacros();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [openLogMacros]);

  const value = useMemo(
    () => ({ openLogMacros, openLogUnscheduled, openCreateSplit }),
    [openLogMacros, openLogUnscheduled, openCreateSplit]
  );

  return (
    <QuickActionContext.Provider value={value}>
      {children}

      {activeSheet === 'log_macros' && (
        <QuickNutritionSheet
          isOpen
          openNonce={openNonce}
          defaultTab={
            preferences.nutrition_mode === 'meal_plan' ? 'saved' : 'custom'
          }
          onClose={closeSheet}
        />
      )}

      {activeSheet === 'log_unscheduled' && (
        <QuickUnscheduledExerciseSheet
          isOpen
          openNonce={openNonce}
          onClose={closeSheet}
        />
      )}

      {activeSheet === 'create_split' && (
        <QuickCreateSplitSheet isOpen onClose={closeSheet} />
      )}
    </QuickActionContext.Provider>
  );
}

export function useQuickActions(): QuickActionContextValue {
  const ctx = useContext(QuickActionContext);
  if (!ctx) {
    throw new Error('useQuickActions must be used inside QuickActionProvider');
  }
  return ctx;
}
