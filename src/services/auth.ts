import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

export interface SignUpInput {
  email: string;
  password: string;
  fullName: string;
}

export interface SignInInput {
  email: string;
  password: string;
}

export interface AuthActionResult {
  user: User | null;
  session: Session | null;
  requiresEmailConfirmation: boolean;
}

function requireClient() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Check your .env.local variables.');
  }
  return supabase;
}

function buildAuthRedirectUrl(path: string): string | undefined {
  if (typeof window === 'undefined') return undefined;
  const baseUrl = import.meta.env.BASE_URL || '/';
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return new URL(path.replace(/^\//, ''), `${window.location.origin}${normalizedBase}`).toString();
}

export async function signUp(input: SignUpInput): Promise<AuthActionResult> {
  const client = requireClient();
  const redirectTo = buildAuthRedirectUrl('login');

  const { data, error } = await client.auth.signUp({
    email: input.email.trim(),
    password: input.password,
    options: {
      emailRedirectTo: redirectTo,
      data: {
        full_name: input.fullName.trim(),
      },
    },
  });

  if (error) {
    throw new Error(error.message);
  }

  return {
    user: data.user,
    session: data.session,
    requiresEmailConfirmation: Boolean(data.user && !data.session),
  };
}

export async function signIn(input: SignInInput): Promise<AuthActionResult> {
  const client = requireClient();
  const { data, error } = await client.auth.signInWithPassword({
    email: input.email.trim(),
    password: input.password,
  });

  if (error) {
    throw new Error(error.message);
  }

  return {
    user: data.user,
    session: data.session,
    requiresEmailConfirmation: false,
  };
}

export async function signOut(): Promise<void> {
  const client = requireClient();
  const { error } = await client.auth.signOut();
  if (error) {
    throw new Error(error.message);
  }
}

export async function requestPasswordReset(email: string): Promise<void> {
  const client = requireClient();
  const redirectTo = buildAuthRedirectUrl('reset-password');

  const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
    redirectTo,
  });

  if (error) {
    throw new Error(error.message);
  }
}

export async function updatePassword(newPassword: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.auth.updateUser({
    password: newPassword,
  });

  if (error) {
    throw new Error(error.message);
  }
}
