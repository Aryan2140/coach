import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import {
  usernameToInternalEmail,
  validatePassword,
  validateUsername,
} from '@/lib/auth-helpers';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';

const GENERIC_AUTH_ERROR = 'Invalid username or password.';
const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const ipLimit = checkRateLimit(`login:ip:${ip}`, 10, 60_000);
    if (!ipLimit.allowed) {
      return NextResponse.json(
        { error: 'Too many login attempts. Please wait a moment and try again.' },
        {
          status: 429,
          headers: {
            ...NO_STORE_HEADERS,
            'Retry-After': String(ipLimit.retryAfterSeconds),
          },
        }
      );
    }

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json(
        { error: 'Invalid login payload.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const record = body as Record<string, unknown>;
    const usernameCheck = validateUsername(record.username);
    const passwordCheck = validatePassword(record.password);

    const acctLimit = checkRateLimit(
      `login:acct:${ip}:${usernameCheck.normalized || 'invalid'}`,
      5,
      60_000
    );
    if (!acctLimit.allowed) {
      return NextResponse.json(
        { error: 'Too many login attempts. Please wait a moment and try again.' },
        {
          status: 429,
          headers: {
            ...NO_STORE_HEADERS,
            'Retry-After': String(acctLimit.retryAfterSeconds),
          },
        }
      );
    }

    if (!usernameCheck.valid || !passwordCheck.valid) {
      return NextResponse.json(
        { error: GENERIC_AUTH_ERROR },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const email = usernameToInternalEmail(usernameCheck.normalized);
    const supabase = await createClient();

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password: record.password as string,
    });

    if (error || !data.user) {
      return NextResponse.json(
        { error: GENERIC_AUTH_ERROR },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    // Ensure profile & preferences rows exist (idempotent safeguard)
    await supabase
      .from('profiles')
      .upsert(
        {
          id: data.user.id,
          username: usernameCheck.normalized,
          display_name: usernameCheck.normalized,
        },
        { onConflict: 'id', ignoreDuplicates: true }
      );

    await supabase
      .from('user_preferences')
      .upsert({ user_id: data.user.id }, { onConflict: 'user_id', ignoreDuplicates: true });

    return NextResponse.json(
      {
        ok: true,
        user: { id: data.user.id, username: usernameCheck.normalized },
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: 'Invalid login payload.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
}
