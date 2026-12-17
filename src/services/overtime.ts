import { supabase } from '@/lib/supabase';
import type { OvertimeEntry } from '@/types/database';

function requireClient() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Check your .env.local variables.');
  }
  return supabase;
}

function normalizeTime(value: unknown): string | null {
  if (!value) return null;
  const raw = String(value);
  return raw.length >= 5 ? raw.slice(0, 5) : raw;
}

function normalizeOvertimeEntry(row: Record<string, unknown>): OvertimeEntry {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    duty_date: String(row.duty_date),
    start_time: normalizeTime(row.start_time),
    end_time: normalizeTime(row.end_time),
    hours_rendered: Number(row.hours_rendered ?? 0),
    credited_hours: Number(row.credited_hours ?? 0),
    notes: row.notes ? String(row.notes) : null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

const OVERTIME_COLUMNS =
  'id, user_id, duty_date, start_time, end_time, hours_rendered, credited_hours, notes, created_at, updated_at';

export async function listOvertimeEntries(userId: string): Promise<OvertimeEntry[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('overtime_entries')
    .select(OVERTIME_COLUMNS)
    .eq('user_id', userId)
    .order('duty_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map((row) => normalizeOvertimeEntry(row as Record<string, unknown>));
}

export interface CreateOvertimeEntryInput {
  id?: string;
  userId: string;
  dutyDate: string;
  startTime?: string | null;
  endTime?: string | null;
  hoursRendered: number;
  creditedHours: number;
  notes?: string | null;
}

export async function createOvertimeEntry(
  input: CreateOvertimeEntryInput,
): Promise<OvertimeEntry> {
  const client = requireClient();
  const row = {
    ...(input.id ? { id: input.id } : {}),
    user_id: input.userId,
    duty_date: input.dutyDate,
    start_time: input.startTime?.trim() ? input.startTime.trim() : null,
    end_time: input.endTime?.trim() ? input.endTime.trim() : null,
    hours_rendered: input.hoursRendered,
    credited_hours: input.creditedHours,
    notes: input.notes?.trim() ? input.notes.trim() : null,
  };

  const query = input.id
    ? client.from('overtime_entries').upsert(row, { onConflict: 'id' })
    : client.from('overtime_entries').insert(row);

  const { data, error } = await query.select(OVERTIME_COLUMNS).single();

  if (error) {
    throw new Error(error.message);
  }

  return normalizeOvertimeEntry(data as Record<string, unknown>);
}

export interface UpdateOvertimeEntryInput extends CreateOvertimeEntryInput {
  id: string;
}

export async function updateOvertimeEntry(
  input: UpdateOvertimeEntryInput,
): Promise<OvertimeEntry> {
  const client = requireClient();
  const { data, error } = await client
    .from('overtime_entries')
    .update({
      duty_date: input.dutyDate,
      start_time: input.startTime?.trim() ? input.startTime.trim() : null,
      end_time: input.endTime?.trim() ? input.endTime.trim() : null,
      hours_rendered: input.hoursRendered,
      credited_hours: input.creditedHours,
      notes: input.notes?.trim() ? input.notes.trim() : null,
    })
    .eq('id', input.id)
    .eq('user_id', input.userId)
    .select(OVERTIME_COLUMNS)
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return normalizeOvertimeEntry(data as Record<string, unknown>);
}

export async function deleteOvertimeEntry(userId: string, id: string): Promise<void> {
  const client = requireClient();
  const { error } = await client
    .from('overtime_entries')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }
}
