import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * The browser client for Supabase Auth and sync. Returns null when the public URL or anon key is not
 * set, so the site works without an account. The anon key is public by design: row-level security
 * on learner_lesson_state is what protects the data.
 */
export function createBrowserSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
  });
}
