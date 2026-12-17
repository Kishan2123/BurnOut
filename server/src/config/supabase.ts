import { createClient, SupabaseClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

function formatSupabaseUrl(url: string): string {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  return `https://${url}.supabase.co`;
}

const rawUrl = process.env.SUPABASE_URL || '';
const SUPABASE_URL = formatSupabaseUrl(rawUrl);
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const SUPABASE_KEY = SUPABASE_SERVICE_KEY || process.env.SUPABASE_ANON_KEY || '';

/**
 * Inspects the configured server-side Supabase key role without ever exposing or logging the key.
 */
export function getSupabaseKeyRole(): 'service_role' | 'secret' | 'anon' | 'missing' {
  if (!SUPABASE_KEY) return 'missing';
  if (SUPABASE_KEY.startsWith('sb_secret_')) return 'secret';
  if (SUPABASE_KEY.startsWith('sb_publishable_')) return 'anon';
  try {
    const parts = SUPABASE_KEY.split('.');
    if (parts.length === 3) {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf8'));
      if (payload?.role === 'service_role') return 'service_role';
      if (payload?.role === 'anon') return 'anon';
    }
  } catch {
    // Non-JWT opaque key
  }
  return 'anon';
}

export function hasServiceRolePrivileges(): boolean {
  const role = getSupabaseKeyRole();
  return role === 'service_role' || role === 'secret';
}

// Runtime mode state (can be toggled live via settings API)
let runtimeDemoMode: boolean = process.env.DEMO_MODE !== 'false';

let supabaseAdmin: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_KEY && SUPABASE_URL.startsWith('http'));
}

export function getSupabaseAdminClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) {
    return null;
  }

  if (!supabaseAdmin) {
    supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }

  return supabaseAdmin;
}

export async function testDatabaseConnection(): Promise<{ connected: boolean; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { connected: false, error: 'SUPABASE_URL or SUPABASE_KEY not configured' };
  }

  try {
    const client = getSupabaseAdminClient();
    if (!client) {
      return { connected: false, error: 'Failed to initialize Supabase client' };
    }

    const { data, error } = await client.from('teams').select('id').limit(1);
    if (error) {
      return { connected: false, error: error.message };
    }

    return { connected: true };
  } catch (err: any) {
    return { connected: false, error: err.message || 'Database connection error' };
  }
}

export function getRuntimeMode(): { isDemoMode: boolean; modeText: 'DEMO' | 'LIVE' } {
  return {
    isDemoMode: runtimeDemoMode,
    modeText: runtimeDemoMode ? 'DEMO' : 'LIVE',
  };
}

export function setRuntimeMode(isDemo: boolean): { isDemoMode: boolean; modeText: 'DEMO' | 'LIVE' } {
  runtimeDemoMode = isDemo;
  console.log(`[Runtime Mode] Switched system mode to: ${runtimeDemoMode ? 'DEMO MODE' : 'LIVE MODE'}`);
  return getRuntimeMode();
}

export const envConfig = {
  get isDemoMode() {
    return runtimeDemoMode;
  },
  set isDemoMode(val: boolean) {
    runtimeDemoMode = val;
  },
  supabaseUrl: SUPABASE_URL,
  clientUrl: process.env.CLIENT_URL || 'http://localhost:3000',
  port: process.env.PORT || 5000,
  jwtSecret: process.env.JWT_SECRET || 'dev_secret_burnout_warning_system_2026',
};
