import { describe, expect, it } from 'vitest';
import {
  analyzeHistoricalRates,
  buildEndOfMonthProjection,
  buildEndOfSemesterProjection,
  buildProjectionSeries,
  simulateScenario,
} from '@/domain/forecast';
import { resolveEffectivePolicy } from '@/domain/policy';

describe('forecasting domain engine', () => {
  it('returns none confidence and zero rates when history is empty', () => {
    const rates = analyzeHistoricalRates({
      incidents: [],
      overtimeEntries: [],
      makeupDutyEntries: [],
      referenceDate: new Date('2026-12-17T00:00:00Z'),
    });

    expect(rates).toEqual({
      observationStartIso: null,
      observedDays: 0,
      weeklyPenaltyRate: 0,
      weeklyCreditRate: 0,
      dailyPenaltyRate: 0,
      dailyCreditRate: 0,
      dataConfidence: 'none',
    });
  });

  it('computes historical weekly and daily rates across observed window', () => {
    // Dec 4 to Dec 17 inclusive = 14 days (2 weeks)
    const rates = analyzeHistoricalRates({
      incidents: [{ incident_date: '2026-12-04', calculated_hours: 4 }],
      overtimeEntries: [{ duty_date: '2026-12-10', credited_hours: 1.5 }],
      makeupDutyEntries: [{ duty_date: '2026-12-15', hours_rendered: 0.5 }],
      referenceDate: new Date('2026-12-17T00:00:00Z'),
    });

    expect(rates.observationStartIso).toBe('2026-12-04');
    expect(rates.observedDays).toBe(14);
    expect(rates.weeklyPenaltyRate).toBe(2);
    expect(rates.weeklyCreditRate).toBe(1);
    expect(rates.dataConfidence).toBe('moderate');
  });

  it('builds end-of-month and end-of-semester projections cleanly', () => {
    const rates = analyzeHistoricalRates({
      incidents: [{ incident_date: '2026-12-04', calculated_hours: 4 }],
      overtimeEntries: [{ duty_date: '2026-12-10', credited_hours: 2 }],
      makeupDutyEntries: [],
      referenceDate: new Date('2026-12-17T00:00:00Z'),
    });

    const eom = buildEndOfMonthProjection({
      currentBalance: { rawNetHours: 2 },
      rates,
      referenceDate: new Date('2026-12-17T00:00:00Z'),
    });

    expect(eom.targetDateIso).toBe('2026-12-31');
    expect(eom.daysAhead).toBe(14);
    // +4 penalties, -2 credits over 14 days -> 2 + 4 - 2 = 4h
    expect(eom.projectedRemainingHours).toBe(4);

    expect(
      buildEndOfSemesterProjection({
        currentBalance: { rawNetHours: 2 },
        rates,
        semesterEndIso: null,
        referenceDate: new Date('2026-12-17T00:00:00Z'),
      }),
    ).toBeNull();

    expect(
      buildEndOfSemesterProjection({
        currentBalance: { rawNetHours: 2 },
        rates,
        semesterEndIso: '2026-12-01',
        referenceDate: new Date('2026-12-17T00:00:00Z'),
      }),
    ).toBeNull();

    const eos = buildEndOfSemesterProjection({
      currentBalance: { rawNetHours: 2 },
      rates,
      semesterEndIso: '2027-01-14',
      referenceDate: new Date('2026-12-17T00:00:00Z'),
    });
    expect(eos?.daysAhead).toBe(28);
    expect(eos?.projectedRemainingHours).toBe(6);
  });

  it('simulates scenarios without mutating actual balance and respects unconfirmed flags', () => {
    const confirmedPolicy = resolveEffectivePolicy({
      template: { id: 'tpl-1', name: 'Standard' },
      presetRules: [
        { incident_type: 'UEA', make_up_hours: 4 },
        { incident_type: 'LATE_10M', make_up_hours: 2 },
      ],
    });

    const result = simulateScenario({
      currentBalance: { rawNetHours: 4, remainingMakeupHours: 4 },
      effectivePolicy: confirmedPolicy,
      conversionRatio: 1.5,
      scenario: {
        additionalLates: 1, // +2h
        additionalAbsences: 1, // +4h
        additionalOvertimeHours: 2, // -3h credit
        additionalMakeupHours: 5, // -5h
      },
    });

    // Net change = 6 - 3 - 5 = -2 -> 4 - 2 = 2h
    expect(result.additionalPenaltyHours).toBe(6);
    expect(result.additionalOvertimeCredits).toBe(3);
    expect(result.simulatedRemainingHours).toBe(2);
    expect(result.simulatedSurplusCredits).toBe(0);
    expect(result.deltaFromActual).toBe(-2);
    expect(result.unconfirmedLateMultiplier).toBe(false);
    expect(result.unconfirmedAbsenceMultiplier).toBe(false);

    // Surplus simulation
    const surplusResult = simulateScenario({
      currentBalance: { rawNetHours: 2, remainingMakeupHours: 2 },
      effectivePolicy: confirmedPolicy,
      conversionRatio: 1,
      scenario: {
        additionalLates: 0,
        additionalAbsences: 0,
        additionalOvertimeHours: 3,
        additionalMakeupHours: 1,
      },
    });
    expect(surplusResult.simulatedRemainingHours).toBe(0);
    expect(surplusResult.simulatedSurplusCredits).toBe(2);

    // Unconfirmed policy guard
    const unconfirmedPolicy = resolveEffectivePolicy({
      template: null,
      presetRules: [],
    });
    const unconfirmedSim = simulateScenario({
      currentBalance: { rawNetHours: 2, remainingMakeupHours: 2 },
      effectivePolicy: unconfirmedPolicy,
      conversionRatio: 1,
      scenario: {
        additionalLates: 2,
        additionalAbsences: 1,
        additionalOvertimeHours: 0,
        additionalMakeupHours: 0,
      },
    });
    expect(unconfirmedSim.unconfirmedLateMultiplier).toBe(true);
    expect(unconfirmedSim.unconfirmedAbsenceMultiplier).toBe(true);
    expect(unconfirmedSim.additionalPenaltyHours).toBe(0);
  });

  it('builds chronological chart projection points', () => {
    const rates = analyzeHistoricalRates({
      incidents: [],
      overtimeEntries: [],
      makeupDutyEntries: [],
    });
    const series = buildProjectionSeries({
      currentBalance: { rawNetHours: 4 },
      rates,
      scenarioDeltaNet: -2,
      endOfMonthDate: new Date('2026-12-31T00:00:00Z'),
      semesterEndDate: new Date('2027-01-31T00:00:00Z'),
      referenceDate: new Date('2026-12-10T00:00:00Z'),
    });

    expect(series.map((p) => p.label)).toEqual([
      'Today',
      'Dec 24',
      'End of Month',
      'End of Semester',
    ]);
    expect(series[0]).toMatchObject({ projectedRemaining: 4, simulatedRemaining: 2 });
  });

  it('excludes future-dated records, floors integer counts, and provides month-end fallback point', () => {
    const rates = analyzeHistoricalRates({
      incidents: [
        { incident_date: '2026-12-10', calculated_hours: 4 },
        { incident_date: '2026-12-25', calculated_hours: 12 }, // Future relative to Dec 17
      ],
      overtimeEntries: [{ duty_date: '2026-12-28', credited_hours: 8 }],
      makeupDutyEntries: [],
      referenceDate: new Date('2026-12-17T00:00:00Z'),
    });

    // Only Dec 10 incident counts: Dec 10..17 inclusive = 8 days, 4h total => 0.5h/day => 3.5h/week
    expect(rates.observedDays).toBe(8);
    expect(rates.weeklyPenaltyRate).toBe(3.5);
    expect(rates.weeklyCreditRate).toBe(0);

    // Flooring fractional late/absence counts
    const confirmedPolicy = resolveEffectivePolicy({
      template: { id: 'tpl-1', name: 'Standard' },
      presetRules: [
        { incident_type: 'UEA', make_up_hours: 4 },
        { incident_type: 'LATE_10M', make_up_hours: 2 },
      ],
    });
    const flooredSim = simulateScenario({
      currentBalance: { rawNetHours: 0, remainingMakeupHours: 0 },
      effectivePolicy: confirmedPolicy,
      conversionRatio: 1,
      scenario: {
        additionalLates: 1.9,
        additionalAbsences: 0.7,
        additionalOvertimeHours: 0,
        additionalMakeupHours: 0,
      },
    });
    expect(flooredSim.additionalPenaltyHours).toBe(2);

    // Month-end fallback adds +30d milestone when today is end of month with no semester end
    const monthEndSeries = buildProjectionSeries({
      currentBalance: { rawNetHours: 2 },
      rates,
      scenarioDeltaNet: 0,
      endOfMonthDate: new Date('2026-12-31T00:00:00Z'),
      semesterEndDate: null,
      referenceDate: new Date('2026-12-31T00:00:00Z'),
    });
    expect(monthEndSeries).toHaveLength(2);
    expect(monthEndSeries[0].label).toBe('Today');
    expect(monthEndSeries[1].label).toBe('Jan 30');
  });
});
