'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';
import { MotionConfig } from 'framer-motion';
import { updateCachedUserPreferences } from '@/lib/appDataCache';
import {
  isMigrationSchemaError,
  normalizeUserPreferencesRow,
} from '@/lib/appSessionLoader';
import { createClient } from '@/lib/supabase/client';
import {
  DEFAULT_COLOR_MODE,
  DEFAULT_THEME,
  getThemeDefinition,
  getThemeMetaColor,
  isValidColorMode,
  normalizeThemeId,
  resolveColorMode,
} from '@/lib/themes';
import type { ColorMode, Profile, ThemeId, UserPreferences } from '@/types/database';

function subscribeSystemDark(callback: () => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return () => {};
  }
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  if (typeof mq.addEventListener === 'function') {
    mq.addEventListener('change', callback);
    return () => mq.removeEventListener('change', callback);
  }
  mq.addListener(callback);
  return () => mq.removeListener(callback);
}

function getSystemDarkSnapshot(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function getSystemDarkServerSnapshot(): boolean {
  return false;
}

interface PreferencesContextValue {
  profile: Profile | null;
  preferences: UserPreferences;
  colorMode: ColorMode;
  resolvedColorMode: 'light' | 'dark';
  isSaving: boolean;
  saveError: string | null;
  sessionMode: 'regular' | 'short';
  setSessionMode: (mode: 'regular' | 'short') => void;
  activeSplitOverrideId: string | null;
  setActiveSplitOverrideId: (splitId: string | null) => void;
  activeWorkoutLogId: string | null;
  setActiveWorkoutLogId: (workoutLogId: string | null) => void;
  updatePreferences: (patch: Partial<UserPreferences>) => Promise<void>;
  setColorMode: (mode: ColorMode) => Promise<void>;
  updateDisplayName: (nextName: string) => Promise<boolean>;
  toggleMassUnit: (unit: 'kg' | 'lbs') => Promise<void>;
  toggleEnergyUnit: (unit: 'kcal' | 'kj') => Promise<void>;
}

const FALLBACK_PREFERENCES: UserPreferences = {
  user_id: '',
  theme: DEFAULT_THEME,
  color_mode: DEFAULT_COLOR_MODE,
  show_kg: true,
  show_lbs: false,
  primary_mass_unit: 'kg',
  weight_mode: 'mass',
  exercise_weight_modes: {},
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

function normalizeInitialPreferences(
  initial: UserPreferences | null
): UserPreferences {
  const normalized = normalizeUserPreferencesRow(initial, initial?.user_id ?? '');
  if (!normalized) {
    return FALLBACK_PREFERENCES;
  }
  return {
    ...FALLBACK_PREFERENCES,
    ...normalized,
    theme: normalizeThemeId(normalized.theme),
    color_mode: isValidColorMode(normalized.color_mode)
      ? normalized.color_mode
      : DEFAULT_COLOR_MODE,
  };
}

export function PreferencesProvider({
  initialProfile,
  initialPreferences,
  freshProfile = null,
  freshPreferences = null,
  children,
}: {
  initialProfile: Profile | null;
  initialPreferences: UserPreferences | null;
  freshProfile?: Profile | null;
  freshPreferences?: UserPreferences | null;
  children: React.ReactNode;
}) {
  const [profile, setProfile] = useState<Profile | null>(initialProfile);
  const [preferences, setPreferences] = useState<UserPreferences>(() =>
    normalizeInitialPreferences(initialPreferences)
  );
  const [appliedFreshProfile, setAppliedFreshProfile] = useState<Profile | null>(null);
  const [appliedFreshPrefs, setAppliedFreshPrefs] = useState<UserPreferences | null>(null);
  const [hasLocalPrefEdit, setHasLocalPrefEdit] = useState(false);
  const [hasLocalProfileEdit, setHasLocalProfileEdit] = useState(false);

  if (freshProfile && appliedFreshProfile !== freshProfile) {
    setAppliedFreshProfile(freshProfile);
    if (!hasLocalProfileEdit) {
      setProfile(freshProfile);
    }
  }

  if (freshPreferences && appliedFreshPrefs !== freshPreferences) {
    setAppliedFreshPrefs(freshPreferences);
    if (!hasLocalPrefEdit) {
      setPreferences(normalizeInitialPreferences(freshPreferences));
    }
  }

  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [sessionMode, setSessionMode] = useState<'regular' | 'short'>('regular');
  const [activeSplitOverrideId, setActiveSplitOverrideId] = useState<string | null>(null);
  const [activeWorkoutLogId, setActiveWorkoutLogId] = useState<string | null>(null);

  const prefersDark = useSyncExternalStore(
    subscribeSystemDark,
    getSystemDarkSnapshot,
    getSystemDarkServerSnapshot
  );

  const activeTheme: ThemeId = normalizeThemeId(preferences.theme);
  const colorMode: ColorMode = isValidColorMode(preferences.color_mode)
    ? preferences.color_mode
    : DEFAULT_COLOR_MODE;
  const resolvedColorMode = resolveColorMode(colorMode, prefersDark);

  useEffect(() => {
    const def = getThemeDefinition(activeTheme);
    document.documentElement.dataset.theme = def.id;
    document.documentElement.dataset.colorMode = resolvedColorMode;
    try {
      localStorage.setItem('coach_theme', def.id);
      if (colorMode === 'system') {
        localStorage.removeItem('coach_color_mode');
      } else {
        localStorage.setItem('coach_color_mode', colorMode);
      }
    } catch {
      // Ignore storage quota errors
    }

    const metaTags = document.querySelectorAll('meta[name="theme-color"]');
    metaTags.forEach((tag) => {
      const media = tag.getAttribute('media') ?? '';
      if (def.mode === 'adaptive' && colorMode === 'system') {
        if (media.includes('dark') && def.darkThemeColor) {
          tag.setAttribute('content', def.darkThemeColor);
        } else {
          tag.setAttribute('content', def.themeColor);
        }
      } else {
        tag.setAttribute('content', getThemeMetaColor(def, resolvedColorMode));
      }
    });
  }, [activeTheme, colorMode, resolvedColorMode]);

  const updatePreferences = useCallback(
    async (patch: Partial<UserPreferences>) => {
      setSaveError(null);
      setHasLocalPrefEdit(true);

      const normalizedPatch: Partial<UserPreferences> = {
        ...patch,
        ...(patch.theme !== undefined ? { theme: normalizeThemeId(patch.theme) } : {}),
        ...(patch.color_mode !== undefined
          ? {
              color_mode: isValidColorMode(patch.color_mode)
                ? patch.color_mode
                : DEFAULT_COLOR_MODE,
            }
          : {}),
      };

      const nextPreferences: UserPreferences = {
        ...preferences,
        ...normalizedPatch,
      };
      setPreferences(nextPreferences);

      const userId =
        normalizedPatch.user_id || preferences.user_id || initialPreferences?.user_id;
      if (userId) {
        updateCachedUserPreferences(userId, profile, nextPreferences);
      }
      if (!userId) return;

      setIsSaving(true);
      try {
        const supabase = createClient();
        const { error } = await supabase
          .from('user_preferences')
          .update(normalizedPatch)
          .eq('user_id', userId);

        if (error) {
          if (isMigrationSchemaError(error)) {
            const fallbackPatch: Record<string, unknown> = { ...normalizedPatch };
            delete fallbackPatch.color_mode;
            if (fallbackPatch.theme === 'stone') {
              delete fallbackPatch.theme;
            }
            if (Object.keys(fallbackPatch).length > 0) {
              const { error: retryErr } = await supabase
                .from('user_preferences')
                .update(fallbackPatch)
                .eq('user_id', userId);
              if (retryErr && !isMigrationSchemaError(retryErr)) {
                setSaveError(retryErr.message);
              }
            }
          } else {
            setSaveError(error.message);
          }
        }
      } catch (err) {
        setSaveError(err instanceof Error ? err.message : 'Failed to save preferences.');
      } finally {
        setIsSaving(false);
      }
    },
    [initialPreferences?.user_id, preferences, profile]
  );

  const setColorMode = useCallback(
    async (mode: ColorMode) => {
      await updatePreferences(
        activeTheme !== 'stone' ? { theme: 'stone', color_mode: mode } : { color_mode: mode }
      );
    },
    [activeTheme, updatePreferences]
  );

  const updateDisplayName = useCallback(
    async (nextName: string): Promise<boolean> => {
      if (!profile?.id) return false;
      const cleanName = nextName.trim() || profile.username;
      setSaveError(null);
      setHasLocalProfileEdit(true);
      const nextProfile: Profile = { ...profile, display_name: cleanName };
      setProfile(nextProfile);
      if (preferences.user_id) {
        updateCachedUserPreferences(preferences.user_id, nextProfile, preferences);
      }
      setIsSaving(true);
      try {
        const supabase = createClient();
        const { error } = await supabase
          .from('profiles')
          .update({ display_name: cleanName })
          .eq('id', profile.id);
        if (error) {
          setSaveError(error.message);
          return false;
        }
        return true;
      } catch (err) {
        setSaveError(err instanceof Error ? err.message : 'Failed to update profile.');
        return false;
      } finally {
        setIsSaving(false);
      }
    },
    [preferences, profile]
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
      profile,
      preferences,
      colorMode,
      resolvedColorMode,
      isSaving,
      saveError,
      sessionMode,
      setSessionMode,
      activeSplitOverrideId,
      setActiveSplitOverrideId,
      activeWorkoutLogId,
      setActiveWorkoutLogId,
      updatePreferences,
      setColorMode,
      updateDisplayName,
      toggleMassUnit,
      toggleEnergyUnit,
    }),
    [
      profile,
      preferences,
      colorMode,
      resolvedColorMode,
      isSaving,
      saveError,
      sessionMode,
      activeSplitOverrideId,
      activeWorkoutLogId,
      updatePreferences,
      setColorMode,
      updateDisplayName,
      toggleMassUnit,
      toggleEnergyUnit,
    ]
  );

  return (
    <MotionConfig reducedMotion="user">
      <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>
    </MotionConfig>
  );
}

export function useOptionalPreferences() {
  return useContext(PreferencesContext);
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error('usePreferences must be used within PreferencesProvider');
  }
  return ctx;
}
