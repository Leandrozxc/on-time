import { CloudOff, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSync } from '@/features/offline/SyncContext';

export function SyncStatusBanner() {
  const { isOnline, pendingCount, failedCount, isSyncing, syncNow } = useSync();

  if (isOnline && pendingCount === 0 && !isSyncing) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 text-sm"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {!isOnline ? (
          <CloudOff className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
        ) : (
          <RefreshCw
            className={`h-4 w-4 shrink-0 text-accent ${isSyncing ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
        )}
        <p className="text-xs sm:text-sm text-foreground leading-snug">
          {!isOnline ? (
            <>
              <strong>Offline</strong> — viewing cached records.
              {pendingCount > 0
                ? ` ${pendingCount} local entry(s) queued to sync.`
                : ' New entries will be queued locally.'}
            </>
          ) : isSyncing ? (
            <>Syncing {pendingCount} queued entry(s) to cloud...</>
          ) : failedCount > 0 ? (
            <>
              {failedCount} queued entry(s) failed to sync ({pendingCount} total in queue).
            </>
          ) : (
            <>{pendingCount} queued entry(s) waiting to sync.</>
          )}
        </p>
      </div>

      {isOnline && pendingCount > 0 ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isSyncing}
          onClick={() => void syncNow()}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>{failedCount > 0 ? 'Retry sync' : 'Sync now'}</span>
        </Button>
      ) : null}
    </div>
  );
}
