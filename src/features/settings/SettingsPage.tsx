import { useState } from 'react';
import { Database, RefreshCw } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { OfflineSyncSection } from '@/features/offline/OfflineSyncSection';
import { PolicySettingsSection } from '@/features/policies/PolicySettingsSection';
import { ProfileSection } from '@/features/profile/ProfileSection';
import {
  checkSupabaseConnection,
  getSupabaseConfigStatus,
  type SupabaseConnectionResult,
} from '@/lib/supabase';

export function SettingsPage() {
  const configStatus = getSupabaseConfigStatus();
  const [checking, setChecking] = useState(false);
  const [connectionResult, setConnectionResult] = useState<SupabaseConnectionResult | null>(null);

  async function handleCheckConnection() {
    setChecking(true);
    try {
      const result = await checkSupabaseConnection();
      setConnectionResult(result);
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title="Settings"
        description="Manage your profile, department policy rules, and offline sync."
      />

      <Separator />

      <ProfileSection />

      <PolicySettingsSection />

      <OfflineSyncSection />

      {import.meta.env.DEV ? (
        <section
          aria-labelledby="backend-connection-heading"
          className="rounded-xl border border-border bg-surface p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted text-foreground">
                <Database className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h2 id="backend-connection-heading" className="text-base font-semibold text-foreground">
                  Backend Connection
                </h2>
                <p className="text-xs text-muted-foreground">Supabase environment configuration</p>
              </div>
            </div>

            <Badge variant={configStatus.configured ? 'success' : 'warning'}>
              {configStatus.configured ? 'Configured' : 'Pending Setup'}
            </Badge>
          </div>

          {configStatus.configured ? (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Project URL:{' '}
                <code className="rounded bg-muted px-1.5 py-0.5 text-xs text-foreground">
                  {configStatus.url}
                </code>
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <Button
                  variant="outline"
                  onClick={handleCheckConnection}
                  disabled={checking}
                >
                  <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>{checking ? 'Checking...' : 'Check Connection'}</span>
                </Button>

                {connectionResult ? (
                  <Badge
                    variant={
                      connectionResult.status === 'connected'
                        ? 'success'
                        : connectionResult.status === 'error'
                          ? 'destructive'
                          : 'secondary'
                    }
                  >
                    {connectionResult.message}
                  </Badge>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="space-y-2 text-sm text-muted-foreground">
              <p>
                Missing environment variables:{' '}
                <code className="rounded bg-muted px-1.5 py-0.5 text-xs text-foreground">
                  {configStatus.missing.join(', ')}
                </code>
              </p>
              <p className="leading-relaxed">
                Copy <code className="rounded bg-muted px-1.5 py-0.5 text-xs text-foreground">.env.example</code>{' '}
                to <code className="rounded bg-muted px-1.5 py-0.5 text-xs text-foreground">.env.local</code>{' '}
                and add your Supabase project URL and public anon key before Phase 2 authentication setup.
              </p>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
