import { describe, expect, it } from 'vitest';
import {
  UnconfirmedPolicyError,
  calculateIncidentPenalty,
  recalculateIncidentWithPolicy,
  recalculateIncidentsBatch,
  resolveEffectivePolicy,
} from '@/domain/policy';
import type { PolicyRule, PolicyTemplate } from '@/types/database';

const BASE_TEMPLATE: Pick<PolicyTemplate, 'id' | 'name'> = {
  id: 'tpl-1',
  name: 'Provisional Standard Policy',
};

const BASE_RULES: Pick<PolicyRule, 'incident_type' | 'make_up_hours'>[] = [
  { incident_type: 'EA', make_up_hours: null },
  { incident_type: 'UEA', make_up_hours: 4 },
  { incident_type: 'LATE_10M', make_up_hours: 2 },
  { incident_type: 'LATE_1H', make_up_hours: null },
  { incident_type: 'FTP', make_up_hours: null },
  { incident_type: 'UT', make_up_hours: null },
];

describe('policy resolution and snapshots', () => {
  it('resolves provisional presets with confirmed and unconfirmed categories', () => {
    const policy = resolveEffectivePolicy({
      template: BASE_TEMPLATE,
      presetRules: BASE_RULES,
    });

    expect(policy.rules.UEA.multiplierHours).toBe(4);
    expect(policy.rules.UEA.source).toBe('preset');
    expect(policy.rules.LATE_10M.multiplierHours).toBe(2);
    expect(policy.rules.LATE_10M.source).toBe('preset');

    expect(policy.rules.EA.multiplierHours).toBeNull();
    expect(policy.rules.EA.source).toBe('unconfirmed');
    expect(policy.rules.LATE_1H.multiplierHours).toBeNull();
    expect(policy.rules.FTP.multiplierHours).toBeNull();
    expect(policy.rules.UT.multiplierHours).toBeNull();
  });

  it('applies custom multipliers and allows reverting to preset', () => {
    const customPolicy = resolveEffectivePolicy({
      template: BASE_TEMPLATE,
      presetRules: BASE_RULES,
      customMultipliers: {
        EA: 1.5,
        UEA: 6,
      },
    });

    expect(customPolicy.rules.EA.multiplierHours).toBe(1.5);
    expect(customPolicy.rules.EA.source).toBe('custom');
    expect(customPolicy.rules.UEA.multiplierHours).toBe(6);
    expect(customPolicy.rules.UEA.source).toBe('custom');

    const revertedPolicy = resolveEffectivePolicy({
      template: BASE_TEMPLATE,
      presetRules: BASE_RULES,
      customMultipliers: {
        EA: null,
      },
    });

    expect(revertedPolicy.rules.EA.multiplierHours).toBeNull();
    expect(revertedPolicy.rules.EA.source).toBe('unconfirmed');
    expect(revertedPolicy.rules.UEA.multiplierHours).toBe(4);
    expect(revertedPolicy.rules.UEA.source).toBe('preset');
  });

  it('throws UnconfirmedPolicyError instead of defaulting unconfirmed categories to 0', () => {
    const policy = resolveEffectivePolicy({
      template: BASE_TEMPLATE,
      presetRules: BASE_RULES,
    });

    expect(() => calculateIncidentPenalty('EA', policy)).toThrow(UnconfirmedPolicyError);
    expect(() => calculateIncidentPenalty('FTP', policy)).toThrow(UnconfirmedPolicyError);
  });

  it('creates an immutable PolicySnapshot when calculating incident penalties', () => {
    const policy = resolveEffectivePolicy({
      template: BASE_TEMPLATE,
      presetRules: BASE_RULES,
      customMultipliers: { LATE_1H: 3 },
    });

    const timestamp = '2026-12-17T08:00:00.000Z';
    const result = calculateIncidentPenalty('LATE_1H', policy, timestamp);

    expect(result.calculatedHours).toBe(3);
    expect(result.policySnapshot).toEqual({
      policy_template_id: 'tpl-1',
      policy_name: 'Provisional Standard Policy',
      incident_type: 'LATE_1H',
      multiplier_hours: 3,
      source: 'custom',
      snapshot_at: timestamp,
    });
  });

  it('supports opt-in recalculation and skips unconfirmed categories safely', () => {
    const newPolicy = resolveEffectivePolicy({
      template: { id: 'tpl-2', name: 'Updated Policy' },
      presetRules: [
        { incident_type: 'UEA', make_up_hours: 5 },
        { incident_type: 'LATE_10M', make_up_hours: 1.5 },
      ],
      customMultipliers: {},
    });

    expect(
      recalculateIncidentWithPolicy({ id: 'inc-unconfirmed', incident_type: 'EA' }, newPolicy),
    ).toBeNull();

    const batch = recalculateIncidentsBatch(
      [
        { id: 'inc-1', incident_type: 'UEA' },
        { id: 'inc-2', incident_type: 'LATE_10M' },
        { id: 'inc-3', incident_type: 'EA' },
      ],
      newPolicy,
      '2026-12-17T09:00:00.000Z',
    );

    expect(batch.updated).toHaveLength(2);
    expect(batch.updated[0]).toMatchObject({ id: 'inc-1', calculated_hours: 5 });
    expect(batch.updated[1]).toMatchObject({ id: 'inc-2', calculated_hours: 1.5 });
    expect(batch.skippedUnconfirmed).toEqual(['EA']);
  });
});
