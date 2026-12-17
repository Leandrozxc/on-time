import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearQueue,
  enqueueOfflineItem,
  isNetworkError,
  loadQueue,
  removeQueueItem,
} from '@/lib/offlineQueue';

describe('offlineQueue', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('enqueues items with unique IDs and supports removal and clearing', () => {
    const item = enqueueOfflineItem('user-1', {
      kind: 'makeup',
      payload: {
        dutyDate: '2026-12-17',
        hoursRendered: 2,
        notes: 'Afternoon duty',
      },
    });

    expect(item.id).toBeTruthy();
    expect(item.status).toBe('pending');
    expect(loadQueue('user-1')).toHaveLength(1);
    expect(loadQueue('user-2')).toHaveLength(0);

    removeQueueItem('user-1', item.id);
    expect(loadQueue('user-1')).toHaveLength(0);

    enqueueOfflineItem('user-1', {
      kind: 'overtime',
      payload: {
        dutyDate: '2026-12-17',
        hoursRendered: 1,
        creditedHours: 1,
      },
    });
    clearQueue('user-1');
    expect(loadQueue('user-1')).toHaveLength(0);
  });

  it('detects common fetch network error messages', () => {
    expect(isNetworkError(new TypeError('Failed to fetch'))).toBe(true);
    expect(isNetworkError(new Error('NetworkError when attempting to fetch resource.'))).toBe(
      true,
    );
    expect(isNetworkError(new Error('RLS permission denied'))).toBe(false);
  });
});
