'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { QuickCreateSplitSheet } from '@/components/quick-actions/QuickCreateSplitSheet';
import { QuickNutritionSheet } from '@/components/quick-actions/QuickNutritionSheet';
import { QuickUnscheduledExerciseSheet } from '@/components/quick-actions/QuickUnscheduledExerciseSheet';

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

  const value = useMemo(
    () => ({ openLogMacros, openLogUnscheduled, openCreateSplit }),
    [openLogMacros, openLogUnscheduled, openCreateSplit]
  );

  return (
    <QuickActionContext.Provider value={value}>
      {children}

      <QuickNutritionSheet
        isOpen={activeSheet === 'log_macros'}
        openNonce={openNonce}
        defaultTab={
          preferences.nutrition_mode === 'meal_plan' ? 'saved' : 'custom'
        }
        onClose={closeSheet}
      />

      <QuickUnscheduledExerciseSheet
        isOpen={activeSheet === 'log_unscheduled'}
        openNonce={openNonce}
        onClose={closeSheet}
      />

      <QuickCreateSplitSheet
        isOpen={activeSheet === 'create_split'}
        onClose={closeSheet}
      />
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
