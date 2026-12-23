import { useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Plus, Search } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { formatHours } from '@/domain/hours';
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
  const [mobileFormOpen, setMobileFormOpen] = useState<boolean>(false);
  const formSectionRef = useRef<HTMLDivElement | null>(null);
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
  const allCleared =
    !isLoading && balance.accumulatedPenalties > 0 && balance.remainingMakeupHours === 0;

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
          'Saved on this device — it will upload automatically when you\u2019re back online.',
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
    setMobileFormOpen(true);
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
        title="Make-Up Duties"
        description="Record completed make-up duty sessions to reduce the hours you still owe."
        badge={allCleared ? <Badge variant="success">All caught up</Badge> : undefined}
        action={
          <Button
            type="button"
            variant={mobileFormOpen || editingEntry ? 'outline' : 'accent'}
            size="sm"
            className="lg:hidden"
            onClick={() => setMobileFormOpen((prev) => !prev)}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{mobileFormOpen || editingEntry ? 'Hide form' : 'Add make-up duty'}</span>
          </Button>
        }
      />

      <LogTypeSwitcher active="makeup" />

      {allCleared ? (
        <Alert variant="success">
          <strong>All caught up!</strong> Your completed make-up duties and extra duty hours cover
          everything you logged.
        </Alert>
      ) : null}

      <BalanceStrip balance={balance} isLoading={isLoading} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_1fr] lg:items-start">
        <Card
          ref={formSectionRef}
          role="region"
          aria-labelledby="makeup-form-heading"
          className={cn(
            'p-5 sm:p-6 space-y-4 lg:sticky lg:top-6',
            !mobileFormOpen && !editingEntry && 'hidden lg:block',
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <h2
              id="makeup-form-heading"
              className="text-base font-semibold tracking-tight text-foreground"
            >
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
              {toFriendlyError(saveMutation.error, 'Unable to save make-up duty entry.')}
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
              <Alert variant="warning" className="space-y-2.5">
                <p>
                  <strong>Duplicate-crediting check:</strong> You already logged{' '}
                  {sameDateOvertimeHours.length > 0
                    ? `${sameDateOvertimeHours.length} overtime entry (${sameDateOvertimeHours
                        .map((h) => `${formatHours(h)}h`)
                        .join(', ')})`
                    : ''}
                  {sameDateOvertimeHours.length > 0 && sameDateMakeupHours.length > 0
                    ? ' and '
                    : ''}
                  {sameDateMakeupHours.length > 0
                    ? `${sameDateMakeupHours.length} make-up entry (${sameDateMakeupHours
                        .map((h) => `${formatHours(h)}h`)
                        .join(', ')})`
                    : ''}{' '}
                  on <strong>{formatDisplayDate(dutyDate)}</strong>. Overtime is already credited
                  automatically.
                </p>

                <label className="flex items-start gap-2.5 text-sm font-medium text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmNotDuplicate}
                    onChange={(e) => setConfirmNotDuplicate(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-warning-border accent-primary"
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

            <div className="flex justify-end pt-1">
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
        </Card>

        <section aria-labelledby="makeup-history-heading" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2
              id="makeup-history-heading"
              className="text-base font-semibold tracking-tight text-foreground"
            >
              Completed Make-Up History
            </h2>
            <span className="text-xs text-muted-foreground tabular-nums">
              {hasActiveFilter
                ? `${filteredEntries.length} of ${makeupDutyEntries.length} record(s)`
                : `${makeupDutyEntries.length} record(s)`}
              {pendingMakeup.length > 0 ? ` · ${pendingMakeup.length} pending` : ''}
            </span>
          </div>

          {makeupDutyEntries.length > 0 ? (
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                aria-label="Search make-up duty entries"
                placeholder="Search notes or date..."
                className="pl-9"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          ) : null}

          {!isOnline && makeupDutyEntries.length > 0 ? (
            <p className="text-xs text-muted-foreground">
              Requires connection to edit or delete synced records.
            </p>
          ) : null}

          {error ? <Alert variant="destructive">{toFriendlyError(error)}</Alert> : null}
          {deleteMutation.error ? (
            <Alert variant="destructive">
              {toFriendlyError(deleteMutation.error, 'Unable to delete make-up duty entry.')}
            </Alert>
          ) : null}

          {isLoading ? (
            <Card className="divide-y divide-border overflow-hidden">
              <span className="sr-only">Loading completed make-up duties...</span>
              {Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="p-4 space-y-2">
                  <Skeleton className="h-4 w-44" />
                  <Skeleton className="h-3 w-56" />
                </div>
              ))}
            </Card>
          ) : makeupDutyEntries.length === 0 && pendingMakeup.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="h-5 w-5" />}
              title="No make-up duties recorded yet"
              description="Record completed make-up hours to reduce your remaining duty balance."
            />
          ) : filteredEntries.length === 0 && pendingMakeup.length === 0 ? (
            <EmptyState
              compact
              title="No matching records"
              action={
                <Button type="button" variant="outline" size="sm" onClick={() => setSearchQuery('')}>
                  Clear filter
                </Button>
              }
            />
          ) : (
            <Card className="overflow-hidden">
              <ul className="divide-y divide-border">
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
                        'flex flex-col gap-3 p-4 transition-colors duration-150 hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between',
                        isEditing && 'bg-accent-soft/50 ring-1 ring-inset ring-accent/30',
                      )}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          aria-hidden="true"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-success-surface text-success"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                        </span>
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-foreground">
                              {formatDisplayDate(entry.duty_date)}
                            </span>
                            {isEditing ? <Badge variant="info">Editing</Badge> : null}
                          </div>
                          <p className="truncate text-xs text-muted-foreground">
                            {entry.notes ? entry.notes : 'Completed make-up duty'}
                          </p>
                        </div>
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
            </Card>
          )}

          {makeupDutyEntries.length > 0 && filteredEntries.length === 0 && pendingMakeup.length > 0 ? (
            <EmptyState
              compact
              title="No matching synced records"
              action={
                <Button type="button" variant="outline" size="sm" onClick={() => setSearchQuery('')}>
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
