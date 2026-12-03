// ============================================================
// Supabase client — used for the auth session only.
// All business data goes through FastAPI (see lib/api.js).
// ============================================================
import { createClient } from '@supabase/supabase-js';

const url = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

const looksReal =
  /^https:\/\/[a-z0-9-]+\.supabase\.(co|in)\/?$/i.test(url) &&
  anonKey.length > 30 &&
  !anonKey.toUpperCase().includes('YOUR_');

export const hasSupabase = looksReal;
export const supabaseUrl = url;

export const supabase = looksReal
  ? createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
    })
  : null;

export const PUBLIC_BASE_URL = (import.meta.env.VITE_PUBLIC_BASE_URL || '').trim();
