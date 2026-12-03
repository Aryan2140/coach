import { Suspense } from 'react';
import { createClient } from '@/lib/supabase/server';
import { requireAuthenticatedContext } from '@/lib/session-data';
import { WorkoutView } from '@/components/workout/WorkoutView';
import type { Exercise, Split } from '@/types/database';

async function WorkoutContent() {
  const { userId } = await requireAuthenticatedContext();
  const supabase = await createClient();

  const [splitsRes, exercisesRes] = await Promise.all([
    supabase
      .from('splits')
      .select('*')
      .eq('user_id', userId)
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
    supabase
      .from('exercises')
      .select('*')
      .order('primary_muscle', { ascending: true })
      .order('name', { ascending: true }),
  ]);

  return (
    <WorkoutView
      initialSplits={(splitsRes.data as Split[]) ?? []}
      exercises={(exercisesRes.data as Exercise[]) ?? []}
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
