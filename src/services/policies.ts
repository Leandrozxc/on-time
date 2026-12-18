import { recalculateIncidentsBatch, type EffectivePolicy } from '@/domain/policy';
import { supabase } from '@/lib/supabase';
import type {
  Incident,
  IncidentType,
  PolicyRule,
  PolicyTemplate,
  UserSettings,
} from '@/types/database';

export interface PolicyTemplateWithRules extends PolicyTemplate {
  department_name: string | null;
  rules: PolicyRule[];
}

export interface UpsertUserSettingsInput {
  userId: string;
  selectedPolicyId: string | null;
  customMultipliers: Partial<Record<IncidentType, number | null>>;
  overtimeConversionRatio: number;
  semesterStart: string | null;
  semesterEnd: string | null;
}

export interface RecalculateUserIncidentsResult {
  totalCount: number;
  updatedCount: number;
  skippedCount: number;
  skippedCategories: IncidentType[];
}

function requireClient() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Check your .env.local variables.');
  }
  return supabase;
}

function normalizeUserSettings(row: Record<string, unknown>): UserSettings {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    selected_policy_id: row.selected_policy_id ? String(row.selected_policy_id) : null,
    custom_multipliers:
      (row.custom_multipliers as Partial<Record<IncidentType, number | null>>) ?? {},
    overtime_conversion_ratio: Number(row.overtime_conversion_ratio ?? 1),
    semester_start: row.semester_start ? String(row.semester_start) : null,
    semester_end: row.semester_end ? String(row.semester_end) : null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export async function listPolicyTemplatesWithRules(
  departmentId?: string | null,
): Promise<PolicyTemplateWithRules[]> {
  const client = requireClient();

  let templatesQuery = client
    .from('policy_templates')
    .select('id, department_id, name, description, is_default, created_at, departments(name)')
    .order('is_default', { ascending: false })
    .order('name', { ascending: true });

  if (departmentId) {
    templatesQuery = templatesQuery.eq('department_id', departmentId);
  }

  const { data: templatesData, error: templatesError } = await templatesQuery;
  if (templatesError) {
    throw new Error(templatesError.message);
  }

  const templates = (templatesData ?? []) as Array<
    PolicyTemplate & { departments?: { name?: string } | null }
  >;

  if (templates.length === 0) {
    return [];
  }

  const templateIds = templates.map((t) => t.id);
  const { data: rulesData, error: rulesError } = await client
    .from('policy_rules')
    .select('id, policy_template_id, incident_type, make_up_hours, created_at')
    .in('policy_template_id', templateIds);

  if (rulesError) {
    throw new Error(rulesError.message);
  }

  const rulesByTemplate = new Map<string, PolicyRule[]>();
  for (const rawRule of rulesData ?? []) {
    const rule: PolicyRule = {
      id: String(rawRule.id),
      policy_template_id: String(rawRule.policy_template_id),
      incident_type: rawRule.incident_type as IncidentType,
      make_up_hours:
        rawRule.make_up_hours === null || rawRule.make_up_hours === undefined
          ? null
          : Number(rawRule.make_up_hours),
      created_at: String(rawRule.created_at),
    };
    const list = rulesByTemplate.get(rule.policy_template_id) ?? [];
    list.push(rule);
    rulesByTemplate.set(rule.policy_template_id, list);
  }

  return templates.map((tpl) => ({
    id: tpl.id,
    department_id: tpl.department_id,
    name: tpl.name,
    description: tpl.description,
    is_default: tpl.is_default,
    created_at: tpl.created_at,
    department_name: tpl.departments?.name ?? null,
    rules: rulesByTemplate.get(tpl.id) ?? [],
  }));
}

export async function getUserSettings(userId: string): Promise<UserSettings | null> {
  const client = requireClient();
  const { data, error } = await client
    .from('user_settings')
    .select(
      'id, user_id, selected_policy_id, custom_multipliers, overtime_conversion_ratio, semester_start, semester_end, created_at, updated_at',
    )
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data ? normalizeUserSettings(data as Record<string, unknown>) : null;
}

export async function upsertUserSettings(
  input: UpsertUserSettingsInput,
): Promise<UserSettings> {
  const client = requireClient();
  const { data, error } = await client
    .from('user_settings')
    .upsert(
      {
        user_id: input.userId,
        selected_policy_id: input.selectedPolicyId,
        custom_multipliers: input.customMultipliers,
        overtime_conversion_ratio: input.overtimeConversionRatio,
        semester_start: input.semesterStart || null,
        semester_end: input.semesterEnd || null,
      },
      { onConflict: 'user_id' },
    )
    .select(
      'id, user_id, selected_policy_id, custom_multipliers, overtime_conversion_ratio, semester_start, semester_end, created_at, updated_at',
    )
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return normalizeUserSettings(data as Record<string, unknown>);
}

export async function recalculateUserIncidents(
  userId: string,
  effectivePolicy: EffectivePolicy,
): Promise<RecalculateUserIncidentsResult> {
  const client = requireClient();

  const { data: incidentsData, error: fetchError } = await client
    .from('incidents')
    .select('id, incident_type, calculated_hours')
    .eq('user_id', userId);

  if (fetchError) {
    throw new Error(fetchError.message);
  }

  const incidents = (incidentsData ?? []) as Array<
    Pick<Incident, 'id' | 'incident_type' | 'calculated_hours'>
  >;

  if (incidents.length === 0) {
    return {
      totalCount: 0,
      updatedCount: 0,
      skippedCount: 0,
      skippedCategories: [],
    };
  }

  const batch = recalculateIncidentsBatch(incidents, effectivePolicy);

  let completedCount = 0;
  for (const update of batch.updated) {
    const { error: updateError } = await client
      .from('incidents')
      .update({
        calculated_hours: update.calculated_hours,
        policy_snapshot: update.policy_snapshot,
      })
      .eq('id', update.id)
      .eq('user_id', userId);

    if (updateError) {
      throw new Error(
        `Updated ${completedCount} of ${batch.updated.length} incident(s) before an error occurred: ${updateError.message}. Retry recalculation to sync remaining records.`,
      );
    }
    completedCount += 1;
  }

  return {
    totalCount: incidents.length,
    updatedCount: batch.updated.length,
    skippedCount: incidents.length - batch.updated.length,
    skippedCategories: batch.skippedUnconfirmed,
  };
}
