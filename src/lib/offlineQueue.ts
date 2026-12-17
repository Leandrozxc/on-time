import type { IncidentType, PolicySnapshot } from '@/types/database';

export interface IncidentQueuePayload {
  incidentDate: string;
  incidentType: IncidentType;
  calculatedHours: number;
  policySnapshot: PolicySnapshot;
  notes?: string | null;
}

export interface OvertimeQueuePayload {
  dutyDate: string;
  startTime?: string | null;
  endTime?: string | null;
  hoursRendered: number;
  creditedHours: number;
  notes?: string | null;
}

export interface MakeupQueuePayload {
  dutyDate: string;
  hoursRendered: number;
  notes?: string | null;
}

export type OfflineQueueItem =
  | {
      id: string;
      userId: string;
      kind: 'incident';
      payload: IncidentQueuePayload;
      status: 'pending' | 'syncing' | 'failed';
      attempts: number;
      lastError: string | null;
      createdAt: string;
    }
  | {
      id: string;
      userId: string;
      kind: 'overtime';
      payload: OvertimeQueuePayload;
      status: 'pending' | 'syncing' | 'failed';
      attempts: number;
      lastError: string | null;
      createdAt: string;
    }
  | {
      id: string;
      userId: string;
      kind: 'makeup';
      payload: MakeupQueuePayload;
      status: 'pending' | 'syncing' | 'failed';
      attempts: number;
      lastError: string | null;
      createdAt: string;
    };

export type NewOfflineQueueInput =
  | { kind: 'incident'; payload: IncidentQueuePayload }
  | { kind: 'overtime'; payload: OvertimeQueuePayload }
  | { kind: 'makeup'; payload: MakeupQueuePayload };

const QUEUE_KEY_PREFIX = 'dutytrack:queue:';

function queueKey(userId: string): string {
  return `${QUEUE_KEY_PREFIX}${userId}`;
}

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function isNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  if (!(err instanceof Error)) {
    return false;
  }
  const msg = err.message.toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('fetch failed')
  );
}

export function loadQueue(userId: string): OfflineQueueItem[] {
  if (!userId || typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(queueKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineQueueItem[]) : [];
  } catch {
    return [];
  }
}

export function saveQueue(userId: string, items: OfflineQueueItem[]): void {
  if (!userId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(queueKey(userId), JSON.stringify(items));
  } catch {
    // Ignore storage errors
  }
}

export function enqueueOfflineItem(
  userId: string,
  input: NewOfflineQueueInput,
): OfflineQueueItem {
  const existing = loadQueue(userId);
  const item: OfflineQueueItem = {
    id: generateUuid(),
    userId,
    status: 'pending',
    attempts: 0,
    lastError: null,
    createdAt: new Date().toISOString(),
    ...input,
  };
  saveQueue(userId, [...existing, item]);
  return item;
}

export function removeQueueItem(userId: string, id: string): OfflineQueueItem[] {
  const next = loadQueue(userId).filter((item) => item.id !== id);
  saveQueue(userId, next);
  return next;
}

export function clearQueue(userId: string): void {
  if (!userId || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(queueKey(userId));
  } catch {
    // Ignore storage errors
  }
}
