import { differenceInCalendarDays, isValid, parseISO, startOfDay } from 'date-fns';
import { formatHours, roundHours } from '@/domain/hours';
import { INCIDENT_CATEGORY_META } from '@/domain/policy';
import type { Incident, MakeupDutyEntry, OvertimeEntry } from '@/types/database';

export interface ActivityItem {
  id: string;
  kind: 'incident' | 'overtime' | 'makeup';
  date: string;
  createdAt: string;
  title: string;
  detail: string;
  hoursLabel: string;
  tone: 'penalty' | 'credit';
  href: string;
}

export interface BuildActivityFeedInput {
  incidents: readonly Incident[];
  overtimeEntries: readonly OvertimeEntry[];
  makeupDutyEntries: readonly MakeupDutyEntry[];
  limit?: number;
}

export function buildActivityFeed({
  incidents,
  overtimeEntries,
  makeupDutyEntries,
  limit = 10,
}: BuildActivityFeedInput): ActivityItem[] {
  const items: ActivityItem[] = [];

  for (const incident of incidents) {
    const meta = INCIDENT_CATEGORY_META[incident.incident_type];
    items.push({
      id: `incident-${incident.id}`,
      kind: 'incident',
      date: incident.incident_date,
      createdAt: incident.created_at,
      title: meta.shortLabel,
      detail: incident.notes
        ? incident.notes
        : `Policy: ${incident.policy_snapshot.policy_name}`,
      hoursLabel: `+${formatHours(incident.calculated_hours)}h`,
      tone: 'penalty',
      href: '/incidents',
    });
  }

  for (const entry of overtimeEntries) {
    const renderedDetail = `${formatHours(entry.hours_rendered)}h rendered`;
    items.push({
      id: `overtime-${entry.id}`,
      kind: 'overtime',
      date: entry.duty_date,
      createdAt: entry.created_at,
      title: 'Overtime Credit',
      detail: entry.notes ? `${renderedDetail} · ${entry.notes}` : renderedDetail,
      hoursLabel: `-${formatHours(entry.credited_hours)}h credit`,
      tone: 'credit',
      href: '/overtime',
    });
  }

  for (const entry of makeupDutyEntries) {
    items.push({
      id: `makeup-${entry.id}`,
      kind: 'makeup',
      date: entry.duty_date,
      createdAt: entry.created_at,
      title: 'Completed Make-Up Duty',
      detail: entry.notes ? entry.notes : 'Make-up duty session',
      hoursLabel: `-${formatHours(entry.hours_rendered)}h`,
      tone: 'credit',
      href: '/makeup',
    });
  }

  items.sort((a, b) => {
    const dateCmp = b.date.localeCompare(a.date);
    if (dateCmp !== 0) return dateCmp;
    return b.createdAt.localeCompare(a.createdAt);
  });

  return limit > 0 ? items.slice(0, limit) : [];
}

export interface ObligationPace {
  daysRemaining: number;
  weeksRemaining: number;
  hoursPerWeek: number;
}

export type SemesterDeadlineStatus = 'unset' | 'future' | 'today' | 'past';

export function getSemesterDeadlineStatus(
  semesterEndIso: string | null | undefined,
  referenceDate: Date = new Date(),
): SemesterDeadlineStatus {
  if (!semesterEndIso) {
    return 'unset';
  }

  const end = parseISO(semesterEndIso);
  if (!isValid(end)) {
    return 'unset';
  }

  const daysRemaining = differenceInCalendarDays(startOfDay(end), startOfDay(referenceDate));
  if (daysRemaining > 0) return 'future';
  if (daysRemaining === 0) return 'today';
  return 'past';
}

export function calculateObligationPace(
  remainingHours: number,
  semesterEndIso: string | null,
  referenceDate: Date = new Date(),
): ObligationPace | null {
  if (!Number.isFinite(remainingHours) || remainingHours <= 0 || !semesterEndIso) {
    return null;
  }

  const end = parseISO(semesterEndIso);
  if (!isValid(end)) {
    return null;
  }

  const daysRemaining = differenceInCalendarDays(end, referenceDate);
  if (daysRemaining <= 0) {
    return null;
  }

  const weeksRemaining = Math.max(1, roundHours(daysRemaining / 7));
  const hoursPerWeek = roundHours(remainingHours / weeksRemaining);

  return {
    daysRemaining,
    weeksRemaining,
    hoursPerWeek,
  };
}
