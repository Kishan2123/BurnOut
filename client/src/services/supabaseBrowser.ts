import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

let browserClient: SupabaseClient | null = null;

/**
 * Checks whether client-side Supabase environment variables are provided.
 */
export function isBrowserSupabaseAvailable(): boolean {
  return Boolean(supabaseUrl && supabaseAnonKey && supabaseUrl.startsWith('http'));
}

/**
 * Safely provides the Supabase browser client with public anon key for realtime events.
 * NEVER uses or exposes the server service_role key.
 */
export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (!isBrowserSupabaseAvailable()) {
    return null;
  }

  if (!browserClient) {
    browserClient = createClient(supabaseUrl, supabaseAnonKey, {
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    });
  }

  return browserClient;
}
