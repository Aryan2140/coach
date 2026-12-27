import { cache } from 'react';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

/**
 * Fast server-side auth check (JWT claims only, zero DB round-trips) so the
 * (app) layout streams immediately and hydrates from localStorage + background
 * Supabase refresh.
 */
export const getAuthenticatedUserId = cache(async (): Promise<string> => {
  const supabase = await createClient();
  const { data: claimsData, error: claimsErr } = await supabase.auth.getClaims();

  if (claimsErr || !claimsData?.claims?.sub) {
    redirect('/login');
  }

  return claimsData.claims.sub;
});
