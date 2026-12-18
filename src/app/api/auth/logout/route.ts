import { jsonNoStore } from '@/lib/apiHelpers';
import { createClient } from '@/lib/supabase/server';

export async function POST() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  return jsonNoStore({ ok: true });
}
