import { NextResponse } from 'next/server';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';

export const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' } as const;

export function jsonNoStore(
  body: unknown,
  init: { status?: number; headers?: Record<string, string> } = {}
): NextResponse {
  const { status = 200, headers } = init;
  return NextResponse.json(body, {
    status,
    headers: headers ? { ...NO_STORE_HEADERS, ...headers } : NO_STORE_HEADERS,
  });
}

export type AuthUserResult =
  | { ok: true; supabase: SupabaseClient; user: User }
  | { ok: false; response: NextResponse };

export async function requireAuthUser(
  unauthorizedMessage = 'Unauthorized'
): Promise<AuthUserResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false,
      response: jsonNoStore({ error: unauthorizedMessage }, { status: 401 }),
    };
  }

  return { ok: true, supabase, user };
}
