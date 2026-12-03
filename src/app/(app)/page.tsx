import { Suspense } from 'react';
import { createClient } from '@/lib/supabase/server';
import { requireAuthenticatedContext } from '@/lib/session-data';
import { groupSetLogsByExercise, type SetLogWithSession } from '@/lib/progressionQueries';
import { HomeView } from '@/components/home/HomeView';
import type { NutritionLog, SetLog, Split, SplitExercise, WorkoutLog } from '@/types/database';

async function HomeContent() {
  const { userId } = await requireAuthenticatedContext();
  const supabase = await createClient();
  const todayStr = new Date().toISOString().slice(0, 10);

  const [splitsRes, splitExercisesRes, workoutsRes, setsRes, allSetsRes, nutritionRes] =
    await Promise.all([
      supabase
        .from('splits')
        .select('*')
        .eq('user_id', userId)
        .eq('is_active', true)
        .order('sort_order', { ascending: true }),
      supabase
        .from('split_exercises')
        .select('*, exercises(name)')
        .eq('user_id', userId)
        .order('sort_order', { ascending: true }),
      supabase
        .from('workout_logs')
        .select('*')
        .eq('user_id', userId)
        .order('started_at', { ascending: false })
        .limit(5),
      supabase
        .from('set_logs')
        .select('*, exercises(name)')
        .eq('user_id', userId)
        .order('logged_at', { ascending: false })
        .limit(5),
      supabase
        .from('set_logs')
        .select('*, workout_logs(id, started_at)')
        .eq('user_id', userId)
        .order('logged_at', { ascending: false })
        .limit(400),
      supabase
        .from('nutrition_logs')
        .select('*')
        .eq('user_id', userId)
        .eq('logged_date', todayStr)
        .order('logged_at', { ascending: false }),
    ]);

  const splitExercises = (splitExercisesRes.data ?? []).map((row) => {
    const typed = row as SplitExercise & { exercises?: { name?: string } | null };
    return {
      ...typed,
      exercise_name: typed.exercises?.name ?? 'Exercise',
    };
  });

  const recentSets = (setsRes.data ?? []).map((row) => {
    const typed = row as SetLog & { exercises?: { name?: string } | null };
    return {
      ...typed,
      exercise_name: typed.exercises?.name ?? 'Exercise',
    };
  });

  const historyByExercise = groupSetLogsByExercise(
    (allSetsRes.data as SetLogWithSession[]) ?? []
  );

  return (
    <HomeView
      splits={(splitsRes.data as Split[]) ?? []}
      splitExercises={splitExercises}
      historyByExercise={historyByExercise}
      recentWorkouts={(workoutsRes.data as WorkoutLog[]) ?? []}
      recentSets={recentSets}
      todayNutrition={(nutritionRes.data as NutritionLog[]) ?? []}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="min-h-[100dvh] bg-[#0A0A0C]" />}>
      <HomeContent />
    </Suspense>
  );
}
