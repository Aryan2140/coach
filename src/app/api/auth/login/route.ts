import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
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

    const email = usernameToInternalEmail(usernameCheck.normalized);
    const supabase = await createClient();

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.user) {
      return NextResponse.json(
        { error: error?.message || 'Invalid username or password.' },
        { status: 401 }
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

    return NextResponse.json({
      ok: true,
      user: { id: data.user.id, username: usernameCheck.normalized },
    });
  } catch {
    return NextResponse.json({ error: 'Invalid login payload.' }, { status: 400 });
  }
}
