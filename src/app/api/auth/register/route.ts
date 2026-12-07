import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  usernameToInternalEmail,
  validatePassword,
  validateUsername,
} from '@/lib/auth-helpers';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const ipLimit = checkRateLimit(`register:ip:${ip}`, 5, 600_000);
    if (!ipLimit.allowed) {
      return NextResponse.json(
        { error: 'Too many registration attempts. Please try again later.' },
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
        { error: 'Invalid registration payload.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const record = body as Record<string, unknown>;
    const usernameCheck = validateUsername(record.username);
    if (!usernameCheck.valid) {
      return NextResponse.json(
        { error: usernameCheck.error },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const passwordCheck = validatePassword(record.password, { requireStrength: true });
    if (!passwordCheck.valid) {
      return NextResponse.json(
        { error: passwordCheck.error },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const username = usernameCheck.normalized;
    const password = record.password as string;
    const email = usernameToInternalEmail(username);
    const supabase = await createClient();
    const admin = createAdminClient();

    if (admin) {
      const { error: createErr } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { username, display_name: username },
      });

      if (createErr) {
        const msg = createErr.message.toLowerCase();
        if (msg.includes('already') || msg.includes('registered') || msg.includes('exists')) {
          return NextResponse.json(
            { error: 'Unable to create account with that username.' },
            { status: 409, headers: NO_STORE_HEADERS }
          );
        }
        return NextResponse.json(
          { error: 'Registration failed. Check your credentials and try again.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const { data: signInData, error: signInErr } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (signInErr || !signInData.user) {
        return NextResponse.json(
          { error: 'Account created, failed to establish session.' },
          { status: 500, headers: NO_STORE_HEADERS }
        );
      }

      return NextResponse.json(
        {
          ok: true,
          user: { id: signInData.user.id, username },
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          username,
          display_name: username,
        },
      },
    });

    if (error) {
      const msg = error.message.toLowerCase();
      if (msg.includes('already') || msg.includes('registered') || msg.includes('exists')) {
        return NextResponse.json(
          { error: 'Unable to create account with that username.' },
          { status: 409, headers: NO_STORE_HEADERS }
        );
      }
      return NextResponse.json(
        { error: 'Registration failed. Check your credentials and try again.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (data.user && !data.session) {
      return NextResponse.json(
        {
          error: 'Registration requires email confirmation to be disabled on this project.',
          code: 'EMAIL_CONFIRM_REQUIRED',
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    if (!data.user) {
      return NextResponse.json(
        { error: 'Registration failed.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        user: { id: data.user.id, username },
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: 'Invalid registration payload.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
}
