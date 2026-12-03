import { Suspense } from 'react';
import { createClient } from '@/lib/supabase/server';
import { requireAuthenticatedContext } from '@/lib/session-data';
import { groupSetLogsByExercise, type SetLogWithSession } from '@/lib/progressionQueries';
import { WorkoutView } from '@/components/workout/WorkoutView';
import type { Exercise, Split, SplitExercise } from '@/types/database';

async function WorkoutContent() {
  const { userId } = await requireAuthenticatedContext();
  const supabase = await createClient();

  const [splitsRes, splitExercisesRes, exercisesRes, setLogsRes] = await Promise.all([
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
      .from('exercises')
      .select('*')
      .order('primary_muscle', { ascending: true })
      .order('name', { ascending: true }),
    supabase
      .from('set_logs')
      .select('*, workout_logs(id, started_at)')
      .eq('user_id', userId)
      .order('logged_at', { ascending: false })
      .limit(400),
  ]);

  const historyByExercise = groupSetLogsByExercise(
    (setLogsRes.data as SetLogWithSession[]) ?? []
  );

  return (
    <WorkoutView
      initialSplits={(splitsRes.data as Split[]) ?? []}
      initialSplitExercises={(splitExercisesRes.data as SplitExercise[]) ?? []}
      initialExercises={(exercisesRes.data as Exercise[]) ?? []}
      historyByExercise={historyByExercise}
    />
  );
}

export default function WorkoutPage() {
  return (
    <Suspense fallback={<div className="min-h-[100dvh] bg-[#0A0A0C]" />}>
      <WorkoutContent />
    </Suspense>
  );
}
