import { beforeEach, describe, expect, it } from 'vitest';
import { clearRecordsCache, loadRecordsCache, saveRecordsCache } from '@/lib/offlineCache';

describe('offlineCache', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('saves, loads, and clears user-scoped cached records', () => {
    saveRecordsCache('user-a', {
      incidents: [],
      overtimeEntries: [],
      makeupDutyEntries: [],
      policyTemplates: [],
      userSettings: null,
      lastSyncedAt: '2026-12-17T08:00:00.000Z',
    });

    expect(loadRecordsCache('user-b')).toBeNull();
    expect(loadRecordsCache('user-a')).toMatchObject({
      lastSyncedAt: '2026-12-17T08:00:00.000Z',
      incidents: [],
    });

    clearRecordsCache('user-a');
    expect(loadRecordsCache('user-a')).toBeNull();
  });
});
