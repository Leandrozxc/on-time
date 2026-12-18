import { useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Clock, Plus } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { calculateOvertimeCredit } from '@/domain/calculator';
import { formatHours, roundHours } from '@/domain/hours';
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
import { isNetworkError, type OfflineQueueItem } from '@/lib/offlineQueue';
import { cn } from '@/lib/utils';
import {
  createOvertimeEntry,
  deleteOvertimeEntry,
  updateOvertimeEntry,
} from '@/services/overtime';
import type { OvertimeEntry } from '@/types/database';

const MAX_SHIFT_HOURS = 24;

export function OvertimePage() {
  const { user } = useAuth();
  const { isOnline, queue, enqueue } = useSync();
  const queryClient = useQueryClient();
  const { overtimeEntries, conversionRatio, balance, isLoading, error } = useDutyRecords();

  const pendingOvertime = useMemo(
    () =>
      queue.filter(
        (item): item is Extract<OfflineQueueItem, { kind: 'overtime' }> =>
          item.kind === 'overtime',
      ),
    [queue],
  );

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
  const [searchQuery, setSearchQuery] = useState<string>('');
  const formSectionRef = useRef<HTMLElement | null>(null);
  const primaryInputRef = useRef<HTMLInputElement | null>(null);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return overtimeEntries;
    return overtimeEntries.filter(
      (entry) =>
        entry.duty_date.toLowerCase().includes(q) ||
        formatDisplayDate(entry.duty_date).toLowerCase().includes(q) ||
        (entry.notes ?? '').toLowerCase().includes(q),
    );
  }, [overtimeEntries, searchQuery]);

  const hasActiveFilter = searchQuery.trim() !== '';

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

  function handleHoursInputChange(nextHours: string) {
    setHoursInput(nextHours);
    if (startTime && endTime) {
      const computed = calculateHoursBetweenTimes(startTime, endTime);
      const parsed = Number(nextHours);
      if (computed !== null && (!Number.isFinite(parsed) || roundHours(parsed) !== computed)) {
        setStartTime('');
        setEndTime('');
      }
    }
  }

  const parsedHours = Number(hoursInput);
  const hasValidHours = Number.isFinite(parsedHours) && parsedHours > 0;
  const isKeepingHistoricalCredit =
    Boolean(editingEntry) &&
    hasValidHours &&
    roundHours(parsedHours) === roundHours(editingEntry!.hours_rendered);
  const previewCredit = hasValidHours
    ? isKeepingHistoricalCredit
      ? editingEntry!.credited_hours
      : calculateOvertimeCredit(parsedHours, conversionRatio)
    : null;

  const saveMutation = useMutation({
    mutationFn: async (): Promise<{ queuedOffline: boolean }> => {
      if (!user) throw new Error('You must be signed in.');
      const hoursRendered = Number(hoursInput);
      const creditedHours = isKeepingHistoricalCredit
        ? editingEntry!.credited_hours
        : calculateOvertimeCredit(hoursRendered, conversionRatio);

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
    deleteMutation.reset();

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

    if (parsedHours > MAX_SHIFT_HOURS) {
      setFormError('Total hours rendered cannot exceed 24 hours per entry.');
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
    saveMutation.reset();
    deleteMutation.reset();
    if (typeof formSectionRef.current?.scrollIntoView === 'function') {
      formSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    primaryInputRef.current?.focus();
  }

  function handleFormKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === 'Escape' && editingEntry) {
      event.preventDefault();
      resetForm();
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overtime"
        description="Log overtime hours rendered; credits apply automatically via your conversion ratio."
      />

      <BalanceStrip balance={balance} isLoading={isLoading} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_1fr] lg:items-start">
      <section
        ref={formSectionRef}
        aria-labelledby="overtime-form-heading"
        className="rounded-xl border border-border bg-surface p-5 space-y-4 lg:sticky lg:top-6"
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

        <p className="text-xs text-muted-foreground leading-relaxed">
          Overtime is credited automatically ({formatHours(conversionRatio)}x ratio). Do not also
          log the same hours under <strong className="text-foreground">Make-Up Duty</strong>.
        </p>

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

        <form onSubmit={handleSubmit} onKeyDown={handleFormKeyDown} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
            <div className="space-y-1.5">
              <Label htmlFor="overtime-date">Date rendered</Label>
              <Input
                ref={primaryInputRef}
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
                max="24"
                step="0.25"
                placeholder="e.g., 2.5"
                value={hoursInput}
                onChange={(e) => handleHoursInputChange(e.target.value)}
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
              {isKeepingHistoricalCredit ? (
                <>
                  Retaining original make-up credit: <strong>{formatHours(previewCredit)}h</strong>.
                </>
              ) : (
                <>
                  Make-up credit applied: <strong>{formatHours(previewCredit)}h</strong> (
                  {formatHours(parsedHours)}h × {formatHours(conversionRatio)} ratio).
                </>
              )}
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
            {hasActiveFilter
              ? `${filteredEntries.length} of ${overtimeEntries.length} record(s)`
              : `${overtimeEntries.length} record(s)`}
            {pendingOvertime.length > 0 ? ` · ${pendingOvertime.length} pending` : ''}
          </span>
        </div>

        {overtimeEntries.length > 0 ? (
          <Input
            type="search"
            aria-label="Search overtime entries"
            placeholder="Search notes or date..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        ) : null}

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
          <div className="divide-y divide-border rounded-xl border border-border bg-surface">
            <span className="sr-only">Loading overtime records...</span>
            {Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className="p-4 space-y-2">
                <Skeleton className="h-4 w-44" />
                <Skeleton className="h-3 w-56" />
              </div>
            ))}
          </div>
        ) : overtimeEntries.length === 0 && pendingOvertime.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface p-6 text-center space-y-2">
            <Clock className="mx-auto h-6 w-6 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm font-medium text-foreground">No overtime logged yet</p>
            <p className="text-xs text-muted-foreground">
              Add overtime hours above to automatically reduce your make-up obligations.
            </p>
          </div>
        ) : filteredEntries.length === 0 && pendingOvertime.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface p-6 text-center space-y-3">
            <p className="text-sm font-medium text-foreground">No matching records</p>
            <Button type="button" variant="outline" size="sm" onClick={() => setSearchQuery('')}>
              Clear filter
            </Button>
          </div>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
            {pendingOvertime.map((item) => (
              <li
                key={`pending-${item.id}`}
                className="flex flex-col gap-2 bg-muted/30 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-foreground">
                      {formatDisplayDate(item.payload.dutyDate)}
                    </span>
                    <Badge variant={item.status === 'failed' ? 'destructive' : 'warning'}>
                      {item.status === 'failed' ? 'Sync failed' : 'Pending sync'}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {formatHours(item.payload.hoursRendered)}h rendered ·{' '}
                    {item.payload.startTime && item.payload.endTime
                      ? `${item.payload.startTime} – ${item.payload.endTime}`
                      : 'Manual hours'}
                    {item.payload.notes ? ` · ${item.payload.notes}` : ''}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-3 sm:justify-end shrink-0">
                  <span className="text-sm font-semibold tabular-nums text-success">
                    +{formatHours(item.payload.creditedHours)}h credit
                  </span>
                  <span className="text-xs text-muted-foreground">Saved locally</span>
                </div>
              </li>
            ))}
            {filteredEntries.map((entry) => {
              const isEditing = editingEntry?.id === entry.id;
              return (
                <li
                  key={entry.id}
                  className={cn(
                    'flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between',
                    isEditing && 'bg-accent/5 ring-1 ring-inset ring-accent/30',
                  )}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-foreground">
                        {formatDisplayDate(entry.duty_date)}
                      </span>
                      {isEditing ? <Badge variant="default">Editing</Badge> : null}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {formatHours(entry.hours_rendered)}h rendered ·{' '}
                      {entry.start_time && entry.end_time
                        ? `${entry.start_time} – ${entry.end_time}`
                        : 'Manual hours'}
                      {entry.notes ? ` · ${entry.notes}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:justify-end shrink-0">
                    <span className="text-sm font-semibold tabular-nums text-success">
                      +{formatHours(entry.credited_hours)}h credit
                    </span>
                    <RecordActions
                      itemLabel={`overtime on ${entry.duty_date}`}
                      isConfirmingDelete={confirmDeleteId === entry.id}
                      isDeleting={deleteMutation.isPending}
                      disabled={!isOnline}
                      onEdit={() => startEdit(entry)}
                      onRequestDelete={() => {
                        saveMutation.reset();
                        setConfirmDeleteId(entry.id);
                      }}
                      onConfirmDelete={() => {
                        saveMutation.reset();
                        deleteMutation.mutate(entry.id);
                      }}
                      onCancelDelete={() => setConfirmDeleteId(null)}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {overtimeEntries.length > 0 && filteredEntries.length === 0 && pendingOvertime.length > 0 ? (
          <div className="rounded-xl border border-border bg-surface p-4 text-center space-y-2">
            <p className="text-xs text-muted-foreground">No matching synced records.</p>
            <Button type="button" variant="outline" size="sm" onClick={() => setSearchQuery('')}>
              Clear filter
            </Button>
          </div>
        ) : null}
      </section>
      </div>
    </div>
  );
}
