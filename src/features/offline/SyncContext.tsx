import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthContext';
import { loadRecordsCache } from '@/lib/offlineCache';
import {
  enqueueOfflineItem,
  loadQueue,
  removeQueueItem,
  saveQueue,
  type NewOfflineQueueInput,
  type OfflineQueueItem,
} from '@/lib/offlineQueue';
import { createIncident } from '@/services/incidents';
import { createMakeupDutyEntry } from '@/services/makeup';
import { createOvertimeEntry } from '@/services/overtime';

export interface SyncContextValue {
  isOnline: boolean;
  queue: OfflineQueueItem[];
  pendingCount: number;
  failedCount: number;
  isSyncing: boolean;
  lastSyncedAt: string | null;
  markSynced: (timestampIso?: string) => void;
  enqueue: (input: NewOfflineQueueInput) => OfflineQueueItem | null;
  syncNow: () => Promise<void>;
  discardItem: (id: string) => void;
}

const DEFAULT_SYNC_CONTEXT: SyncContextValue = {
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  queue: [],
  pendingCount: 0,
  failedCount: 0,
  isSyncing: false,
  lastSyncedAt: null,
  markSynced: () => {},
  enqueue: () => null,
  syncNow: async () => {},
  discardItem: () => {},
};

export const SyncContext = createContext<SyncContextValue>(DEFAULT_SYNC_CONTEXT);

export function SyncProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.id ?? null;

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [queue, setQueue] = useState<OfflineQueueItem[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const syncingRef = useRef(false);

  useEffect(() => {
    if (!userId) {
      setQueue([]);
      setLastSyncedAt(null);
      return;
    }
    setQueue(loadQueue(userId));
    const cached = loadRecordsCache(userId);
    setLastSyncedAt(cached?.lastSyncedAt || null);
  }, [userId]);

  const markSynced = useCallback((timestampIso?: string) => {
    setLastSyncedAt(timestampIso ?? new Date().toISOString());
  }, []);

  const syncNow = useCallback(async () => {
    if (!userId || syncingRef.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsOnline(false);
      return;
    }

    const currentQueue = loadQueue(userId);
    if (currentQueue.length === 0) return;

    syncingRef.current = true;
    setIsSyncing(true);
    let workingQueue = [...currentQueue];
    let syncedAny = false;

    try {
      for (const item of currentQueue) {
        workingQueue = workingQueue.map((entry) =>
          entry.id === item.id ? { ...entry, status: 'syncing' as const } : entry,
        );
        saveQueue(userId, workingQueue);
        setQueue(workingQueue);

        try {
          if (item.kind === 'incident') {
            await createIncident({
              id: item.id,
              userId,
              ...item.payload,
            });
          } else if (item.kind === 'overtime') {
            await createOvertimeEntry({
              id: item.id,
              userId,
              ...item.payload,
            });
          } else {
            await createMakeupDutyEntry({
              id: item.id,
              userId,
              ...item.payload,
            });
          }

          workingQueue = removeQueueItem(userId, item.id);
          setQueue(workingQueue);
          syncedAny = true;
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Unable to sync entry.';
          workingQueue = workingQueue.map((entry) =>
            entry.id === item.id
              ? {
                  ...entry,
                  status: 'failed' as const,
                  attempts: entry.attempts + 1,
                  lastError: message,
                }
              : entry,
          );
          saveQueue(userId, workingQueue);
          setQueue(workingQueue);
        }
      }

      if (syncedAny) {
        setLastSyncedAt(new Date().toISOString());
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['incidents', userId] }),
          queryClient.invalidateQueries({ queryKey: ['overtime', userId] }),
          queryClient.invalidateQueries({ queryKey: ['makeup', userId] }),
        ]);
      }
    } finally {
      syncingRef.current = false;
      setIsSyncing(false);
    }
  }, [userId, queryClient]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    function handleOnline() {
      setIsOnline(true);
      void syncNow();
    }

    function handleOffline() {
      setIsOnline(false);
    }

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [syncNow]);

  useEffect(() => {
    if (userId && isOnline && loadQueue(userId).length > 0) {
      void syncNow();
    }
  }, [userId, isOnline, syncNow]);

  const enqueue = useCallback(
    (input: NewOfflineQueueInput): OfflineQueueItem | null => {
      if (!userId) return null;
      const item = enqueueOfflineItem(userId, input);
      setQueue(loadQueue(userId));
      return item;
    },
    [userId],
  );

  const discardItem = useCallback(
    (id: string) => {
      if (!userId) return;
      const next = removeQueueItem(userId, id);
      setQueue(next);
    },
    [userId],
  );

  const value = useMemo<SyncContextValue>(() => {
    const failedCount = queue.filter((item) => item.status === 'failed').length;
    return {
      isOnline,
      queue,
      pendingCount: queue.length,
      failedCount,
      isSyncing,
      lastSyncedAt,
      markSynced,
      enqueue,
      syncNow,
      discardItem,
    };
  }, [isOnline, queue, isSyncing, lastSyncedAt, markSynced, enqueue, syncNow, discardItem]);

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}

export function useSync(): SyncContextValue {
  return useContext(SyncContext);
}
