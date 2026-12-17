import { roundHours } from '@/domain/hours';
import type {
  Incident,
  IncidentType,
  PolicyRule,
  PolicySnapshot,
  PolicyTemplate,
} from '@/types/database';

export const INCIDENT_TYPE_LIST: readonly IncidentType[] = [
  'EA',
  'UEA',
  'LATE_10M',
  'LATE_1H',
  'FTP',
  'UT',
];

export interface IncidentCategoryMeta {
  code: IncidentType;
  label: string;
  shortLabel: string;
  group: 'absence' | 'late' | 'other';
}

export const INCIDENT_CATEGORY_META: Record<IncidentType, IncidentCategoryMeta> = {
  EA: {
    code: 'EA',
    label: 'Excused Absence (EA)',
    shortLabel: 'Excused Absence',
    group: 'absence',
  },
  UEA: {
    code: 'UEA',
    label: 'Unexcused Absence (UEA)',
    shortLabel: 'Unexcused Absence',
    group: 'absence',
  },
  LATE_10M: {
    code: 'LATE_10M',
    label: 'Late over 10 minutes',
    shortLabel: 'Late > 10 min',
    group: 'late',
  },
  LATE_1H: {
    code: 'LATE_1H',
    label: 'Late over 1 hour',
    shortLabel: 'Late > 1 hr',
    group: 'late',
  },
  FTP: {
    code: 'FTP',
    label: 'Failure to Punch In/Out (FTP)',
    shortLabel: 'Failure to Punch',
    group: 'other',
  },
  UT: {
    code: 'UT',
    label: 'Undertime (UT)',
    shortLabel: 'Undertime',
    group: 'other',
  },
};

export class UnconfirmedPolicyError extends Error {
  readonly code = 'UNCONFIRMED_MULTIPLIER';
  readonly incidentType: IncidentType;

  constructor(incidentType: IncidentType) {
    const label = INCIDENT_CATEGORY_META[incidentType].label;
    super(
      `Policy multiplier for "${label}" is unconfirmed. Configure a multiplier in Policy Settings before calculating this category.`,
    );
    this.name = 'UnconfirmedPolicyError';
    this.incidentType = incidentType;
  }
}

export type PolicyRuleSource = 'preset' | 'custom' | 'unconfirmed';

export interface EffectivePolicyRule {
  incidentType: IncidentType;
  presetHours: number | null;
  customHours: number | null;
  multiplierHours: number | null;
  source: PolicyRuleSource;
}

export interface EffectivePolicy {
  policyTemplateId: string | null;
  policyName: string;
  rules: Record<IncidentType, EffectivePolicyRule>;
}

export interface ResolveEffectivePolicyInput {
  template: Pick<PolicyTemplate, 'id' | 'name'> | null;
  presetRules: readonly Pick<PolicyRule, 'incident_type' | 'make_up_hours'>[];
  customMultipliers?: Partial<Record<IncidentType, number | null>> | null;
}

function isValidMultiplier(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

export function resolveEffectivePolicy({
  template,
  presetRules,
  customMultipliers,
}: ResolveEffectivePolicyInput): EffectivePolicy {
  const presetMap = new Map<IncidentType, number | null>();
  for (const rule of presetRules) {
    presetMap.set(
      rule.incident_type,
      isValidMultiplier(rule.make_up_hours) ? roundHours(rule.make_up_hours) : null,
    );
  }

  const rules = {} as Record<IncidentType, EffectivePolicyRule>;

  for (const incidentType of INCIDENT_TYPE_LIST) {
    const presetHours = presetMap.get(incidentType) ?? null;
    const rawCustom = customMultipliers?.[incidentType];
    const customHours = isValidMultiplier(rawCustom) ? roundHours(rawCustom) : null;

    if (customHours !== null) {
      rules[incidentType] = {
        incidentType,
        presetHours,
        customHours,
        multiplierHours: customHours,
        source: 'custom',
      };
    } else if (presetHours !== null) {
      rules[incidentType] = {
        incidentType,
        presetHours,
        customHours: null,
        multiplierHours: presetHours,
        source: 'preset',
      };
    } else {
      rules[incidentType] = {
        incidentType,
        presetHours: null,
        customHours: null,
        multiplierHours: null,
        source: 'unconfirmed',
      };
    }
  }

  return {
    policyTemplateId: template?.id ?? null,
    policyName: template?.name ?? 'Custom Policy',
    rules,
  };
}

export interface IncidentPenaltyResult {
  calculatedHours: number;
  policySnapshot: PolicySnapshot;
}

export function calculateIncidentPenalty(
  incidentType: IncidentType,
  effectivePolicy: EffectivePolicy,
  snapshotAt: string = new Date().toISOString(),
): IncidentPenaltyResult {
  const rule = effectivePolicy.rules[incidentType];
  if (!rule || rule.source === 'unconfirmed' || rule.multiplierHours === null) {
    throw new UnconfirmedPolicyError(incidentType);
  }

  const calculatedHours = roundHours(rule.multiplierHours);

  return {
    calculatedHours,
    policySnapshot: {
      policy_template_id: effectivePolicy.policyTemplateId,
      policy_name: effectivePolicy.policyName,
      incident_type: incidentType,
      multiplier_hours: calculatedHours,
      source: rule.source,
      snapshot_at: snapshotAt,
    },
  };
}

export interface RecalculatedIncidentUpdate {
  id: string;
  incident_type: IncidentType;
  calculated_hours: number;
  policy_snapshot: PolicySnapshot;
}

export function recalculateIncidentWithPolicy(
  incident: Pick<Incident, 'id' | 'incident_type'>,
  effectivePolicy: EffectivePolicy,
  snapshotAt: string = new Date().toISOString(),
): RecalculatedIncidentUpdate | null {
  const rule = effectivePolicy.rules[incident.incident_type];
  if (!rule || rule.source === 'unconfirmed' || rule.multiplierHours === null) {
    return null;
  }

  const penalty = calculateIncidentPenalty(incident.incident_type, effectivePolicy, snapshotAt);
  return {
    id: incident.id,
    incident_type: incident.incident_type,
    calculated_hours: penalty.calculatedHours,
    policy_snapshot: penalty.policySnapshot,
  };
}

export interface RecalculateBatchResult {
  updated: RecalculatedIncidentUpdate[];
  skippedUnconfirmed: IncidentType[];
}

export function recalculateIncidentsBatch(
  incidents: readonly Pick<Incident, 'id' | 'incident_type'>[],
  effectivePolicy: EffectivePolicy,
  snapshotAt: string = new Date().toISOString(),
): RecalculateBatchResult {
  const updated: RecalculatedIncidentUpdate[] = [];
  const skippedSet = new Set<IncidentType>();

  for (const incident of incidents) {
    const result = recalculateIncidentWithPolicy(incident, effectivePolicy, snapshotAt);
    if (result) {
      updated.push(result);
    } else {
      skippedSet.add(incident.incident_type);
    }
  }

  return {
    updated,
    skippedUnconfirmed: Array.from(skippedSet),
  };
}
