import { formatHours, fromCentiHours, roundHours, toCentiHours } from '@/domain/hours';
import { INCIDENT_CATEGORY_META, INCIDENT_TYPE_LIST } from '@/domain/policy';
import type { Incident, IncidentType, MakeupDutyEntry, OvertimeEntry } from '@/types/database';

export function calculateOvertimeCredit(
  hoursRendered: number,
  conversionRatio: number,
): number {
  if (!Number.isFinite(hoursRendered) || hoursRendered < 0) {
    throw new RangeError('Overtime hours rendered must be zero or positive.');
  }
  if (!Number.isFinite(conversionRatio) || conversionRatio <= 0) {
    throw new RangeError('Overtime conversion ratio must be greater than zero.');
  }
  return roundHours(hoursRendered * conversionRatio);
}

export interface CategoryPenaltySummary {
  count: number;
  hours: number;
}

export interface BalanceCounts {
  totalIncidents: number;
  totalLates: number;
  totalAbsences: number;
  totalOtherIncidents: number;
  overtimeEntries: number;
  makeupDutyEntries: number;
}

export interface BalanceBreakdown {
  accumulatedPenalties: number;
  totalOvertimeRendered: number;
  overtimeCredits: number;
  completedMakeupHours: number;
  totalCredits: number;
  rawNetHours: number;
  remainingMakeupHours: number;
  surplusCredits: number;
  counts: BalanceCounts;
  penaltiesByCategory: Record<IncidentType, CategoryPenaltySummary>;
  formulaSummary: string;
}

export interface CalculateDutyBalanceInput {
  incidents: readonly Pick<Incident, 'incident_type' | 'calculated_hours'>[];
  overtimeEntries: readonly Pick<OvertimeEntry, 'hours_rendered' | 'credited_hours'>[];
  makeupDutyEntries: readonly Pick<MakeupDutyEntry, 'hours_rendered'>[];
}

export function calculateDutyBalance({
  incidents,
  overtimeEntries,
  makeupDutyEntries,
}: CalculateDutyBalanceInput): BalanceBreakdown {
  const categoryCentis: Record<IncidentType, { count: number; centis: number }> = {
    EA: { count: 0, centis: 0 },
    UEA: { count: 0, centis: 0 },
    LATE_10M: { count: 0, centis: 0 },
    LATE_1H: { count: 0, centis: 0 },
    FTP: { count: 0, centis: 0 },
    UT: { count: 0, centis: 0 },
  };

  let penaltiesCentis = 0;
  let totalLates = 0;
  let totalAbsences = 0;
  let totalOtherIncidents = 0;

  for (const incident of incidents) {
    const centis = toCentiHours(incident.calculated_hours);
    penaltiesCentis += centis;

    const cat = categoryCentis[incident.incident_type];
    cat.count += 1;
    cat.centis += centis;

    const group = INCIDENT_CATEGORY_META[incident.incident_type].group;
    if (group === 'late') {
      totalLates += 1;
    } else if (group === 'absence') {
      totalAbsences += 1;
    } else {
      totalOtherIncidents += 1;
    }
  }

  let overtimeRenderedCentis = 0;
  let overtimeCreditsCentis = 0;
  for (const entry of overtimeEntries) {
    overtimeRenderedCentis += toCentiHours(entry.hours_rendered);
    overtimeCreditsCentis += toCentiHours(entry.credited_hours);
  }

  let completedMakeupCentis = 0;
  for (const entry of makeupDutyEntries) {
    completedMakeupCentis += toCentiHours(entry.hours_rendered);
  }

  const totalCreditsCentis = overtimeCreditsCentis + completedMakeupCentis;
  const rawNetCentis = penaltiesCentis - totalCreditsCentis;
  const remainingCentis = Math.max(0, rawNetCentis);
  const surplusCentis = Math.max(0, -rawNetCentis);

  const penaltiesByCategory = {} as Record<IncidentType, CategoryPenaltySummary>;
  for (const type of INCIDENT_TYPE_LIST) {
    penaltiesByCategory[type] = {
      count: categoryCentis[type].count,
      hours: fromCentiHours(categoryCentis[type].centis),
    };
  }

  const accumulatedPenalties = fromCentiHours(penaltiesCentis);
  const totalOvertimeRendered = fromCentiHours(overtimeRenderedCentis);
  const overtimeCredits = fromCentiHours(overtimeCreditsCentis);
  const completedMakeupHours = fromCentiHours(completedMakeupCentis);
  const totalCredits = fromCentiHours(totalCreditsCentis);
  const rawNetHours = fromCentiHours(rawNetCentis);
  const remainingMakeupHours = fromCentiHours(remainingCentis);
  const surplusCredits = fromCentiHours(surplusCentis);

  const baseFormula = `${formatHours(accumulatedPenalties)}h penalties - ${formatHours(overtimeCredits)}h overtime credits - ${formatHours(completedMakeupHours)}h completed make-up`;
  const formulaSummary =
    surplusCredits > 0
      ? `${baseFormula} = 0h remaining (${formatHours(surplusCredits)}h surplus credit)`
      : `${baseFormula} = ${formatHours(remainingMakeupHours)}h remaining`;

  return {
    accumulatedPenalties,
    totalOvertimeRendered,
    overtimeCredits,
    completedMakeupHours,
    totalCredits,
    rawNetHours,
    remainingMakeupHours,
    surplusCredits,
    counts: {
      totalIncidents: incidents.length,
      totalLates,
      totalAbsences,
      totalOtherIncidents,
      overtimeEntries: overtimeEntries.length,
      makeupDutyEntries: makeupDutyEntries.length,
    },
    penaltiesByCategory,
    formulaSummary,
  };
}
