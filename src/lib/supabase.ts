import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseEnv {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
}

export interface SupabaseConfigStatus {
  configured: boolean;
  missing: string[];
  url: string | null;
}

export interface SupabaseConnectionResult {
  status: 'unconfigured' | 'connected' | 'error';
  message: string;
}

export function getSupabaseConfigStatus(
  env: SupabaseEnv = import.meta.env,
): SupabaseConfigStatus {
  const rawUrl = env.VITE_SUPABASE_URL?.trim() ?? '';
  const rawAnonKey = env.VITE_SUPABASE_ANON_KEY?.trim() ?? '';

  const missing: string[] = [];
  if (!rawUrl) {
    missing.push('VITE_SUPABASE_URL');
  }
  if (!rawAnonKey) {
    missing.push('VITE_SUPABASE_ANON_KEY');
  }

  return {
    configured: missing.length === 0,
    missing,
    url: rawUrl || null,
  };
}

const configStatus = getSupabaseConfigStatus();

export const supabase: SupabaseClient | null = configStatus.configured
  ? createClient(
      import.meta.env.VITE_SUPABASE_URL!.trim(),
      import.meta.env.VITE_SUPABASE_ANON_KEY!.trim(),
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      },
    )
  : null;

export async function checkSupabaseConnection(
  client: SupabaseClient | null = supabase,
): Promise<SupabaseConnectionResult> {
  if (!client) {
    return {
      status: 'unconfigured',
      message: 'Supabase environment variables are not configured yet.',
    };
  }

  try {
    const { error } = await client.auth.getSession();
    if (error) {
      return {
        status: 'error',
        message: error.message,
      };
    }

    return {
      status: 'connected',
      message: 'Supabase client initialized and reachable.',
    };
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Unable to reach Supabase.',
    };
  }
}
