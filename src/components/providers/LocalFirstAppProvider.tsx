'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { AppDataProvider } from '@/components/providers/AppDataProvider';
import { PreferencesProvider } from '@/components/providers/PreferencesProvider';
import { QuickActionProvider } from '@/components/providers/QuickActionProvider';
import { AppShellSkeleton } from '@/components/shell/AppShellSkeleton';
import { BottomNav } from '@/components/shell/BottomNav';
import { OrientationGuard } from '@/components/shell/OrientationGuard';
import {
  readAppDataCache,
  writeAppDataCache,
  type CachedAppSession,
} from '@/lib/appDataCache';
import { groupSetLogsByExercise, type SetLogWithSession } from '@/lib/progressionQueries';
import { getLookbackIsoDate } from '@/lib/schedule';
import { createClient } from '@/lib/supabase/client';
import type {
  Exercise,
  FoodItem,
  Meal,
  MealIngredient,
  MealSchedule,
  NutritionLog,
  Profile,
  Split,
  SplitExercise,
  UserPreferences,
} from '@/types/database';

const NUTRITION_LOOKBACK_DAYS = 31;
const SET_LOG_LIMIT = 400;

const cachedSnapshotByUser = new Map<string, CachedAppSession | null>();

function subscribeNoop(): () => void {
  return () => {};
}

function getCachedSnapshotForUser(userId: string): CachedAppSession | null {
  if (typeof window === 'undefined') return null;
  if (!cachedSnapshotByUser.has(userId)) {
    cachedSnapshotByUser.set(userId, readAppDataCache(userId));
  }
  return cachedSnapshotByUser.get(userId) ?? null;
}

function getServerSnapshot(): CachedAppSession | null {
  return null;
}

export function LocalFirstAppProvider({
  userId,
  children,
}: {
  userId: string;
  children: React.ReactNode;
}) {
  const cachedSession = useSyncExternalStore(
    subscribeNoop,
    () => getCachedSnapshotForUser(userId),
    getServerSnapshot
  );

  const [freshSession, setFreshSession] = useState<CachedAppSession | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function fetchFreshSession() {
      const supabase = createClient();
      const lookbackDate = getLookbackIsoDate(NUTRITION_LOOKBACK_DAYS);

      const [
        profileRes,
        preferencesRes,
        splitsRes,
        splitExercisesRes,
        setLogsRes,
        foodRes,
        mealsRes,
        mealIngRes,
        mealSchedRes,
        nutritionRes,
      ] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', userId).maybeSingle<Profile>(),
        supabase
          .from('user_preferences')
          .select('*')
          .eq('user_id', userId)
          .maybeSingle<UserPreferences>(),
        supabase
          .from('splits')
          .select('*')
          .eq('user_id', userId)
          .eq('is_active', true)
          .order('sort_order', { ascending: true }),
        supabase
          .from('split_exercises')
          .select('*')
          .eq('user_id', userId)
          .order('sort_order', { ascending: true }),
        supabase
          .from('set_logs')
          .select('*, workout_logs(id, started_at)')
          .eq('user_id', userId)
          .order('logged_at', { ascending: false })
          .limit(SET_LOG_LIMIT),
        supabase
          .from('food_items')
          .select('*')
          .eq('user_id', userId)
          .eq('is_archived', false)
          .order('name', { ascending: true }),
        supabase
          .from('meals')
          .select('*')
          .eq('user_id', userId)
          .eq('is_archived', false)
          .order('created_at', { ascending: true }),
        supabase
          .from('meal_ingredients')
          .select('*')
          .eq('user_id', userId)
          .order('sort_order', { ascending: true }),
        supabase.from('meal_schedules').select('*').eq('user_id', userId),
        supabase
          .from('nutrition_logs')
          .select('*')
          .eq('user_id', userId)
          .gte('logged_date', lookbackDate)
          .order('logged_at', { ascending: false }),
      ]);

      if (cancelled) return;

      const splitExercises = (splitExercisesRes.data as SplitExercise[]) ?? [];
      const activeExerciseIds = Array.from(
        new Set(splitExercises.map((se) => se.exercise_id).filter(Boolean))
      );

      // Fetch only exercises referenced by active splits on boot; full seeded
      // library is deferred until Split Builder / Exercise Library is opened.
      let activeExercises: Exercise[] = [];
      if (activeExerciseIds.length > 0) {
        const { data: exData } = await supabase
          .from('exercises')
          .select('*')
          .in('id', activeExerciseIds);
        activeExercises = (exData as Exercise[]) ?? [];
      }

      if (cancelled) return;

      const nextSession: CachedAppSession = {
        profile: profileRes.data ?? null,
        preferences: preferencesRes.data ?? null,
        data: {
          userId,
          splits: (splitsRes.data as Split[]) ?? [],
          splitExercises,
          exercises: activeExercises,
          historyByExercise: groupSetLogsByExercise(
            (setLogsRes.data as SetLogWithSession[]) ?? []
          ),
          foodItems: (foodRes.data as FoodItem[]) ?? [],
          meals: (mealsRes.data as Meal[]) ?? [],
          mealIngredients: (mealIngRes.data as MealIngredient[]) ?? [],
          mealSchedules: (mealSchedRes.data as MealSchedule[]) ?? [],
          nutritionLogs: (nutritionRes.data as NutritionLog[]) ?? [],
        },
        cachedAt: Date.now(),
      };

      cachedSnapshotByUser.set(userId, nextSession);
      writeAppDataCache(userId, nextSession);
      setFreshSession(nextSession);
    }

    void fetchFreshSession();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const activeSession = freshSession ?? cachedSession;

  if (!activeSession) {
    return <AppShellSkeleton />;
  }

  return (
    <PreferencesProvider
      initialProfile={activeSession.profile}
      initialPreferences={activeSession.preferences}
    >
      <AppDataProvider initialData={activeSession.data} freshData={freshSession?.data ?? null}>
        <QuickActionProvider>
          {children}
          <BottomNav />
          <OrientationGuard />
        </QuickActionProvider>
      </AppDataProvider>
    </PreferencesProvider>
  );
}
