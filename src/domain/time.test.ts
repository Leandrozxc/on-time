import { describe, expect, it } from 'vitest';
import { calculateHoursBetweenTimes, formatDisplayDate } from '@/domain/time';

describe('time helpers', () => {
  it('calculates positive duration between valid HH:mm times', () => {
    expect(calculateHoursBetweenTimes('08:00', '10:30')).toBe(2.5);
    expect(calculateHoursBetweenTimes('13:15:00', '14:30:00')).toBe(1.25);
  });

  it('returns null when end time is equal to or before start time or invalid', () => {
    expect(calculateHoursBetweenTimes('10:00', '10:00')).toBeNull();
    expect(calculateHoursBetweenTimes('14:00', '12:00')).toBeNull();
    expect(calculateHoursBetweenTimes('', '12:00')).toBeNull();
  });

  it('formats ISO date strings cleanly and leaves invalid strings unchanged', () => {
    expect(formatDisplayDate('2026-12-17')).toBe('Dec 17, 2026');
    expect(formatDisplayDate('not-a-date')).toBe('not-a-date');
  });
});
