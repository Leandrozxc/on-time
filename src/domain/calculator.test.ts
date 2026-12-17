import { describe, expect, it } from 'vitest';
import { calculateDutyBalance, calculateOvertimeCredit } from '@/domain/calculator';
import {
  calculateIncidentPenalty,
  recalculateIncidentsBatch,
  resolveEffectivePolicy,
} from '@/domain/policy';
import type { Incident, MakeupDutyEntry, OvertimeEntry } from '@/types/database';

function makeIncident(
  id: string,
  incident_type: Incident['incident_type'],
  calculated_hours: number,
  multiplier = calculated_hours,
): Incident {
  return {
    id,
    user_id: 'user-1',
    incident_date: '2026-12-10',
    incident_type,
    calculated_hours,
    policy_snapshot: {
      policy_template_id: 'tpl-1',
      policy_name: 'Provisional Standard Policy',
      incident_type,
      multiplier_hours: multiplier,
      source: 'preset',
      snapshot_at: '2026-12-10T00:00:00.000Z',
    },
    notes: null,
    created_at: '2026-12-10T00:00:00.000Z',
    updated_at: '2026-12-10T00:00:00.000Z',
  };
}

function makeOvertime(
  id: string,
  hours_rendered: number,
  conversionRatio = 1,
): OvertimeEntry {
  return {
    id,
    user_id: 'user-1',
    duty_date: '2026-12-11',
    start_time: null,
    end_time: null,
    hours_rendered,
    credited_hours: calculateOvertimeCredit(hours_rendered, conversionRatio),
    notes: null,
    created_at: '2026-12-11T00:00:00.000Z',
    updated_at: '2026-12-11T00:00:00.000Z',
  };
}

function makeMakeup(id: string, hours_rendered: number): MakeupDutyEntry {
  return {
    id,
    user_id: 'user-1',
    duty_date: '2026-12-12',
    hours_rendered,
    notes: null,
    created_at: '2026-12-12T00:00:00.000Z',
    updated_at: '2026-12-12T00:00:00.000Z',
  };
}

describe('calculateOvertimeCredit', () => {
  it('converts rendered hours using configured ratio without float drift', () => {
    expect(calculateOvertimeCredit(2, 1)).toBe(2);
    expect(calculateOvertimeCredit(1.5, 1.5)).toBe(2.25);
    expect(calculateOvertimeCredit(3, 0.5)).toBe(1.5);
    expect(calculateOvertimeCredit(0, 1)).toBe(0);
  });

  it('rejects negative hours or non-positive conversion ratios', () => {
    expect(() => calculateOvertimeCredit(-1, 1)).toThrow(RangeError);
    expect(() => calculateOvertimeCredit(2, 0)).toThrow(RangeError);
    expect(() => calculateOvertimeCredit(2, -0.5)).toThrow(RangeError);
  });
});

describe('calculateDutyBalance', () => {
  it('handles zero incidents and zero credits', () => {
    const balance = calculateDutyBalance({
      incidents: [],
      overtimeEntries: [],
      makeupDutyEntries: [],
    });

    expect(balance.accumulatedPenalties).toBe(0);
    expect(balance.overtimeCredits).toBe(0);
    expect(balance.completedMakeupHours).toBe(0);
    expect(balance.remainingMakeupHours).toBe(0);
    expect(balance.surplusCredits).toBe(0);
    expect(balance.counts.totalIncidents).toBe(0);
  });

  it('calculates multiple absences accurately', () => {
    const balance = calculateDutyBalance({
      incidents: [
        makeIncident('1', 'UEA', 4),
        makeIncident('2', 'UEA', 4),
        makeIncident('3', 'EA', 2),
      ],
      overtimeEntries: [],
      makeupDutyEntries: [],
    });

    expect(balance.accumulatedPenalties).toBe(10);
    expect(balance.remainingMakeupHours).toBe(10);
    expect(balance.surplusCredits).toBe(0);
    expect(balance.counts.totalAbsences).toBe(3);
    expect(balance.counts.totalLates).toBe(0);
  });

  it('calculates multiple lates accurately', () => {
    const balance = calculateDutyBalance({
      incidents: [
        makeIncident('1', 'LATE_10M', 2),
        makeIncident('2', 'LATE_10M', 2),
        makeIncident('3', 'LATE_1H', 3),
      ],
      overtimeEntries: [],
      makeupDutyEntries: [],
    });

    expect(balance.accumulatedPenalties).toBe(7);
    expect(balance.remainingMakeupHours).toBe(7);
    expect(balance.counts.totalLates).toBe(3);
    expect(balance.penaltiesByCategory.LATE_10M).toEqual({ count: 2, hours: 4 });
    expect(balance.penaltiesByCategory.LATE_1H).toEqual({ count: 1, hours: 3 });
  });

  it('handles mixed incident categories with partial overtime and completed make-up duties', () => {
    const balance = calculateDutyBalance({
      incidents: [
        makeIncident('1', 'UEA', 4),
        makeIncident('2', 'LATE_10M', 2),
        makeIncident('3', 'FTP', 1.5),
        makeIncident('4', 'UT', 1.25),
      ],
      overtimeEntries: [makeOvertime('ot-1', 2.5, 1)],
      makeupDutyEntries: [makeMakeup('mk-1', 3.25)],
    });

    expect(balance.accumulatedPenalties).toBe(8.75);
    expect(balance.totalOvertimeRendered).toBe(2.5);
    expect(balance.overtimeCredits).toBe(2.5);
    expect(balance.completedMakeupHours).toBe(3.25);
    expect(balance.totalCredits).toBe(5.75);
    expect(balance.remainingMakeupHours).toBe(3);
    expect(balance.surplusCredits).toBe(0);
    expect(balance.counts).toEqual({
      totalIncidents: 4,
      totalLates: 1,
      totalAbsences: 1,
      totalOtherIncidents: 2,
      overtimeEntries: 1,
      makeupDutyEntries: 1,
    });
  });

  it('never silently discards excess credits and reports surplus separately', () => {
    const balance = calculateDutyBalance({
      incidents: [makeIncident('1', 'LATE_10M', 2)],
      overtimeEntries: [makeOvertime('ot-1', 2, 1.5)],
      makeupDutyEntries: [makeMakeup('mk-1', 1.5)],
    });

    expect(balance.accumulatedPenalties).toBe(2);
    expect(balance.overtimeCredits).toBe(3);
    expect(balance.completedMakeupHours).toBe(1.5);
    expect(balance.totalCredits).toBe(4.5);
    expect(balance.rawNetHours).toBe(-2.5);
    expect(balance.remainingMakeupHours).toBe(0);
    expect(balance.surplusCredits).toBe(2.5);
    expect(balance.formulaSummary).toContain('2.5h surplus credit');
  });

  it('updates balance accurately when incidents are edited or deleted', () => {
    const initial = [
      makeIncident('1', 'UEA', 4),
      makeIncident('2', 'LATE_10M', 2),
    ];

    expect(
      calculateDutyBalance({
        incidents: initial,
        overtimeEntries: [makeOvertime('ot-1', 1, 1)],
        makeupDutyEntries: [],
      }).remainingMakeupHours,
    ).toBe(5);

    // Edited incident 1 from 4h to 2h
    const afterEdit = [
      makeIncident('1', 'LATE_10M', 2),
      makeIncident('2', 'LATE_10M', 2),
    ];
    expect(
      calculateDutyBalance({
        incidents: afterEdit,
        overtimeEntries: [makeOvertime('ot-1', 1, 1)],
        makeupDutyEntries: [],
      }).remainingMakeupHours,
    ).toBe(3);

    // Deleted incident 2
    const afterDelete = [afterEdit[0]];
    expect(
      calculateDutyBalance({
        incidents: afterDelete,
        overtimeEntries: [makeOvertime('ot-1', 1, 1)],
        makeupDutyEntries: [],
      }).remainingMakeupHours,
    ).toBe(1);
  });

  it('preserves historical snapshots across policy changes until explicit recalculation', () => {
    const policyV1 = resolveEffectivePolicy({
      template: { id: 'tpl-1', name: 'Policy v1' },
      presetRules: [{ incident_type: 'UEA', make_up_hours: 4 }],
    });
    const policyV2 = resolveEffectivePolicy({
      template: { id: 'tpl-2', name: 'Policy v2' },
      presetRules: [{ incident_type: 'UEA', make_up_hours: 6 }],
    });

    const oldPenalty = calculateIncidentPenalty('UEA', policyV1);
    const oldIncident = makeIncident(
      'old-1',
      'UEA',
      oldPenalty.calculatedHours,
      oldPenalty.policySnapshot.multiplier_hours,
    );

    const newPenalty = calculateIncidentPenalty('UEA', policyV2);
    const newIncident = makeIncident(
      'new-1',
      'UEA',
      newPenalty.calculatedHours,
      newPenalty.policySnapshot.multiplier_hours,
    );

    // Historical incident keeps 4h while new incident uses 6h
    const beforeRecalc = calculateDutyBalance({
      incidents: [oldIncident, newIncident],
      overtimeEntries: [],
      makeupDutyEntries: [],
    });
    expect(beforeRecalc.accumulatedPenalties).toBe(10);

    // Explicit recalculation updates both to Policy v2 (6h each = 12h)
    const batch = recalculateIncidentsBatch([oldIncident, newIncident], policyV2);
    const afterRecalc = calculateDutyBalance({
      incidents: batch.updated.map((u) => ({
        incident_type: u.incident_type,
        calculated_hours: u.calculated_hours,
      })),
      overtimeEntries: [],
      makeupDutyEntries: [],
    });
    expect(afterRecalc.accumulatedPenalties).toBe(12);
  });
});
