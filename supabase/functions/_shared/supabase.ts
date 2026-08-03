import { createClient, SupabaseClient } from 'jsr:@supabase/supabase-js@2'

// Service-role client for Edge Functions. Bypasses RLS.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are auto-injected in the runtime.
export function createAdminClient(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL')
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !key) throw new Error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set')
  return createClient(url, key, { auth: { persistSession: false } })
}
