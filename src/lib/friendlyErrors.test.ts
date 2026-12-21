import { describe, expect, it } from 'vitest';
import { toFriendlyError } from '@/lib/friendlyErrors';

describe('toFriendlyError', () => {
  it('translates network errors into plain language', () => {
    expect(toFriendlyError(new Error('Failed to fetch'))).toMatch(
      /check your internet connection/i,
    );
    expect(toFriendlyError('TypeError: NetworkError when attempting to fetch')).toMatch(
      /check your internet connection/i,
    );
  });

  it('translates invalid login credentials', () => {
    expect(toFriendlyError(new Error('Invalid login credentials'))).toMatch(
      /email or password doesn’t match/i,
    );
  });

  it('translates expired sessions', () => {
    expect(toFriendlyError(new Error('JWT expired'))).toMatch(/session has expired/i);
  });

  it('translates RLS and permission errors', () => {
    expect(
      toFriendlyError(new Error('new row violates row-level security policy for table "incidents"')),
    ).toMatch(/permission to make that change/i);
  });

  it('hides missing environment configuration details', () => {
    expect(
      toFriendlyError(new Error('Supabase is not configured. Check your .env.local variables.')),
    ).not.toMatch(/\.env\.local/i);
  });

  it('returns fallback for empty input and passes through readable messages', () => {
    expect(toFriendlyError(null, 'Custom fallback')).toBe('Custom fallback');
    expect(toFriendlyError(new Error('Please pick a date first.'))).toBe(
      'Please pick a date first.',
    );
  });
});
