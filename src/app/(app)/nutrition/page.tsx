import { Suspense } from 'react';
import { createClient } from '@/lib/supabase/server';
import { requireAuthenticatedContext } from '@/lib/session-data';
import { NutritionView } from '@/components/nutrition/NutritionView';
import type { NutritionLog } from '@/types/database';

async function NutritionContent() {
  const { userId } = await requireAuthenticatedContext();
  const supabase = await createClient();
  const todayStr = new Date().toISOString().slice(0, 10);

  const { data } = await supabase
    .from('nutrition_logs')
    .select('*')
    .eq('user_id', userId)
    .eq('logged_date', todayStr)
    .order('logged_at', { ascending: false });

  return <NutritionView initialLogs={(data as NutritionLog[]) ?? []} />;
}

export default function NutritionPage() {
  return (
    <Suspense fallback={<div className="min-h-[100dvh] bg-[#0A0A0C]" />}>
      <NutritionContent />
    </Suspense>
  );
}
