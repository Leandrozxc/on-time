import { AlertTriangle, CloudOff, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSync } from '@/features/offline/SyncContext';
import { cn } from '@/lib/utils';

export function SyncStatusBanner() {
  const { isOnline, pendingCount, failedCount, isSyncing, syncNow } = useSync();

  if (isOnline && pendingCount === 0 && !isSyncing) {
    return null;
  }

  const tone = !isOnline ? 'warning' : failedCount > 0 ? 'destructive' : 'info';

  return (
    <div
      role={tone === 'destructive' ? 'alert' : 'status'}
      aria-live="polite"
      className={cn(
        'mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm shadow-[var(--shadow-xs)] animate-fade-in',
        tone === 'warning' && 'border-warning-border bg-warning-surface text-warning',
        tone === 'destructive' &&
          'border-destructive-border bg-destructive-surface text-destructive',
        tone === 'info' && 'border-info-border bg-info-surface text-info',
      )}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {!isOnline ? (
          <CloudOff className="h-4 w-4 shrink-0" aria-hidden="true" />
        ) : failedCount > 0 && !isSyncing ? (
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <RefreshCw
            className={cn('h-4 w-4 shrink-0', isSyncing && 'animate-spin')}
            aria-hidden="true"
          />
        )}
        <p className="text-xs sm:text-sm leading-snug">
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
          <RefreshCw
            className={cn('h-3.5 w-3.5', isSyncing && 'animate-spin')}
            aria-hidden="true"
          />
          <span>{failedCount > 0 ? 'Retry sync' : 'Sync now'}</span>
        </Button>
      ) : null}
    </div>
  );
}
