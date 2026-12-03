'use client';

import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { Profile, UserPreferences } from '@/types/database';

interface PreferencesContextValue {
  profile: Profile | null;
  preferences: UserPreferences;
  isSaving: boolean;
  saveError: string | null;
  sessionMode: 'regular' | 'short';
  setSessionMode: (mode: 'regular' | 'short') => void;
  activeSplitOverrideId: string | null;
  setActiveSplitOverrideId: (splitId: string | null) => void;
  activeWorkoutLogId: string | null;
  setActiveWorkoutLogId: (workoutLogId: string | null) => void;
  updatePreferences: (patch: Partial<UserPreferences>) => Promise<void>;
  toggleMassUnit: (unit: 'kg' | 'lbs') => Promise<void>;
  toggleEnergyUnit: (unit: 'kcal' | 'kj') => Promise<void>;
}

const FALLBACK_PREFERENCES: UserPreferences = {
  user_id: '',
  show_kg: true,
  show_lbs: false,
  primary_mass_unit: 'kg',
  show_kcal: true,
  show_kj: false,
  primary_energy_unit: 'kcal',
  nutrition_mode: 'overall_macros',
  daily_energy_target_kcal: 2400,
  daily_protein_target_g: 180,
  daily_carbs_target_g: 250,
  daily_fat_target_g: 70,
  custom_nutrients: [],
  macro_schedule: {
    profiles: [],
    weekday_profile_ids: {},
    date_profile_ids: {},
  },
  created_at: '',
  updated_at: '',
};

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

export function PreferencesProvider({
  initialProfile,
  initialPreferences,
  children,
}: {
  initialProfile: Profile | null;
  initialPreferences: UserPreferences | null;
  children: React.ReactNode;
}) {
  const [preferences, setPreferences] = useState<UserPreferences>(
    initialPreferences ?? FALLBACK_PREFERENCES
  );
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [sessionMode, setSessionMode] = useState<'regular' | 'short'>('regular');
  const [activeSplitOverrideId, setActiveSplitOverrideId] = useState<string | null>(null);
  const [activeWorkoutLogId, setActiveWorkoutLogId] = useState<string | null>(null);

  const updatePreferences = useCallback(
    async (patch: Partial<UserPreferences>) => {
      setSaveError(null);
      setPreferences((prev) => ({ ...prev, ...patch }));

      if (!initialPreferences?.user_id && !preferences.user_id) return;

      const userId = patch.user_id || preferences.user_id || initialPreferences?.user_id;
      if (!userId) return;

      setIsSaving(true);
      try {
        const supabase = createClient();
        const { error } = await supabase
          .from('user_preferences')
          .update(patch)
          .eq('user_id', userId);

        if (error) {
          setSaveError(error.message);
        }
      } catch (err) {
        setSaveError(err instanceof Error ? err.message : 'Failed to save preferences.');
      } finally {
        setIsSaving(false);
      }
    },
    [initialPreferences?.user_id, preferences.user_id]
  );

  const toggleMassUnit = useCallback(
    async (unit: 'kg' | 'lbs') => {
      const nextKg = unit === 'kg' ? !preferences.show_kg : preferences.show_kg;
      const nextLbs = unit === 'lbs' ? !preferences.show_lbs : preferences.show_lbs;

      const finalKg = !nextKg && !nextLbs ? unit !== 'kg' : nextKg;
      const finalLbs = !nextKg && !nextLbs ? unit !== 'lbs' : nextLbs;
      const primary_mass_unit: 'kg' | 'lbs' =
        finalKg && !finalLbs
          ? 'kg'
          : !finalKg && finalLbs
          ? 'lbs'
          : preferences.primary_mass_unit;

      await updatePreferences({
        show_kg: finalKg,
        show_lbs: finalLbs,
        primary_mass_unit,
      });
    },
    [preferences.primary_mass_unit, preferences.show_kg, preferences.show_lbs, updatePreferences]
  );

  const toggleEnergyUnit = useCallback(
    async (unit: 'kcal' | 'kj') => {
      const nextKcal = unit === 'kcal' ? !preferences.show_kcal : preferences.show_kcal;
      const nextKj = unit === 'kj' ? !preferences.show_kj : preferences.show_kj;

      const finalKcal = !nextKcal && !nextKj ? unit !== 'kcal' : nextKcal;
      const finalKj = !nextKcal && !nextKj ? unit !== 'kj' : nextKj;
      const primary_energy_unit: 'kcal' | 'kj' =
        finalKcal && !finalKj
          ? 'kcal'
          : !finalKcal && finalKj
          ? 'kj'
          : preferences.primary_energy_unit;

      await updatePreferences({
        show_kcal: finalKcal,
        show_kj: finalKj,
        primary_energy_unit,
      });
    },
    [preferences.primary_energy_unit, preferences.show_kcal, preferences.show_kj, updatePreferences]
  );

  const value = useMemo(
    () => ({
      profile: initialProfile,
      preferences,
      isSaving,
      saveError,
      sessionMode,
      setSessionMode,
      activeSplitOverrideId,
      setActiveSplitOverrideId,
      activeWorkoutLogId,
      setActiveWorkoutLogId,
      updatePreferences,
      toggleMassUnit,
      toggleEnergyUnit,
    }),
    [
      initialProfile,
      preferences,
      isSaving,
      saveError,
      sessionMode,
      activeSplitOverrideId,
      activeWorkoutLogId,
      updatePreferences,
      toggleMassUnit,
      toggleEnergyUnit,
    ]
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error('usePreferences must be used within PreferencesProvider');
  }
  return ctx;
}
