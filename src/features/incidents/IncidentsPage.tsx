import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import { RecordActions } from '@/features/records/RecordActions';
import { useDutyRecords } from '@/features/records/useDutyRecords';
import { isNetworkError } from '@/lib/offlineQueue';
import {
  createIncident,
  deleteIncident,
  updateIncident,
} from '@/services/incidents';
import type { Incident, IncidentType } from '@/types/database';

export function IncidentsPage() {
  const { user } = useAuth();
  const { isOnline, enqueue } = useSync();
  const queryClient = useQueryClient();
  const { incidents, effectivePolicy, balance, isLoading, error } = useDutyRecords();

  const [editingIncident, setEditingIncident] = useState<Incident | null>(null);
  const [incidentDate, setIncidentDate] = useState<string>(() => getTodayIsoDate());
  const [incidentType, setIncidentType] = useState<IncidentType>('UEA');
  const [notes, setNotes] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [queuedMessage, setQueuedMessage] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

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
          'Saved locally (offline). Waiting to sync to cloud — not yet confirmed on server.',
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
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Lates & Absences"
        description="Log attendance incidents with policy-snapshotted make-up hours."
      />

      <BalanceStrip balance={balance} isLoading={isLoading} />

      <section
        aria-labelledby="incident-form-heading"
        className="rounded-xl border border-border bg-surface p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 id="incident-form-heading" className="text-base font-semibold text-foreground">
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
            {saveMutation.error instanceof Error
              ? saveMutation.error.message
              : 'Unable to save incident.'}
          </Alert>
        ) : null}
        {successMessage ? <Alert variant="success">{successMessage}</Alert> : null}
        {queuedMessage ? <Alert>{queuedMessage}</Alert> : null}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="incident-date">Incident date</Label>
              <Input
                id="incident-date"
                type="date"
                value={incidentDate}
                onChange={(e) => setIncidentDate(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="incident-category">Category</Label>
              <select
                id="incident-category"
                value={incidentType}
                onChange={(e) => setIncidentType(e.target.value as IncidentType)}
                className="flex h-11 w-full rounded-lg border border-border bg-surface px-3 py-2 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 sm:h-10 sm:text-sm"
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
              </select>
            </div>
          </div>

          {isBlockedByUnconfirmed ? (
            <Alert variant="destructive">
              <strong>{INCIDENT_CATEGORY_META[incidentType].label}</strong> is unconfirmed in your
              current policy.{' '}
              <Link to="/settings" className="font-medium underline underline-offset-4">
                Configure in Settings
              </Link>{' '}
              before logging this category.
            </Alert>
          ) : isKeepingHistoricalSnapshot && editingIncident ? (
            <p className="text-xs text-muted-foreground">
              Retaining original policy snapshot:{' '}
              <strong>{formatHours(editingIncident.calculated_hours)}h</strong> (
              {editingIncident.policy_snapshot.policy_name}).
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Calculated penalty:{' '}
              <strong>{formatHours(selectedRule.multiplierHours!)}h</strong> ({effectivePolicy.policyName}
              ).
            </p>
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

          <div className="flex justify-end">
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
      </section>

      <section aria-labelledby="incident-history-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="incident-history-heading" className="text-base font-semibold text-foreground">
            Incident History
          </h2>
          <span className="text-xs text-muted-foreground">{incidents.length} record(s)</span>
        </div>

        {!isOnline && incidents.length > 0 ? (
          <p className="text-xs text-muted-foreground">
            Requires connection to edit or delete synced records.
          </p>
        ) : null}

        {error ? <Alert variant="destructive">{error.message}</Alert> : null}
        {deleteMutation.error ? (
          <Alert variant="destructive">
            {deleteMutation.error instanceof Error
              ? deleteMutation.error.message
              : 'Unable to delete incident.'}
          </Alert>
        ) : null}

        {isLoading ? (
          <div className="rounded-xl border border-border bg-surface p-6 text-sm text-muted-foreground">
            Loading incidents...
          </div>
        ) : incidents.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface p-6 text-center space-y-2">
            <AlertCircle className="mx-auto h-6 w-6 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm font-medium text-foreground">No incidents recorded yet</p>
            <p className="text-xs text-muted-foreground">
              When you log a late or absence above, its hours and policy snapshot will appear here.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
            {incidents.map((incident) => {
              const meta = INCIDENT_CATEGORY_META[incident.incident_type];
              return (
                <li
                  key={incident.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-foreground">
                        {formatDisplayDate(incident.incident_date)}
                      </span>
                      <Badge variant="secondary">{meta.shortLabel}</Badge>
                      <Badge variant="outline">{formatHours(incident.calculated_hours)}h</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Policy: {incident.policy_snapshot.policy_name} (
                      {incident.policy_snapshot.source})
                      {incident.notes ? ` · ${incident.notes}` : ''}
                    </p>
                  </div>

                  <RecordActions
                    itemLabel={`${meta.shortLabel} on ${incident.incident_date}`}
                    isConfirmingDelete={confirmDeleteId === incident.id}
                    isDeleting={deleteMutation.isPending}
                    disabled={!isOnline}
                    onEdit={() => startEdit(incident)}
                    onRequestDelete={() => setConfirmDeleteId(incident.id)}
                    onConfirmDelete={() => deleteMutation.mutate(incident.id)}
                    onCancelDelete={() => setConfirmDeleteId(null)}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
