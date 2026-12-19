import { NextResponse, type NextRequest } from 'next/server';
import { sanitizeNextPath } from '@/lib/auth-helpers';
import { createClient } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get('code')?.trim();
  const nextPath = sanitizeNextPath(searchParams.get('next'), '/');

  if (!code) {
    return NextResponse.redirect(
      `${origin}/login?error=invalid_or_expired_link`
    );
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(
      `${origin}/login?error=invalid_or_expired_link`
    );
  }

  return NextResponse.redirect(`${origin}${nextPath}`);
}
