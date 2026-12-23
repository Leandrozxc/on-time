import { useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Plus, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { formatHours } from '@/domain/hours';
import {
  INCIDENT_CATEGORY_META,
  INCIDENT_TYPE_LIST,
  calculateIncidentPenalty,
} from '@/domain/policy';
import { formatDisplayDate, getTodayIsoDate } from '@/domain/time';
import { useAuth } from '@/features/auth/AuthContext';
import { useSync } from '@/features/offline/SyncContext';
import { BalanceStrip } from '@/features/records/BalanceStrip';
import { LogTypeSwitcher } from '@/features/records/LogTypeSwitcher';
import { RecordActions } from '@/features/records/RecordActions';
import { useDutyRecords } from '@/features/records/useDutyRecords';
import { toFriendlyError } from '@/lib/friendlyErrors';
import { isNetworkError, type OfflineQueueItem } from '@/lib/offlineQueue';
import { cn } from '@/lib/utils';
import {
  createIncident,
  deleteIncident,
  updateIncident,
} from '@/services/incidents';
import type { Incident, IncidentType } from '@/types/database';

export function IncidentsPage() {
  const { user } = useAuth();
  const { isOnline, queue, enqueue } = useSync();
  const queryClient = useQueryClient();
  const { incidents, effectivePolicy, balance, isLoading, error } = useDutyRecords();

  const pendingIncidents = useMemo(
    () =>
      queue.filter(
        (item): item is Extract<OfflineQueueItem, { kind: 'incident' }> =>
          item.kind === 'incident',
      ),
    [queue],
  );

  const [editingIncident, setEditingIncident] = useState<Incident | null>(null);
  const [incidentDate, setIncidentDate] = useState<string>(() => getTodayIsoDate());
  const [incidentType, setIncidentType] = useState<IncidentType>('UEA');
  const [notes, setNotes] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [queuedMessage, setQueuedMessage] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | IncidentType>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [mobileFormOpen, setMobileFormOpen] = useState<boolean>(false);
  const formSectionRef = useRef<HTMLDivElement | null>(null);
  const primaryInputRef = useRef<HTMLInputElement | null>(null);

  const filteredIncidents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return incidents.filter((incident) => {
      if (categoryFilter !== 'ALL' && incident.incident_type !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      const meta = INCIDENT_CATEGORY_META[incident.incident_type];
      return (
        incident.incident_date.toLowerCase().includes(q) ||
        formatDisplayDate(incident.incident_date).toLowerCase().includes(q) ||
        meta.label.toLowerCase().includes(q) ||
        (incident.notes ?? '').toLowerCase().includes(q) ||
        incident.policy_snapshot.policy_name.toLowerCase().includes(q)
      );
    });
  }, [incidents, categoryFilter, searchQuery]);

  const hasActiveFilter = categoryFilter !== 'ALL' || searchQuery.trim() !== '';

  const selectedRule = effectivePolicy.rules[incidentType];
  const isKeepingHistoricalSnapshot =
    Boolean(editingIncident) && editingIncident?.incident_type === incidentType;
  const isBlockedByUnconfirmed =
    !isKeepingHistoricalSnapshot &&
    (selectedRule.source === 'unconfirmed' || selectedRule.multiplierHours === null);

  function resetForm() {
    setEditingIncident(null);
    setIncidentDate(getTodayIsoDate());
    setIncidentType('UEA');
    setNotes('');
    setFormError(null);
  }

  const saveMutation = useMutation({
    mutationFn: async (): Promise<{ queuedOffline: boolean }> => {
      if (!user) throw new Error('You must be signed in.');

      if (editingIncident) {
        const useHistoricalSnapshot = editingIncident.incident_type === incidentType;
        const penalty = useHistoricalSnapshot
          ? {
              calculatedHours: editingIncident.calculated_hours,
              policySnapshot: editingIncident.policy_snapshot,
            }
          : calculateIncidentPenalty(incidentType, effectivePolicy);

        await updateIncident({
          userId: user.id,
          id: editingIncident.id,
          incidentDate,
          incidentType,
          calculatedHours: penalty.calculatedHours,
          policySnapshot: penalty.policySnapshot,
          notes,
        });
        return { queuedOffline: false };
      }

      const penalty = calculateIncidentPenalty(incidentType, effectivePolicy);
      const payload = {
        incidentDate,
        incidentType,
        calculatedHours: penalty.calculatedHours,
        policySnapshot: penalty.policySnapshot,
        notes: notes.trim() ? notes.trim() : null,
      };

      if (!isOnline) {
        enqueue({ kind: 'incident', payload });
        return { queuedOffline: true };
      }

      try {
        await createIncident({
          userId: user.id,
          ...payload,
        });
        return { queuedOffline: false };
      } catch (err) {
        if (isNetworkError(err)) {
          enqueue({ kind: 'incident', payload });
          return { queuedOffline: true };
        }
        throw err;
      }
    },
    onSuccess: (result) => {
      const wasEdit = Boolean(editingIncident);
      resetForm();
      if (result.queuedOffline) {
        setQueuedMessage(
          'Saved on this device — it will upload automatically when you\u2019re back online.',
        );
        return;
      }
      void queryClient.invalidateQueries({ queryKey: ['incidents', user?.id] });
      setSuccessMessage(wasEdit ? 'Incident updated.' : 'Incident logged.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!user) throw new Error('You must be signed in.');
      await deleteIncident(user.id, id);
    },
    onSuccess: (_data, deletedId) => {
      void queryClient.invalidateQueries({ queryKey: ['incidents', user?.id] });
      setConfirmDeleteId(null);
      if (editingIncident?.id === deletedId) {
        resetForm();
      }
      setSuccessMessage('Incident deleted.');
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setSuccessMessage(null);
    setQueuedMessage(null);
    deleteMutation.reset();

    if (!incidentDate) {
      setFormError('Select an incident date.');
      return;
    }

    if (isBlockedByUnconfirmed) {
      setFormError('Configure a multiplier for this category in Policy Settings first.');
      return;
    }

    saveMutation.mutate();
  }

  function startEdit(incident: Incident) {
    setEditingIncident(incident);
    setIncidentDate(incident.incident_date);
    setIncidentType(incident.incident_type);
    setNotes(incident.notes ?? '');
    setFormError(null);
    setSuccessMessage(null);
    setQueuedMessage(null);
    setConfirmDeleteId(null);
    saveMutation.reset();
    deleteMutation.reset();
    setMobileFormOpen(true);
    if (typeof formSectionRef.current?.scrollIntoView === 'function') {
      formSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    primaryInputRef.current?.focus();
  }

  function handleFormKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === 'Escape' && editingIncident) {
      event.preventDefault();
      resetForm();
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Incidents"
        description="Record lates or absences and see how many make-up hours they add."
        action={
          <Button
            type="button"
            variant={mobileFormOpen || editingIncident ? 'outline' : 'accent'}
            size="sm"
            className="lg:hidden"
            onClick={() => setMobileFormOpen((prev) => !prev)}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{mobileFormOpen || editingIncident ? 'Hide form' : 'Add late / absence'}</span>
          </Button>
        }
      />

      <LogTypeSwitcher active="incident" />

      <BalanceStrip balance={balance} isLoading={isLoading} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_1fr] lg:items-start">
        <Card
          ref={formSectionRef}
          role="region"
          aria-labelledby="incident-form-heading"
          className={cn(
            'p-5 sm:p-6 space-y-4 lg:sticky lg:top-6',
            !mobileFormOpen && !editingIncident && 'hidden lg:block',
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <h2
              id="incident-form-heading"
              className="text-base font-semibold tracking-tight text-foreground"
            >
              {editingIncident ? 'Edit Incident' : 'Log an Incident'}
            </h2>
            {editingIncident ? (
              <Button type="button" variant="ghost" size="sm" onClick={resetForm}>
                Cancel edit
              </Button>
            ) : null}
          </div>

          {formError ? <Alert variant="destructive">{formError}</Alert> : null}
          {saveMutation.error ? (
            <Alert variant="destructive">
              {toFriendlyError(saveMutation.error, 'Unable to save incident.')}
            </Alert>
          ) : null}
          {successMessage ? <Alert variant="success">{successMessage}</Alert> : null}
          {queuedMessage ? <Alert variant="info">{queuedMessage}</Alert> : null}

          <form
            onSubmit={handleSubmit}
            onKeyDown={handleFormKeyDown}
            className="space-y-4"
            noValidate
          >
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
              <div className="space-y-1.5">
                <Label htmlFor="incident-date">Incident date</Label>
                <Input
                  ref={primaryInputRef}
                  id="incident-date"
                  type="date"
                  value={incidentDate}
                  onChange={(e) => setIncidentDate(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="incident-category">Category</Label>
                <Select
                  id="incident-category"
                  value={incidentType}
                  onChange={(e) => setIncidentType(e.target.value as IncidentType)}
                >
                  {INCIDENT_TYPE_LIST.map((type) => {
                    const meta = INCIDENT_CATEGORY_META[type];
                    const rule = effectivePolicy.rules[type];
                    const suffix =
                      rule.multiplierHours !== null
                        ? `${formatHours(rule.multiplierHours)}h`
                        : 'Unconfirmed';
                    return (
                      <option key={type} value={type}>
                        {meta.label} — {suffix}
                      </option>
                    );
                  })}
                </Select>
              </div>
            </div>

            {isBlockedByUnconfirmed ? (
              <Alert variant="warning">
                <strong>{INCIDENT_CATEGORY_META[incidentType].label}</strong> doesn&apos;t have a
                confirmed hour value yet.{' '}
                <Link to="/settings" className="font-medium underline underline-offset-4">
                  Configure in Settings
                </Link>{' '}
                before logging this category.
              </Alert>
            ) : (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface-subtle px-3.5 py-2.5 animate-fade-in">
                <div className="min-w-0 space-y-0.5">
                  <span className="block text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    {isKeepingHistoricalSnapshot && editingIncident
                      ? 'Saved rate retained'
                      : 'Make-up hours added'}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {isKeepingHistoricalSnapshot && editingIncident
                      ? editingIncident.policy_snapshot.policy_name
                      : effectivePolicy.policyName}
                  </span>
                </div>
                <span className="shrink-0 text-lg font-semibold tabular-nums text-warning">
                  +
                  {formatHours(
                    isKeepingHistoricalSnapshot && editingIncident
                      ? editingIncident.calculated_hours
                      : selectedRule.multiplierHours!,
                  )}
                  h
                </span>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="incident-notes">Notes or reason (optional)</Label>
              <Input
                id="incident-notes"
                type="text"
                placeholder="e.g., Traffic delay, medical note"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <div className="flex justify-end pt-1">
              <Button
                type="submit"
                disabled={saveMutation.isPending || isBlockedByUnconfirmed}
                className="w-full sm:w-auto"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>
                  {saveMutation.isPending
                    ? 'Saving...'
                    : editingIncident
                      ? 'Save changes'
                      : 'Log incident'}
                </span>
              </Button>
            </div>
          </form>
        </Card>

        <section aria-labelledby="incident-history-heading" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2
              id="incident-history-heading"
              className="text-base font-semibold tracking-tight text-foreground"
            >
              Incident History
            </h2>
            <span className="text-xs text-muted-foreground tabular-nums">
              {hasActiveFilter
                ? `${filteredIncidents.length} of ${incidents.length} record(s)`
                : `${incidents.length} record(s)`}
              {pendingIncidents.length > 0 ? ` · ${pendingIncidents.length} pending` : ''}
            </span>
          </div>

          {incidents.length > 0 ? (
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Select
                aria-label="Filter incidents by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | IncidentType)}
              >
                <option value="ALL">All categories</option>
                {INCIDENT_TYPE_LIST.map((type) => (
                  <option key={type} value={type}>
                    {INCIDENT_CATEGORY_META[type].label}
                  </option>
                ))}
              </Select>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  type="search"
                  aria-label="Search incidents"
                  placeholder="Search notes, date, or policy..."
                  className="pl-9"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>
          ) : null}

          {!isOnline && incidents.length > 0 ? (
            <p className="text-xs text-muted-foreground">
              Requires connection to edit or delete synced records.
            </p>
          ) : null}

          {error ? <Alert variant="destructive">{toFriendlyError(error)}</Alert> : null}
          {deleteMutation.error ? (
            <Alert variant="destructive">
              {toFriendlyError(deleteMutation.error, 'Unable to delete incident.')}
            </Alert>
          ) : null}

          {isLoading ? (
            <Card className="divide-y divide-border overflow-hidden">
              <span className="sr-only">Loading incidents...</span>
              {Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="p-4 space-y-2">
                  <Skeleton className="h-4 w-44" />
                  <Skeleton className="h-3 w-56" />
                </div>
              ))}
            </Card>
          ) : incidents.length === 0 && pendingIncidents.length === 0 ? (
            <EmptyState
              icon={<AlertCircle className="h-5 w-5" />}
              title="No incidents recorded yet"
              description="When you log a late or absence, its date, reason, and make-up hours will appear here."
            />
          ) : filteredIncidents.length === 0 && pendingIncidents.length === 0 ? (
            <EmptyState
              compact
              title="No matching records"
              action={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setCategoryFilter('ALL');
                    setSearchQuery('');
                  }}
                >
                  Clear filter
                </Button>
              }
            />
          ) : (
            <Card className="overflow-hidden">
              <ul className="divide-y divide-border">
                {pendingIncidents.map((item) => {
                  const meta = INCIDENT_CATEGORY_META[item.payload.incidentType];
                  return (
                    <li
                      key={`pending-${item.id}`}
                      className="flex flex-col gap-2 bg-muted/30 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-foreground">
                            {formatDisplayDate(item.payload.incidentDate)}
                          </span>
                          <Badge variant="secondary">{meta.shortLabel}</Badge>
                          <Badge variant={item.status === 'failed' ? 'destructive' : 'warning'}>
                            {item.status === 'failed' ? 'Sync failed' : 'Pending sync'}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {item.payload.notes
                            ? `${item.payload.notes} · ${item.payload.policySnapshot.policy_name}`
                            : item.payload.policySnapshot.policy_name}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-3 sm:justify-end shrink-0">
                        <span className="text-sm font-semibold tabular-nums text-warning">
                          +{formatHours(item.payload.calculatedHours)}h
                        </span>
                        <span className="text-xs text-muted-foreground">Saved locally</span>
                      </div>
                    </li>
                  );
                })}
                {filteredIncidents.map((incident) => {
                  const meta = INCIDENT_CATEGORY_META[incident.incident_type];
                  const isEditing = editingIncident?.id === incident.id;
                  return (
                    <li
                      key={incident.id}
                      className={cn(
                        'flex flex-col gap-3 p-4 transition-colors duration-150 hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between',
                        isEditing && 'bg-accent-soft/50 ring-1 ring-inset ring-accent/30',
                      )}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-foreground">
                            {formatDisplayDate(incident.incident_date)}
                          </span>
                          <Badge variant="secondary">{meta.shortLabel}</Badge>
                          {isEditing ? <Badge variant="info">Editing</Badge> : null}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {incident.notes ? (
                            <>
                              <span className="text-foreground/80">{incident.notes}</span>
                              <span> · {incident.policy_snapshot.policy_name}</span>
                            </>
                          ) : (
                            incident.policy_snapshot.policy_name
                          )}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-3 sm:justify-end shrink-0">
                        <span className="text-sm font-semibold tabular-nums text-warning">
                          +{formatHours(incident.calculated_hours)}h
                        </span>
                        <RecordActions
                          itemLabel={`${meta.shortLabel} on ${incident.incident_date}`}
                          isConfirmingDelete={confirmDeleteId === incident.id}
                          isDeleting={deleteMutation.isPending}
                          disabled={!isOnline}
                          onEdit={() => startEdit(incident)}
                          onRequestDelete={() => {
                            saveMutation.reset();
                            setConfirmDeleteId(incident.id);
                          }}
                          onConfirmDelete={() => {
                            saveMutation.reset();
                            deleteMutation.mutate(incident.id);
                          }}
                          onCancelDelete={() => setConfirmDeleteId(null)}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}

          {incidents.length > 0 && filteredIncidents.length === 0 && pendingIncidents.length > 0 ? (
            <EmptyState
              compact
              title="No matching synced records"
              action={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setCategoryFilter('ALL');
                    setSearchQuery('');
                  }}
                >
                  Clear filter
                </Button>
              }
            />
          ) : null}
        </section>
      </div>
    </div>
  );
}
