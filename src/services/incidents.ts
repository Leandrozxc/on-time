import { supabase } from '@/lib/supabase';
import type { Incident, IncidentType, PolicySnapshot } from '@/types/database';

function requireClient() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Check your .env.local variables.');
  }
  return supabase;
}

function normalizeIncident(row: Record<string, unknown>): Incident {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    incident_date: String(row.incident_date),
    incident_type: row.incident_type as IncidentType,
    calculated_hours: Number(row.calculated_hours ?? 0),
    policy_snapshot: row.policy_snapshot as PolicySnapshot,
    notes: row.notes ? String(row.notes) : null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

const INCIDENT_COLUMNS =
  'id, user_id, incident_date, incident_type, calculated_hours, policy_snapshot, notes, created_at, updated_at';

export async function listIncidents(userId: string): Promise<Incident[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('incidents')
    .select(INCIDENT_COLUMNS)
    .eq('user_id', userId)
    .order('incident_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map((row) => normalizeIncident(row as Record<string, unknown>));
}

export interface CreateIncidentInput {
  id?: string;
  userId: string;
  incidentDate: string;
  incidentType: IncidentType;
  calculatedHours: number;
  policySnapshot: PolicySnapshot;
  notes?: string | null;
}

export async function createIncident(input: CreateIncidentInput): Promise<Incident> {
  const client = requireClient();
  const row = {
    ...(input.id ? { id: input.id } : {}),
    user_id: input.userId,
    incident_date: input.incidentDate,
    incident_type: input.incidentType,
    calculated_hours: input.calculatedHours,
    policy_snapshot: input.policySnapshot,
    notes: input.notes?.trim() ? input.notes.trim() : null,
  };

  const query = input.id
    ? client.from('incidents').upsert(row, { onConflict: 'id' })
    : client.from('incidents').insert(row);

  const { data, error } = await query.select(INCIDENT_COLUMNS).single();

  if (error) {
    throw new Error(error.message);
  }

  return normalizeIncident(data as Record<string, unknown>);
}

export interface UpdateIncidentInput {
  userId: string;
  id: string;
  incidentDate: string;
  incidentType: IncidentType;
  calculatedHours: number;
  policySnapshot: PolicySnapshot;
  notes?: string | null;
}

export async function updateIncident(input: UpdateIncidentInput): Promise<Incident> {
  const client = requireClient();
  const { data, error } = await client
    .from('incidents')
    .update({
      incident_date: input.incidentDate,
      incident_type: input.incidentType,
      calculated_hours: input.calculatedHours,
      policy_snapshot: input.policySnapshot,
      notes: input.notes?.trim() ? input.notes.trim() : null,
    })
    .eq('id', input.id)
    .eq('user_id', input.userId)
    .select(INCIDENT_COLUMNS)
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return normalizeIncident(data as Record<string, unknown>);
}

export async function deleteIncident(userId: string, id: string): Promise<void> {
  const client = requireClient();
  const { error } = await client
    .from('incidents')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }
}
