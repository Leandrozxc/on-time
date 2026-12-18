import { useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Plus } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { formatHours } from '@/domain/hours';
import { formatDisplayDate, getTodayIsoDate } from '@/domain/time';
import { useAuth } from '@/features/auth/AuthContext';
import { useSync } from '@/features/offline/SyncContext';
import { BalanceStrip } from '@/features/records/BalanceStrip';
import { RecordActions } from '@/features/records/RecordActions';
import { useDutyRecords } from '@/features/records/useDutyRecords';
import { isNetworkError, type OfflineQueueItem } from '@/lib/offlineQueue';
import { cn } from '@/lib/utils';
import {
  createMakeupDutyEntry,
  deleteMakeupDutyEntry,
  updateMakeupDutyEntry,
} from '@/services/makeup';
import type { MakeupDutyEntry } from '@/types/database';

const MAX_SHIFT_HOURS = 24;

export function MakeupPage() {
  const { user } = useAuth();
  const { isOnline, queue, enqueue } = useSync();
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
  const [searchQuery, setSearchQuery] = useState<string>('');
  const formSectionRef = useRef<HTMLElement | null>(null);
  const primaryInputRef = useRef<HTMLInputElement | null>(null);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return makeupDutyEntries;
    return makeupDutyEntries.filter(
      (entry) =>
        entry.duty_date.toLowerCase().includes(q) ||
        formatDisplayDate(entry.duty_date).toLowerCase().includes(q) ||
        (entry.notes ?? '').toLowerCase().includes(q),
    );
  }, [makeupDutyEntries, searchQuery]);

  const hasActiveFilter = searchQuery.trim() !== '';

  const pendingMakeup = useMemo(
    () =>
      queue.filter(
        (item): item is Extract<OfflineQueueItem, { kind: 'makeup' }> => item.kind === 'makeup',
      ),
    [queue],
  );

  const sameDateOvertimeHours = useMemo(() => {
    const synced = overtimeEntries
      .filter((entry) => entry.duty_date === dutyDate)
      .map((entry) => entry.hours_rendered);
    const pending = queue
      .filter(
        (item): item is Extract<OfflineQueueItem, { kind: 'overtime' }> =>
          item.kind === 'overtime' && item.payload.dutyDate === dutyDate,
      )
      .map((item) => item.payload.hoursRendered);
    return [...synced, ...pending];
  }, [overtimeEntries, queue, dutyDate]);

  const sameDateMakeupHours = useMemo(() => {
    const synced = makeupDutyEntries
      .filter((entry) => entry.duty_date === dutyDate && entry.id !== editingEntry?.id)
      .map((entry) => entry.hours_rendered);
    const pending = pendingMakeup
      .filter((item) => item.payload.dutyDate === dutyDate)
      .map((item) => item.payload.hoursRendered);
    return [...synced, ...pending];
  }, [makeupDutyEntries, pendingMakeup, dutyDate, editingEntry?.id]);

  const hasOverlapRisk = sameDateOvertimeHours.length > 0 || sameDateMakeupHours.length > 0;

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
    deleteMutation.reset();

    if (!dutyDate) {
      setFormError('Select the date make-up duty was completed.');
      return;
    }

    if (!hasValidHours) {
      setFormError('Hours rendered must be greater than 0.');
      return;
    }

    if (parsedHours > MAX_SHIFT_HOURS) {
      setFormError('Hours rendered cannot exceed 24 hours per session.');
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
        title="Make-Up Duty"
        description="Record completed make-up duty sessions to reduce your remaining obligations."
      />

      <BalanceStrip balance={balance} isLoading={isLoading} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_1fr] lg:items-start">
      <section
        ref={formSectionRef}
        aria-labelledby="makeup-form-heading"
        className="rounded-xl border border-border bg-surface p-5 space-y-4 lg:sticky lg:top-6"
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

        <form onSubmit={handleSubmit} onKeyDown={handleFormKeyDown} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
            <div className="space-y-1.5">
              <Label htmlFor="makeup-date">Date completed</Label>
              <Input
                ref={primaryInputRef}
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
                max="24"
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
                {sameDateOvertimeHours.length > 0
                  ? `${sameDateOvertimeHours.length} overtime entry (${sameDateOvertimeHours
                      .map((h) => `${formatHours(h)}h`)
                      .join(', ')})`
                  : ''}
                {sameDateOvertimeHours.length > 0 && sameDateMakeupHours.length > 0 ? ' and ' : ''}
                {sameDateMakeupHours.length > 0
                  ? `${sameDateMakeupHours.length} make-up entry (${sameDateMakeupHours
                      .map((h) => `${formatHours(h)}h`)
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
            {hasActiveFilter
              ? `${filteredEntries.length} of ${makeupDutyEntries.length} record(s)`
              : `${makeupDutyEntries.length} record(s)`}
            {pendingMakeup.length > 0 ? ` · ${pendingMakeup.length} pending` : ''}
          </span>
        </div>

        {makeupDutyEntries.length > 0 ? (
          <Input
            type="search"
            aria-label="Search make-up duty entries"
            placeholder="Search notes or date..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        ) : null}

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
          <div className="divide-y divide-border rounded-xl border border-border bg-surface">
            <span className="sr-only">Loading completed make-up duties...</span>
            {Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className="p-4 space-y-2">
                <Skeleton className="h-4 w-44" />
                <Skeleton className="h-3 w-56" />
              </div>
            ))}
          </div>
        ) : makeupDutyEntries.length === 0 && pendingMakeup.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface p-6 text-center space-y-2">
            <CheckCircle2 className="mx-auto h-6 w-6 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm font-medium text-foreground">No make-up duties recorded yet</p>
            <p className="text-xs text-muted-foreground">
              Record completed make-up hours above to reduce your remaining duty balance.
            </p>
          </div>
        ) : filteredEntries.length === 0 && pendingMakeup.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface p-6 text-center space-y-3">
            <p className="text-sm font-medium text-foreground">No matching records</p>
            <Button type="button" variant="outline" size="sm" onClick={() => setSearchQuery('')}>
              Clear filter
            </Button>
          </div>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
            {pendingMakeup.map((item) => (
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
                    {item.payload.notes ? item.payload.notes : 'Completed make-up duty'}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-3 sm:justify-end shrink-0">
                  <span className="text-sm font-semibold tabular-nums text-success">
                    -{formatHours(item.payload.hoursRendered)}h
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
                      {entry.notes ? entry.notes : 'Completed make-up duty'}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:justify-end shrink-0">
                    <span className="text-sm font-semibold tabular-nums text-success">
                      -{formatHours(entry.hours_rendered)}h
                    </span>
                    <RecordActions
                      itemLabel={`make-up duty on ${entry.duty_date}`}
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
        {makeupDutyEntries.length > 0 && filteredEntries.length === 0 && pendingMakeup.length > 0 ? (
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
