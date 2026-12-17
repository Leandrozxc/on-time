import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Clock, Plus } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { calculateOvertimeCredit } from '@/domain/calculator';
import { formatHours } from '@/domain/hours';
import {
  calculateHoursBetweenTimes,
  formatDisplayDate,
  getTodayIsoDate,
} from '@/domain/time';
import { useAuth } from '@/features/auth/AuthContext';
import { useSync } from '@/features/offline/SyncContext';
import { BalanceStrip } from '@/features/records/BalanceStrip';
import { RecordActions } from '@/features/records/RecordActions';
import { useDutyRecords } from '@/features/records/useDutyRecords';
import { isNetworkError } from '@/lib/offlineQueue';
import {
  createOvertimeEntry,
  deleteOvertimeEntry,
  updateOvertimeEntry,
} from '@/services/overtime';
import type { OvertimeEntry } from '@/types/database';

export function OvertimePage() {
  const { user } = useAuth();
  const { isOnline, enqueue } = useSync();
  const queryClient = useQueryClient();
  const { overtimeEntries, conversionRatio, balance, isLoading, error } = useDutyRecords();

  const [editingEntry, setEditingEntry] = useState<OvertimeEntry | null>(null);
  const [dutyDate, setDutyDate] = useState<string>(() => getTodayIsoDate());
  const [startTime, setStartTime] = useState<string>('');
  const [endTime, setEndTime] = useState<string>('');
  const [hoursInput, setHoursInput] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [queuedMessage, setQueuedMessage] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  function resetForm() {
    setEditingEntry(null);
    setDutyDate(getTodayIsoDate());
    setStartTime('');
    setEndTime('');
    setHoursInput('');
    setNotes('');
    setFormError(null);
  }

  function handleTimeChange(nextStart: string, nextEnd: string) {
    setStartTime(nextStart);
    setEndTime(nextEnd);
    if (nextStart && nextEnd) {
      const computed = calculateHoursBetweenTimes(nextStart, nextEnd);
      if (computed !== null) {
        setHoursInput(formatHours(computed));
        setFormError(null);
      }
    }
  }

  const parsedHours = Number(hoursInput);
  const hasValidHours = Number.isFinite(parsedHours) && parsedHours > 0;
  const previewCredit = hasValidHours
    ? calculateOvertimeCredit(parsedHours, conversionRatio)
    : null;

  const saveMutation = useMutation({
    mutationFn: async (): Promise<{ queuedOffline: boolean }> => {
      if (!user) throw new Error('You must be signed in.');
      const hoursRendered = Number(hoursInput);
      const creditedHours = calculateOvertimeCredit(hoursRendered, conversionRatio);

      if (editingEntry) {
        await updateOvertimeEntry({
          userId: user.id,
          id: editingEntry.id,
          dutyDate,
          startTime: startTime || null,
          endTime: endTime || null,
          hoursRendered,
          creditedHours,
          notes,
        });
        return { queuedOffline: false };
      }

      const payload = {
        dutyDate,
        startTime: startTime || null,
        endTime: endTime || null,
        hoursRendered,
        creditedHours,
        notes: notes.trim() ? notes.trim() : null,
      };

      if (!isOnline) {
        enqueue({ kind: 'overtime', payload });
        return { queuedOffline: true };
      }

      try {
        await createOvertimeEntry({
          userId: user.id,
          ...payload,
        });
        return { queuedOffline: false };
      } catch (err) {
        if (isNetworkError(err)) {
          enqueue({ kind: 'overtime', payload });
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
      void queryClient.invalidateQueries({ queryKey: ['overtime', user?.id] });
      setSuccessMessage(wasEdit ? 'Overtime entry updated.' : 'Overtime logged.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!user) throw new Error('You must be signed in.');
      await deleteOvertimeEntry(user.id, id);
    },
    onSuccess: (_data, deletedId) => {
      void queryClient.invalidateQueries({ queryKey: ['overtime', user?.id] });
      setConfirmDeleteId(null);
      if (editingEntry?.id === deletedId) {
        resetForm();
      }
      setSuccessMessage('Overtime entry deleted.');
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setSuccessMessage(null);
    setQueuedMessage(null);

    if (!dutyDate) {
      setFormError('Select the date overtime was rendered.');
      return;
    }

    if ((startTime && !endTime) || (!startTime && endTime)) {
      setFormError('Provide both start and end time, or leave both blank.');
      return;
    }

    if (startTime && endTime && calculateHoursBetweenTimes(startTime, endTime) === null) {
      setFormError('End time must be after start time.');
      return;
    }

    if (!hasValidHours) {
      setFormError('Total hours rendered must be greater than 0.');
      return;
    }

    saveMutation.mutate();
  }

  function startEdit(entry: OvertimeEntry) {
    setEditingEntry(entry);
    setDutyDate(entry.duty_date);
    setStartTime(entry.start_time ?? '');
    setEndTime(entry.end_time ?? '');
    setHoursInput(formatHours(entry.hours_rendered));
    setNotes(entry.notes ?? '');
    setFormError(null);
    setSuccessMessage(null);
    setQueuedMessage(null);
    setConfirmDeleteId(null);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overtime Tracker"
        description="Log overtime hours rendered; credits apply automatically via your conversion ratio."
      />

      <BalanceStrip balance={balance} isLoading={isLoading} />

      <section
        aria-labelledby="overtime-form-heading"
        className="rounded-xl border border-border bg-surface p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 id="overtime-form-heading" className="text-base font-semibold text-foreground">
            {editingEntry ? 'Edit Overtime Entry' : 'Add Overtime'}
          </h2>
          {editingEntry ? (
            <Button type="button" variant="ghost" size="sm" onClick={resetForm}>
              Cancel edit
            </Button>
          ) : null}
        </div>

        <Alert>
          Overtime is credited automatically ({formatHours(conversionRatio)}x ratio). Do not also
          log the same hours under <strong>Completed Make-Up Duties</strong>.
        </Alert>

        {formError ? <Alert variant="destructive">{formError}</Alert> : null}
        {saveMutation.error ? (
          <Alert variant="destructive">
            {saveMutation.error instanceof Error
              ? saveMutation.error.message
              : 'Unable to save overtime entry.'}
          </Alert>
        ) : null}
        {successMessage ? <Alert variant="success">{successMessage}</Alert> : null}
        {queuedMessage ? <Alert>{queuedMessage}</Alert> : null}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="overtime-date">Date rendered</Label>
              <Input
                id="overtime-date"
                type="date"
                value={dutyDate}
                onChange={(e) => setDutyDate(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="overtime-hours">Total hours rendered</Label>
              <Input
                id="overtime-hours"
                type="number"
                inputMode="decimal"
                min="0.25"
                step="0.25"
                placeholder="e.g., 2.5"
                value={hoursInput}
                onChange={(e) => setHoursInput(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="overtime-start">Start time (optional)</Label>
              <Input
                id="overtime-start"
                type="time"
                value={startTime}
                onChange={(e) => handleTimeChange(e.target.value, endTime)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="overtime-end">End time (optional)</Label>
              <Input
                id="overtime-end"
                type="time"
                value={endTime}
                onChange={(e) => handleTimeChange(startTime, e.target.value)}
              />
            </div>
          </div>

          {previewCredit !== null ? (
            <p className="text-xs text-muted-foreground">
              Make-up credit applied: <strong>{formatHours(previewCredit)}h</strong> (
              {formatHours(parsedHours)}h × {formatHours(conversionRatio)} ratio).
            </p>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="overtime-notes">Description (optional)</Label>
            <Input
              id="overtime-notes"
              type="text"
              placeholder="e.g., Extended afternoon library shift"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className="flex justify-end">
            <Button type="submit" disabled={saveMutation.isPending} className="w-full sm:w-auto">
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>
                {saveMutation.isPending
                  ? 'Saving...'
                  : editingEntry
                    ? 'Save changes'
                    : 'Add overtime'}
              </span>
            </Button>
          </div>
        </form>
      </section>

      <section aria-labelledby="overtime-history-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="overtime-history-heading" className="text-base font-semibold text-foreground">
            Overtime History
          </h2>
          <span className="text-xs text-muted-foreground">
            {overtimeEntries.length} record(s)
          </span>
        </div>

        {!isOnline && overtimeEntries.length > 0 ? (
          <p className="text-xs text-muted-foreground">
            Requires connection to edit or delete synced records.
          </p>
        ) : null}

        {error ? <Alert variant="destructive">{error.message}</Alert> : null}
        {deleteMutation.error ? (
          <Alert variant="destructive">
            {deleteMutation.error instanceof Error
              ? deleteMutation.error.message
              : 'Unable to delete overtime entry.'}
          </Alert>
        ) : null}

        {isLoading ? (
          <div className="rounded-xl border border-border bg-surface p-6 text-sm text-muted-foreground">
            Loading overtime records...
          </div>
        ) : overtimeEntries.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface p-6 text-center space-y-2">
            <Clock className="mx-auto h-6 w-6 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm font-medium text-foreground">No overtime logged yet</p>
            <p className="text-xs text-muted-foreground">
              Add overtime hours above to automatically reduce your make-up obligations.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
            {overtimeEntries.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-foreground">
                      {formatDisplayDate(entry.duty_date)}
                    </span>
                    <Badge variant="secondary">{formatHours(entry.hours_rendered)}h rendered</Badge>
                    <Badge variant="success">+{formatHours(entry.credited_hours)}h credit</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {entry.start_time && entry.end_time
                      ? `${entry.start_time} – ${entry.end_time}`
                      : 'Manual hours'}
                    {entry.notes ? ` · ${entry.notes}` : ''}
                  </p>
                </div>

                <RecordActions
                  itemLabel={`overtime on ${entry.duty_date}`}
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
