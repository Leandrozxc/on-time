import {
  addDays,
  differenceInCalendarDays,
  endOfMonth,
  format,
  isValid,
  parseISO,
  startOfDay,
} from 'date-fns';
import { calculateOvertimeCredit, type BalanceBreakdown } from '@/domain/calculator';
import { roundHours, sumHours } from '@/domain/hours';
import type { EffectivePolicy } from '@/domain/policy';
import type { Incident, MakeupDutyEntry, OvertimeEntry } from '@/types/database';

export type ForecastConfidence = 'none' | 'low' | 'moderate' | 'high';

export interface HistoricalRates {
  observationStartIso: string | null;
  observedDays: number;
  weeklyPenaltyRate: number;
  weeklyCreditRate: number;
  dailyPenaltyRate: number;
  dailyCreditRate: number;
  dataConfidence: ForecastConfidence;
}

export interface AnalyzeHistoricalRatesInput {
  incidents: readonly Pick<Incident, 'incident_date' | 'calculated_hours'>[];
  overtimeEntries: readonly Pick<OvertimeEntry, 'duty_date' | 'credited_hours'>[];
  makeupDutyEntries: readonly Pick<MakeupDutyEntry, 'duty_date' | 'hours_rendered'>[];
  semesterStart?: string | null;
  referenceDate?: Date;
}

function parseValidDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const parsed = parseISO(iso);
  return isValid(parsed) ? startOfDay(parsed) : null;
}

export function analyzeHistoricalRates({
  incidents,
  overtimeEntries,
  makeupDutyEntries,
  semesterStart = null,
  referenceDate = new Date(),
}: AnalyzeHistoricalRatesInput): HistoricalRates {
  const refDay = startOfDay(referenceDate);

  const historicalIncidents = incidents.filter((i) => {
    const d = parseValidDate(i.incident_date);
    return d !== null && d <= refDay;
  });
  const historicalOvertime = overtimeEntries.filter((o) => {
    const d = parseValidDate(o.duty_date);
    return d !== null && d <= refDay;
  });
  const historicalMakeup = makeupDutyEntries.filter((m) => {
    const d = parseValidDate(m.duty_date);
    return d !== null && d <= refDay;
  });

  const hasAnyRecords =
    historicalIncidents.length > 0 ||
    historicalOvertime.length > 0 ||
    historicalMakeup.length > 0;

  if (!hasAnyRecords) {
    return {
      observationStartIso: null,
      observedDays: 0,
      weeklyPenaltyRate: 0,
      weeklyCreditRate: 0,
      dailyPenaltyRate: 0,
      dailyCreditRate: 0,
      dataConfidence: 'none',
    };
  }

  let earliest: Date | null = null;
  const candidateDates: Array<string> = [
    ...historicalIncidents.map((i) => i.incident_date),
    ...historicalOvertime.map((o) => o.duty_date),
    ...historicalMakeup.map((m) => m.duty_date),
  ];

  for (const iso of candidateDates) {
    const d = parseValidDate(iso);
    if (d && (!earliest || d < earliest)) {
      earliest = d;
    }
  }

  const semStart = parseValidDate(semesterStart);
  if (semStart && semStart <= refDay && (!earliest || semStart < earliest)) {
    earliest = semStart;
  }

  const startDay = earliest ?? refDay;
  const observedDays = Math.max(1, differenceInCalendarDays(refDay, startDay) + 1);

  const totalPenalties = sumHours(historicalIncidents.map((i) => i.calculated_hours));
  const totalCredits = sumHours([
    ...historicalOvertime.map((o) => o.credited_hours),
    ...historicalMakeup.map((m) => m.hours_rendered),
  ]);

  const rawDailyPenalty = totalPenalties / observedDays;
  const rawDailyCredit = totalCredits / observedDays;

  let dataConfidence: ForecastConfidence = 'low';
  if (observedDays >= 45) {
    dataConfidence = 'high';
  } else if (observedDays >= 14) {
    dataConfidence = 'moderate';
  }

  return {
    observationStartIso: format(startDay, 'yyyy-MM-dd'),
    observedDays,
    weeklyPenaltyRate: roundHours(rawDailyPenalty * 7),
    weeklyCreditRate: roundHours(rawDailyCredit * 7),
    dailyPenaltyRate: Number(rawDailyPenalty.toFixed(4)),
    dailyCreditRate: Number(rawDailyCredit.toFixed(4)),
    dataConfidence,
  };
}

export interface DateProjection {
  label: string;
  targetDateIso: string;
  daysAhead: number;
  projectedAdditionalPenalties: number;
  projectedAdditionalCredits: number;
  projectedRawNetHours: number;
  projectedRemainingHours: number;
  projectedSurplusCredits: number;
}

export interface ProjectBalanceToDateInput {
  label: string;
  currentBalance: Pick<BalanceBreakdown, 'rawNetHours'>;
  rates: HistoricalRates;
  targetDate: Date;
  referenceDate?: Date;
}

export function projectBalanceToDate({
  label,
  currentBalance,
  rates,
  targetDate,
  referenceDate = new Date(),
}: ProjectBalanceToDateInput): DateProjection {
  const refDay = startOfDay(referenceDate);
  const targetDay = startOfDay(targetDate);
  const daysAhead = Math.max(0, differenceInCalendarDays(targetDay, refDay));

  const projectedAdditionalPenalties = roundHours(rates.dailyPenaltyRate * daysAhead);
  const projectedAdditionalCredits = roundHours(rates.dailyCreditRate * daysAhead);
  const projectedRawNetHours = roundHours(
    currentBalance.rawNetHours + projectedAdditionalPenalties - projectedAdditionalCredits,
  );

  return {
    label,
    targetDateIso: format(targetDay, 'yyyy-MM-dd'),
    daysAhead,
    projectedAdditionalPenalties,
    projectedAdditionalCredits,
    projectedRawNetHours,
    projectedRemainingHours: projectedRawNetHours > 0 ? projectedRawNetHours : 0,
    projectedSurplusCredits: projectedRawNetHours < 0 ? roundHours(-projectedRawNetHours) : 0,
  };
}

export function buildEndOfMonthProjection({
  currentBalance,
  rates,
  referenceDate = new Date(),
}: {
  currentBalance: Pick<BalanceBreakdown, 'rawNetHours'>;
  rates: HistoricalRates;
  referenceDate?: Date;
}): DateProjection {
  return projectBalanceToDate({
    label: 'End of Month',
    currentBalance,
    rates,
    targetDate: endOfMonth(referenceDate),
    referenceDate,
  });
}

export function buildEndOfSemesterProjection({
  currentBalance,
  rates,
  semesterEndIso,
  referenceDate = new Date(),
}: {
  currentBalance: Pick<BalanceBreakdown, 'rawNetHours'>;
  rates: HistoricalRates;
  semesterEndIso: string | null | undefined;
  referenceDate?: Date;
}): DateProjection | null {
  const targetDay = parseValidDate(semesterEndIso);
  if (!targetDay) return null;

  const refDay = startOfDay(referenceDate);
  if (targetDay < refDay) return null;

  return projectBalanceToDate({
    label: 'End of Semester',
    currentBalance,
    rates,
    targetDate: targetDay,
    referenceDate: refDay,
  });
}

export interface ScenarioInputs {
  additionalLates: number;
  additionalAbsences: number;
  additionalOvertimeHours: number;
  additionalMakeupHours: number;
}

export interface ScenarioResult {
  additionalPenaltyHours: number;
  additionalOvertimeCredits: number;
  additionalMakeupHours: number;
  deltaNetHours: number;
  simulatedRawNetHours: number;
  simulatedRemainingHours: number;
  simulatedSurplusCredits: number;
  deltaFromActual: number;
  unconfirmedLateMultiplier: boolean;
  unconfirmedAbsenceMultiplier: boolean;
}

export function simulateScenario({
  currentBalance,
  effectivePolicy,
  conversionRatio,
  scenario,
}: {
  currentBalance: Pick<BalanceBreakdown, 'rawNetHours' | 'remainingMakeupHours'>;
  effectivePolicy: EffectivePolicy;
  conversionRatio: number;
  scenario: ScenarioInputs;
}): ScenarioResult {
  const lateRule = effectivePolicy.rules.LATE_10M;
  const absenceRule = effectivePolicy.rules.UEA;

  const unconfirmedLateMultiplier =
    lateRule.source === 'unconfirmed' || lateRule.multiplierHours === null;
  const unconfirmedAbsenceMultiplier =
    absenceRule.source === 'unconfirmed' || absenceRule.multiplierHours === null;

  const safeLates = Number.isFinite(scenario.additionalLates)
    ? Math.floor(Math.max(0, scenario.additionalLates))
    : 0;
  const safeAbsences = Number.isFinite(scenario.additionalAbsences)
    ? Math.floor(Math.max(0, scenario.additionalAbsences))
    : 0;
  const safeOt = Number.isFinite(scenario.additionalOvertimeHours)
    ? Math.max(0, scenario.additionalOvertimeHours)
    : 0;
  const safeMakeup = Number.isFinite(scenario.additionalMakeupHours)
    ? Math.max(0, scenario.additionalMakeupHours)
    : 0;

  const latePenalties =
    !unconfirmedLateMultiplier && lateRule.multiplierHours !== null
      ? roundHours(safeLates * lateRule.multiplierHours)
      : 0;
  const absencePenalties =
    !unconfirmedAbsenceMultiplier && absenceRule.multiplierHours !== null
      ? roundHours(safeAbsences * absenceRule.multiplierHours)
      : 0;

  const additionalPenaltyHours = sumHours([latePenalties, absencePenalties]);
  const additionalOvertimeCredits = calculateOvertimeCredit(safeOt, conversionRatio);
  const additionalMakeupHours = roundHours(safeMakeup);

  const deltaNetHours = roundHours(
    additionalPenaltyHours - additionalOvertimeCredits - additionalMakeupHours,
  );
  const simulatedRawNetHours = roundHours(currentBalance.rawNetHours + deltaNetHours);
  const simulatedRemainingHours = simulatedRawNetHours > 0 ? simulatedRawNetHours : 0;
  const simulatedSurplusCredits =
    simulatedRawNetHours < 0 ? roundHours(-simulatedRawNetHours) : 0;

  return {
    additionalPenaltyHours,
    additionalOvertimeCredits,
    additionalMakeupHours,
    deltaNetHours,
    simulatedRawNetHours,
    simulatedRemainingHours,
    simulatedSurplusCredits,
    deltaFromActual: roundHours(simulatedRemainingHours - currentBalance.remainingMakeupHours),
    unconfirmedLateMultiplier,
    unconfirmedAbsenceMultiplier,
  };
}

export interface ProjectionChartPoint {
  label: string;
  dateIso: string;
  projectedRemaining: number;
  simulatedRemaining: number;
}

export function buildProjectionSeries({
  currentBalance,
  rates,
  scenarioDeltaNet,
  endOfMonthDate,
  semesterEndDate,
  referenceDate = new Date(),
}: {
  currentBalance: Pick<BalanceBreakdown, 'rawNetHours'>;
  rates: HistoricalRates;
  scenarioDeltaNet: number;
  endOfMonthDate: Date;
  semesterEndDate: Date | null;
  referenceDate?: Date;
}): ProjectionChartPoint[] {
  const refDay = startOfDay(referenceDate);
  const eomDay = startOfDay(endOfMonthDate);

  const milestones: Array<{ label: string; date: Date }> = [{ label: 'Today', date: refDay }];

  const twoWeeksOut = addDays(refDay, 14);
  if (twoWeeksOut < eomDay) {
    milestones.push({ label: format(twoWeeksOut, 'MMM d'), date: twoWeeksOut });
  }

  if (eomDay > refDay) {
    milestones.push({ label: 'End of Month', date: eomDay });
  }

  if (semesterEndDate) {
    const semDay = startOfDay(semesterEndDate);
    if (semDay > refDay && differenceInCalendarDays(semDay, eomDay) !== 0) {
      milestones.push({ label: 'End of Semester', date: semDay });
    }
  }

  if (milestones.length === 1) {
    const fallbackDate = addDays(refDay, 30);
    milestones.push({ label: format(fallbackDate, 'MMM d'), date: fallbackDate });
  }

  milestones.sort((a, b) => a.date.getTime() - b.date.getTime());

  return milestones.map((m) => {
    const baseline = projectBalanceToDate({
      label: m.label,
      currentBalance,
      rates,
      targetDate: m.date,
      referenceDate: refDay,
    });
    const simRaw = roundHours(baseline.projectedRawNetHours + scenarioDeltaNet);
    return {
      label: m.label,
      dateIso: baseline.targetDateIso,
      projectedRemaining: baseline.projectedRemainingHours,
      simulatedRemaining: simRaw > 0 ? simRaw : 0,
    };
  });
}
