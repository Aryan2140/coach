import { Suspense } from 'react';
import { createClient } from '@/lib/supabase/server';
import { requireAuthenticatedContext } from '@/lib/session-data';
import { SettingsView } from '@/components/settings/SettingsView';
import type { Exercise, Split, SplitExercise } from '@/types/database';

async function SettingsContent() {
  const { userId } = await requireAuthenticatedContext();
  const supabase = await createClient();

  const [splitsRes, splitExercisesRes, exercisesRes] = await Promise.all([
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
  ]);

  return (
    <SettingsView
      initialSplits={(splitsRes.data as Split[]) ?? []}
      initialSplitExercises={(splitExercisesRes.data as SplitExercise[]) ?? []}
      initialExercises={(exercisesRes.data as Exercise[]) ?? []}
    />
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<div className="min-h-[100dvh] bg-[#0A0A0C]" />}>
      <SettingsContent />
    </Suspense>
  );
}
