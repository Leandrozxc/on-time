import { format, isValid, parseISO } from 'date-fns';
import { roundHours } from '@/domain/hours';

export function getTodayIsoDate(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function formatDisplayDate(isoDate: string): string {
  const parsed = parseISO(isoDate);
  if (!isValid(parsed)) {
    return isoDate;
  }
  return format(parsed, 'MMM d, yyyy');
}

function parseTimeToMinutes(value: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours * 60 + minutes;
}

export function calculateHoursBetweenTimes(startTime: string, endTime: string): number | null {
  const startMinutes = parseTimeToMinutes(startTime);
  const endMinutes = parseTimeToMinutes(endTime);
  if (startMinutes === null || endMinutes === null) {
    return null;
  }
  if (endMinutes <= startMinutes) {
    return null;
  }
  return roundHours((endMinutes - startMinutes) / 60);
}
