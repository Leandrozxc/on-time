import { describe, expect, it } from 'vitest';
import {
  buildActivityFeed,
  calculateObligationPace,
  getSemesterDeadlineStatus,
} from '@/domain/activity';
import type { Incident, MakeupDutyEntry, OvertimeEntry } from '@/types/database';

const incidentA: Incident = {
  id: 'inc-1',
  user_id: 'u1',
  incident_date: '2026-12-10',
  incident_type: 'UEA',
  calculated_hours: 4,
  policy_snapshot: {
    policy_template_id: 'tpl-1',
    policy_name: 'Provisional Standard Policy',
    incident_type: 'UEA',
    multiplier_hours: 4,
    source: 'preset',
    snapshot_at: '2026-12-10T00:00:00.000Z',
  },
  notes: 'Sick day',
  created_at: '2026-12-10T08:00:00.000Z',
  updated_at: '2026-12-10T08:00:00.000Z',
};

const overtimeSameDayLater: OvertimeEntry = {
  id: 'ot-1',
  user_id: 'u1',
  duty_date: '2026-12-10',
  start_time: '14:00',
  end_time: '16:00',
  hours_rendered: 2,
  credited_hours: 2,
  notes: null,
  created_at: '2026-12-10T16:00:00.000Z',
  updated_at: '2026-12-10T16:00:00.000Z',
};

const makeupNewest: MakeupDutyEntry = {
  id: 'mk-1',
  user_id: 'u1',
  duty_date: '2026-12-12',
  hours_rendered: 1.5,
  notes: 'Weekend duty',
  created_at: '2026-12-12T12:00:00.000Z',
  updated_at: '2026-12-12T12:00:00.000Z',
};

describe('buildActivityFeed', () => {
  it('merges and sorts records descending by date and createdAt', () => {
    const feed = buildActivityFeed({
      incidents: [incidentA],
      overtimeEntries: [overtimeSameDayLater],
      makeupDutyEntries: [makeupNewest],
    });

    expect(feed.map((i) => i.id)).toEqual(['makeup-mk-1', 'overtime-ot-1', 'incident-inc-1']);
    expect(feed[0]).toMatchObject({ hoursLabel: '-1.5h', tone: 'credit', href: '/makeup' });
    expect(feed[1]).toMatchObject({ hoursLabel: '-2h credit', tone: 'credit', href: '/overtime' });
    expect(feed[2]).toMatchObject({ hoursLabel: '+4h', tone: 'penalty', href: '/incidents' });
  });

  it('respects the limit parameter', () => {
    const feed = buildActivityFeed({
      incidents: [incidentA],
      overtimeEntries: [overtimeSameDayLater],
      makeupDutyEntries: [makeupNewest],
      limit: 2,
    });
    expect(feed).toHaveLength(2);
  });
});

describe('calculateObligationPace', () => {
  it('computes weekly pace for future semester end date', () => {
    const pace = calculateObligationPace(6, '2026-12-31', new Date('2026-12-17T10:00:00Z'));
    expect(pace).toEqual({
      daysRemaining: 14,
      weeksRemaining: 2,
      hoursPerWeek: 3,
    });
  });

  it('returns null when remaining hours is 0 or semester end is past/missing', () => {
    expect(calculateObligationPace(0, '2026-12-31', new Date('2026-12-17T10:00:00Z'))).toBeNull();
    expect(calculateObligationPace(4, '2026-12-10', new Date('2026-12-17T10:00:00Z'))).toBeNull();
    expect(calculateObligationPace(4, null, new Date('2026-12-17T10:00:00Z'))).toBeNull();
  });
});

describe('getSemesterDeadlineStatus', () => {
  const ref = new Date('2026-12-17T10:00:00Z');

  it('distinguishes unset, future, today, and past semester end dates', () => {
    expect(getSemesterDeadlineStatus(null, ref)).toBe('unset');
    expect(getSemesterDeadlineStatus('', ref)).toBe('unset');
    expect(getSemesterDeadlineStatus('2026-12-25', ref)).toBe('future');
    expect(getSemesterDeadlineStatus('2026-12-17', ref)).toBe('today');
    expect(getSemesterDeadlineStatus('2026-12-10', ref)).toBe('past');
  });
});
