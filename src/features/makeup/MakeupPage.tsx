import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Plus } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatHours } from '@/domain/hours';
import { formatDisplayDate, getTodayIsoDate } from '@/domain/time';
import { useAuth } from '@/features/auth/AuthContext';
import { useSync } from '@/features/offline/SyncContext';
import { BalanceStrip } from '@/features/records/BalanceStrip';
import { RecordActions } from '@/features/records/RecordActions';
import { useDutyRecords } from '@/features/records/useDutyRecords';
import { isNetworkError } from '@/lib/offlineQueue';
import {
  createMakeupDutyEntry,
  deleteMakeupDutyEntry,
  updateMakeupDutyEntry,
} from '@/services/makeup';
import type { MakeupDutyEntry } from '@/types/database';

export function MakeupPage() {
  const { user } = useAuth();
  const { isOnline, enqueue } = useSync();
  const queryClient = useQueryClient();
  const { overtimeEntries, makeupDutyEntries, balance, isLoading, error } = useDutyRecords();

  const [editingEntry, setEditingEntry] = useState<MakeupDutyEntry | null>(null);
  const [dutyDate, setDutyDate] = useState<string>(() => getTodayIsoDate());
  const [hoursInput, setHoursInput] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [confirmNotDuplicate, setConfirmNotDuplicate] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [queuedMessage, setQueuedMessage] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const sameDateOvertime = useMemo(
    () => overtimeEntries.filter((entry) => entry.duty_date === dutyDate),
    [overtimeEntries, dutyDate],
  );

  const sameDateMakeup = useMemo(
    () =>
      makeupDutyEntries.filter(
        (entry) => entry.duty_date === dutyDate && entry.id !== editingEntry?.id,
      ),
    [makeupDutyEntries, dutyDate, editingEntry?.id],
  );

  const hasOverlapRisk = sameDateOvertime.length > 0 || sameDateMakeup.length > 0;

  function resetForm() {
    setEditingEntry(null);
    setDutyDate(getTodayIsoDate());
    setHoursInput('');
    setNotes('');
    setConfirmNotDuplicate(false);
    setFormError(null);
  }

  const parsedHours = Number(hoursInput);
  const hasValidHours = Number.isFinite(parsedHours) && parsedHours > 0;

  const saveMutation = useMutation({
    mutationFn: async (): Promise<{ queuedOffline: boolean }> => {
      if (!user) throw new Error('You must be signed in.');
      const hoursRendered = Number(hoursInput);

      if (editingEntry) {
        await updateMakeupDutyEntry({
          userId: user.id,
          id: editingEntry.id,
          dutyDate,
          hoursRendered,
          notes,
        });
        return { queuedOffline: false };
      }

      const payload = {
        dutyDate,
        hoursRendered,
        notes: notes.trim() ? notes.trim() : null,
      };

      if (!isOnline) {
        enqueue({ kind: 'makeup', payload });
        return { queuedOffline: true };
      }

      try {
        await createMakeupDutyEntry({
          userId: user.id,
          ...payload,
        });
        return { queuedOffline: false };
      } catch (err) {
        if (isNetworkError(err)) {
          enqueue({ kind: 'makeup', payload });
          return { queuedOffline: true };
        }
        throw err;
      }
    },
    onSuccess: (result) => {
      const wasEdit = Boolean(editingEntry);
      resetForm();
      if (result.queuedOffline) {
        setQueuedMessage(
          'Saved locally (offline). Waiting to sync to cloud — not yet confirmed on server.',
        );
        return;
      }
      void queryClient.invalidateQueries({ queryKey: ['makeup', user?.id] });
      setSuccessMessage(wasEdit ? 'Make-up duty updated.' : 'Completed make-up duty recorded.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!user) throw new Error('You must be signed in.');
      await deleteMakeupDutyEntry(user.id, id);
    },
    onSuccess: (_data, deletedId) => {
      void queryClient.invalidateQueries({ queryKey: ['makeup', user?.id] });
      setConfirmDeleteId(null);
      if (editingEntry?.id === deletedId) {
        resetForm();
      }
      setSuccessMessage('Make-up duty entry deleted.');
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setSuccessMessage(null);
    setQueuedMessage(null);

    if (!dutyDate) {
      setFormError('Select the date make-up duty was completed.');
      return;
    }

    if (!hasValidHours) {
      setFormError('Hours rendered must be greater than 0.');
      return;
    }

    if (hasOverlapRisk && !confirmNotDuplicate) {
      setFormError('Confirm this is a separate make-up duty session before saving.');
      return;
    }

    saveMutation.mutate();
  }

  function startEdit(entry: MakeupDutyEntry) {
    setEditingEntry(entry);
    setDutyDate(entry.duty_date);
    setHoursInput(formatHours(entry.hours_rendered));
    setNotes(entry.notes ?? '');
    setConfirmNotDuplicate(false);
    setFormError(null);
    setSuccessMessage(null);
    setQueuedMessage(null);
    setConfirmDeleteId(null);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Completed Make-Up Duties"
        description="Record completed make-up duty sessions to reduce your remaining obligations."
      />

      <BalanceStrip balance={balance} isLoading={isLoading} />

      <section
        aria-labelledby="makeup-form-heading"
        className="rounded-xl border border-border bg-surface p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 id="makeup-form-heading" className="text-base font-semibold text-foreground">
            {editingEntry ? 'Edit Completed Make-Up Duty' : 'Record Completed Make-Up Duty'}
          </h2>
          {editingEntry ? (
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
              : 'Unable to save make-up duty entry.'}
          </Alert>
        ) : null}
        {successMessage ? <Alert variant="success">{successMessage}</Alert> : null}
        {queuedMessage ? <Alert>{queuedMessage}</Alert> : null}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="makeup-date">Date completed</Label>
              <Input
                id="makeup-date"
                type="date"
                value={dutyDate}
                onChange={(e) => {
                  setDutyDate(e.target.value);
                  setConfirmNotDuplicate(false);
                }}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="makeup-hours">Hours rendered</Label>
              <Input
                id="makeup-hours"
                type="number"
                inputMode="decimal"
                min="0.25"
                step="0.25"
                placeholder="e.g., 4"
                value={hoursInput}
                onChange={(e) => setHoursInput(e.target.value)}
                required
              />
            </div>
          </div>

          {hasOverlapRisk ? (
            <Alert variant="destructive" className="space-y-2.5">
              <p>
                <strong>Duplicate-crediting check:</strong> You already logged{' '}
                {sameDateOvertime.length > 0
                  ? `${sameDateOvertime.length} overtime entry (${sameDateOvertime
                      .map((o) => `${formatHours(o.hours_rendered)}h`)
                      .join(', ')})`
                  : ''}
                {sameDateOvertime.length > 0 && sameDateMakeup.length > 0 ? ' and ' : ''}
                {sameDateMakeup.length > 0
                  ? `${sameDateMakeup.length} make-up entry (${sameDateMakeup
                      .map((m) => `${formatHours(m.hours_rendered)}h`)
                      .join(', ')})`
                  : ''}{' '}
                on <strong>{formatDisplayDate(dutyDate)}</strong>. Overtime is already credited
                automatically.
              </p>

              <label className="flex items-start gap-2.5 text-sm font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmNotDuplicate}
                  onChange={(e) => setConfirmNotDuplicate(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-border accent-primary"
                />
                <span>
                  I confirm this is a separate make-up duty session and not duplicate overtime.
                </span>
              </label>
            </Alert>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="makeup-notes">Description (optional)</Label>
            <Input
              id="makeup-notes"
              type="text"
              placeholder="e.g., Saturday office make-up shift"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              disabled={saveMutation.isPending || (hasOverlapRisk && !confirmNotDuplicate)}
              className="w-full sm:w-auto"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>
                {saveMutation.isPending
                  ? 'Saving...'
                  : editingEntry
                    ? 'Save changes'
                    : 'Record make-up duty'}
              </span>
            </Button>
          </div>
        </form>
      </section>

      <section aria-labelledby="makeup-history-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="makeup-history-heading" className="text-base font-semibold text-foreground">
            Completed Make-Up History
          </h2>
          <span className="text-xs text-muted-foreground">
            {makeupDutyEntries.length} record(s)
          </span>
        </div>

        {!isOnline && makeupDutyEntries.length > 0 ? (
          <p className="text-xs text-muted-foreground">
            Requires connection to edit or delete synced records.
          </p>
        ) : null}

        {error ? <Alert variant="destructive">{error.message}</Alert> : null}
        {deleteMutation.error ? (
          <Alert variant="destructive">
            {deleteMutation.error instanceof Error
              ? deleteMutation.error.message
              : 'Unable to delete make-up duty entry.'}
          </Alert>
        ) : null}

        {isLoading ? (
          <div className="rounded-xl border border-border bg-surface p-6 text-sm text-muted-foreground">
            Loading completed make-up duties...
          </div>
        ) : makeupDutyEntries.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface p-6 text-center space-y-2">
            <CheckCircle2 className="mx-auto h-6 w-6 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm font-medium text-foreground">No make-up duties recorded yet</p>
            <p className="text-xs text-muted-foreground">
              Record completed make-up hours above to reduce your remaining duty balance.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
            {makeupDutyEntries.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-foreground">
                      {formatDisplayDate(entry.duty_date)}
                    </span>
                    <Badge variant="success">-{formatHours(entry.hours_rendered)}h obligation</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {entry.notes ? entry.notes : 'Completed make-up duty'}
                  </p>
                </div>

                <RecordActions
                  itemLabel={`make-up duty on ${entry.duty_date}`}
                  isConfirmingDelete={confirmDeleteId === entry.id}
                  isDeleting={deleteMutation.isPending}
                  disabled={!isOnline}
                  onEdit={() => startEdit(entry)}
                  onRequestDelete={() => setConfirmDeleteId(entry.id)}
                  onConfirmDelete={() => deleteMutation.mutate(entry.id)}
                  onCancelDelete={() => setConfirmDeleteId(null)}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
