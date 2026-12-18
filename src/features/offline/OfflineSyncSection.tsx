import { useEffect, useState } from 'react';
import { Cloud, CloudOff, Download, RefreshCw, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { useSync } from '@/features/offline/SyncContext';
import { usePwaInstall } from '@/features/offline/usePwaInstall';
import type { OfflineQueueItem } from '@/lib/offlineQueue';

function describeQueueItem(item: OfflineQueueItem): string {
  if (item.kind === 'incident') {
    return `Incident (${item.payload.incidentType}) · ${item.payload.incidentDate}`;
  }
  if (item.kind === 'overtime') {
    return `Overtime (${item.payload.hoursRendered}h) · ${item.payload.dutyDate}`;
  }
  return `Make-Up (${item.payload.hoursRendered}h) · ${item.payload.dutyDate}`;
}

export function OfflineSyncSection() {
  const { isOnline, queue, pendingCount, isSyncing, lastSyncedAt, syncNow, discardItem } =
    useSync();
  const { canInstall, isInstalled, promptInstall } = usePwaInstall();
  const [confirmDiscardId, setConfirmDiscardId] = useState<string | null>(null);

  useEffect(() => {
    if (!confirmDiscardId) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setConfirmDiscardId(null);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [confirmDiscardId]);

  return (
    <section
      aria-labelledby="offline-pwa-heading"
      className="rounded-xl border border-border bg-surface p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted text-foreground">
            {isOnline ? (
              <Cloud className="h-4 w-4" aria-hidden="true" />
            ) : (
              <CloudOff className="h-4 w-4 text-warning" aria-hidden="true" />
            )}
          </div>
          <div>
            <h2 id="offline-pwa-heading" className="text-base font-semibold text-foreground">
              Offline &amp; App Installation
            </h2>
            <p className="text-xs text-muted-foreground">
              {lastSyncedAt
                ? `Last synced: ${new Date(lastSyncedAt).toLocaleString()}`
                : 'No cloud sync recorded yet'}
            </p>
          </div>
        </div>

        <Badge variant={isOnline ? 'success' : 'warning'}>
          {isOnline ? 'Online' : 'Offline'}
        </Badge>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <span className="text-muted-foreground">
          Pending sync queue: <strong className="text-foreground">{pendingCount}</strong>
        </span>

        <div className="flex flex-wrap items-center gap-2">
          {pendingCount > 0 && isOnline ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSyncing}
              onClick={() => void syncNow()}
            >
              <RefreshCw
                className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{isSyncing ? 'Syncing...' : 'Sync now'}</span>
            </Button>
          ) : null}

          {isInstalled ? (
            <Badge variant="secondary">Installed App</Badge>
          ) : canInstall ? (
            <Button type="button" size="sm" onClick={() => void promptInstall()}>
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Install App</span>
            </Button>
          ) : null}
        </div>
      </div>

      {queue.length > 0 ? (
        <>
          <Separator />
          <ul className="divide-y divide-border rounded-lg border border-border">
            {queue.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 p-3 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-foreground">{describeQueueItem(item)}</span>
                    <Badge
                      variant={
                        item.status === 'failed'
                          ? 'destructive'
                          : item.status === 'syncing'
                            ? 'default'
                            : 'warning'
                      }
                    >
                      {item.status}
                    </Badge>
                  </div>
                  {item.lastError ? (
                    <p className="text-destructive">{item.lastError}</p>
                  ) : null}
                </div>

                {confirmDiscardId === item.id ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      aria-label={`Confirm discard queued ${item.kind}`}
                      onClick={() => {
                        discardItem(item.id);
                        setConfirmDiscardId(null);
                      }}
                    >
                      Confirm
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setConfirmDiscardId(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Discard queued ${item.kind}`}
                    onClick={() => setConfirmDiscardId(item.id)}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" aria-hidden="true" />
                    <span>Discard</span>
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
