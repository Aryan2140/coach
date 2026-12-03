import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { usernameToInternalEmail, validateUsername } from '@/lib/auth-helpers';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const usernameCheck = validateUsername(String(body?.username ?? ''));
    const password = String(body?.password ?? '');

    if (!usernameCheck.valid) {
      return NextResponse.json({ error: usernameCheck.error }, { status: 400 });
    }
    if (password.length < 6) {
      return NextResponse.json({ error: 'Password must be at least 6 characters.' }, { status: 400 });
    }

    const username = usernameCheck.normalized;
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
          return NextResponse.json({ error: 'Username is already taken.' }, { status: 409 });
        }
        return NextResponse.json({ error: createErr.message }, { status: 400 });
      }

      const { data: signInData, error: signInErr } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (signInErr || !signInData.user) {
        return NextResponse.json(
          { error: signInErr?.message || 'Account created, failed to establish session.' },
          { status: 500 }
        );
      }

      return NextResponse.json({
        ok: true,
        user: { id: signInData.user.id, username },
      });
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
      if (msg.includes('already') || msg.includes('registered')) {
        return NextResponse.json({ error: 'Username is already taken.' }, { status: 409 });
      }
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (data.user && !data.session) {
      return NextResponse.json(
        {
          error:
            'Supabase Email Confirmation is enabled. Disable "Confirm email" in Supabase Auth → Providers → Email, or add SUPABASE_SECRET_KEY to env.',
          code: 'EMAIL_CONFIRM_REQUIRED',
        },
        { status: 409 }
      );
    }

    if (!data.user) {
      return NextResponse.json({ error: 'Registration failed.' }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      user: { id: data.user.id, username },
    });
  } catch {
    return NextResponse.json({ error: 'Invalid registration payload.' }, { status: 400 });
  }
}
