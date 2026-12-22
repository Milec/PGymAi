import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Configured Supabase project URL (undefined when running local-only). */
export const supabaseUrl: string | undefined = url ? url.replace(/\/+$/, '') : undefined;

/** Configured Supabase anon / publishable key (safe to expose to browsers and agent RPC snippets). */
export const supabaseAnonKey: string | undefined = anonKey || undefined;

/** True when cloud sync is configured via env. When false, STRIDE runs fully local-first. */
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

/**
 * The Supabase client, or `null` when unconfigured. Everything that touches the
 * backend must null-check this so the app degrades gracefully to local-only.
 */
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url!, anonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
