import { supabase } from '@/lib/supabase';
import type { Department, Profile } from '@/types/database';

function requireClient() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Check your .env.local variables.');
  }
  return supabase;
}

export async function listDepartments(): Promise<Department[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('departments')
    .select('id, name, created_at')
    .order('name', { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as Department[];
}

export async function getProfile(userId: string): Promise<Profile | null> {
  const client = requireClient();
  const { data, error } = await client
    .from('profiles')
    .select('id, email, full_name, department_id, created_at, updated_at')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return (data as Profile | null) ?? null;
}

export interface UpdateProfileInput {
  userId: string;
  email: string;
  fullName: string;
  departmentId: string | null;
}

export async function updateProfile(input: UpdateProfileInput): Promise<Profile> {
  const client = requireClient();
  const { data, error } = await client
    .from('profiles')
    .upsert(
      {
        id: input.userId,
        email: input.email,
        full_name: input.fullName.trim(),
        department_id: input.departmentId || null,
      },
      { onConflict: 'id' },
    )
    .select('id, email, full_name, department_id, created_at, updated_at')
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data as Profile;
}
