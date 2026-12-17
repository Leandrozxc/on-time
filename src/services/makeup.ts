import { supabase } from '@/lib/supabase';
import type { MakeupDutyEntry } from '@/types/database';

function requireClient() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Check your .env.local variables.');
  }
  return supabase;
}

function normalizeMakeupDutyEntry(row: Record<string, unknown>): MakeupDutyEntry {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    duty_date: String(row.duty_date),
    hours_rendered: Number(row.hours_rendered ?? 0),
    notes: row.notes ? String(row.notes) : null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

const MAKEUP_COLUMNS =
  'id, user_id, duty_date, hours_rendered, notes, created_at, updated_at';

export async function listMakeupDutyEntries(userId: string): Promise<MakeupDutyEntry[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('makeup_duty_entries')
    .select(MAKEUP_COLUMNS)
    .eq('user_id', userId)
    .order('duty_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map((row) => normalizeMakeupDutyEntry(row as Record<string, unknown>));
}

export interface CreateMakeupDutyEntryInput {
  id?: string;
  userId: string;
  dutyDate: string;
  hoursRendered: number;
  notes?: string | null;
}

export async function createMakeupDutyEntry(
  input: CreateMakeupDutyEntryInput,
): Promise<MakeupDutyEntry> {
  const client = requireClient();
  const row = {
    ...(input.id ? { id: input.id } : {}),
    user_id: input.userId,
    duty_date: input.dutyDate,
    hours_rendered: input.hoursRendered,
    notes: input.notes?.trim() ? input.notes.trim() : null,
  };

  const query = input.id
    ? client.from('makeup_duty_entries').upsert(row, { onConflict: 'id' })
    : client.from('makeup_duty_entries').insert(row);

  const { data, error } = await query.select(MAKEUP_COLUMNS).single();

  if (error) {
    throw new Error(error.message);
  }

  return normalizeMakeupDutyEntry(data as Record<string, unknown>);
}

export interface UpdateMakeupDutyEntryInput extends CreateMakeupDutyEntryInput {
  id: string;
}

export async function updateMakeupDutyEntry(
  input: UpdateMakeupDutyEntryInput,
): Promise<MakeupDutyEntry> {
  const client = requireClient();
  const { data, error } = await client
    .from('makeup_duty_entries')
    .update({
      duty_date: input.dutyDate,
      hours_rendered: input.hoursRendered,
      notes: input.notes?.trim() ? input.notes.trim() : null,
    })
    .eq('id', input.id)
    .eq('user_id', input.userId)
    .select(MAKEUP_COLUMNS)
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return normalizeMakeupDutyEntry(data as Record<string, unknown>);
}

export async function deleteMakeupDutyEntry(userId: string, id: string): Promise<void> {
  const client = requireClient();
  const { error } = await client
    .from('makeup_duty_entries')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }
}
