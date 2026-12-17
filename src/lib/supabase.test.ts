import { describe, expect, it } from 'vitest';
import { checkSupabaseConnection, getSupabaseConfigStatus } from '@/lib/supabase';

describe('getSupabaseConfigStatus', () => {
  it('reports missing keys when environment variables are absent', () => {
    const status = getSupabaseConfigStatus({});
    expect(status.configured).toBe(false);
    expect(status.missing).toEqual(['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY']);
    expect(status.url).toBeNull();
  });

  it('reports configured when both URL and anon key are provided', () => {
    const status = getSupabaseConfigStatus({
      VITE_SUPABASE_URL: 'https://example.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'public-anon-key',
    });
    expect(status.configured).toBe(true);
    expect(status.missing).toEqual([]);
    expect(status.url).toBe('https://example.supabase.co');
  });
});

describe('checkSupabaseConnection', () => {
  it('returns unconfigured when no client is initialized', async () => {
    const result = await checkSupabaseConnection(null);
    expect(result.status).toBe('unconfigured');
    expect(result.message).toMatch(/not configured/i);
  });
});
