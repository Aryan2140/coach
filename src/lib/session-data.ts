import { cache } from 'react';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { fetchAppSession, type LoadedSessionData } from '@/lib/appSessionLoader';

export type AppSession = LoadedSessionData;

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

/**
 * Server helper backed by the single shared fetchAppSession loader.
 */
export const loadAppSession = cache(async (): Promise<AppSession> => {
  const userId = await getAuthenticatedUserId();
  const supabase = await createClient();
  return fetchAppSession(supabase, userId, { includeAllExercises: true });
});
