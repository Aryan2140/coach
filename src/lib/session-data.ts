import { cache } from 'react';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import type { Profile, UserPreferences } from '@/types/database';

export const requireAuthenticatedContext = cache(async (): Promise<{
  userId: string;
  profile: Profile | null;
  preferences: UserPreferences | null;
}> => {
  const supabase = await createClient();
  const { data: claimsData, error: claimsErr } = await supabase.auth.getClaims();

  if (claimsErr || !claimsData?.claims?.sub) {
    redirect('/login');
  }

  const userId = claimsData.claims.sub;

  const [{ data: profile }, { data: preferences }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle<Profile>(),
    supabase
      .from('user_preferences')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle<UserPreferences>(),
  ]);

  return {
    userId,
    profile: profile ?? null,
    preferences: preferences ?? null,
  };
});
