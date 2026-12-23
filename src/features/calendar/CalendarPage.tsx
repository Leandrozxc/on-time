import { useMemo, useState } from 'react';
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import {
  AlertCircle,
  BookOpen,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Sparkles,
  Upload,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { formatHours } from '@/domain/hours';
import { INCIDENT_CATEGORY_META } from '@/domain/policy';
import { formatDisplayDate, getTodayIsoDate } from '@/domain/time';
import { useDutyRecords } from '@/features/records/useDutyRecords';
import { toFriendlyError } from '@/lib/friendlyErrors';
import { cn } from '@/lib/utils';

type DayEntryKind = 'makeup' | 'overtime' | 'incident';

interface CalendarDayEntry {
  id: string;
  kind: DayEntryKind;
  date: string;
  title: string;
  detail: string;
  hoursLabel: string;
  href: string;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function CalendarPage() {
  const { incidents, overtimeEntries, makeupDutyEntries, isLoading, error } = useDutyRecords();
  const todayIso = getTodayIsoDate();
  const [currentMonth, setCurrentMonth] = useState<Date>(() => startOfMonth(new Date()));
  const [selectedDateIso, setSelectedDateIso] = useState<string>(todayIso);

  const entriesByDate = useMemo(() => {
    const map = new Map<string, CalendarDayEntry[]>();

    function push(entry: CalendarDayEntry) {
      const existing = map.get(entry.date);
      if (existing) {
        existing.push(entry);
      } else {
        map.set(entry.date, [entry]);
      }
    }

    for (const entry of makeupDutyEntries) {
      push({
        id: `makeup-${entry.id}`,
        kind: 'makeup',
        date: entry.duty_date,
        title: 'Make-Up Duty',
        detail: entry.notes || 'Completed make-up session',
        hoursLabel: `Cleared ${formatHours(entry.hours_rendered)}h`,
        href: '/makeup',
      });
    }

    for (const entry of overtimeEntries) {
      const timeRange =
        entry.start_time && entry.end_time
          ? `${entry.start_time} – ${entry.end_time}`
          : `${formatHours(entry.hours_rendered)}h worked`;
      push({
        id: `overtime-${entry.id}`,
        kind: 'overtime',
        date: entry.duty_date,
        title: 'Extra Duty (Overtime)',
        detail: entry.notes ? `${timeRange} · ${entry.notes}` : timeRange,
        hoursLabel: `Cleared ${formatHours(entry.credited_hours)}h`,
        href: '/overtime',
      });
    }

    for (const incident of incidents) {
      const meta = INCIDENT_CATEGORY_META[incident.incident_type];
      push({
        id: `incident-${incident.id}`,
        kind: 'incident',
        date: incident.incident_date,
        title: meta.shortLabel,
        detail: incident.notes || 'Attendance entry',
        hoursLabel: `Added ${formatHours(incident.calculated_hours)}h`,
        href: '/incidents',
      });
    }

    return map;
  }, [incidents, overtimeEntries, makeupDutyEntries]);

  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    const gridStart = startOfWeek(monthStart);
    const gridEnd = endOfWeek(monthEnd);

    const days: Date[] = [];
    let cursor = gridStart;
    while (cursor <= gridEnd) {
      days.push(cursor);
      cursor = addDays(cursor, 1);
    }
    return days;
  }, [currentMonth]);

  const selectedEntries = entriesByDate.get(selectedDateIso) ?? [];
  const todayDate = parseISO(todayIso);
  const selectedDateObj = parseISO(selectedDateIso);

  function goToToday() {
    setCurrentMonth(startOfMonth(new Date()));
    setSelectedDateIso(todayIso);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Calendar"
        description="See your completed make-up duties, extra duty shifts, and lates or absences by day."
        action={
          <Button type="button" variant="outline" size="sm" onClick={goToToday}>
            Today
          </Button>
        }
      />

      {error ? <Alert variant="destructive">{toFriendlyError(error)}</Alert> : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px] lg:items-start">
        <div className="space-y-4">
          {/* Month Grid Card */}
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3.5 sm:px-5">
              <h2 className="text-base font-semibold tracking-tight text-foreground">
                {format(currentMonth, 'MMMM yyyy')}
              </h2>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Previous month"
                  onClick={() => setCurrentMonth((prev) => subMonths(prev, 1))}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Next month"
                  onClick={() => setCurrentMonth((prev) => addMonths(prev, 1))}
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>

            {isLoading ? (
              <div className="p-4 sm:p-5 space-y-3" aria-label="Loading calendar">
                <span className="sr-only">Loading your calendar...</span>
                <div className="grid grid-cols-7 gap-2">
                  {Array.from({ length: 7 }).map((_, idx) => (
                    <Skeleton key={idx} className="h-4 w-full" />
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-2">
                  {Array.from({ length: 35 }).map((_, idx) => (
                    <Skeleton key={idx} className="h-12 w-full rounded-lg" />
                  ))}
                </div>
              </div>
            ) : (
              <div className="p-2 sm:p-3">
                <div className="grid grid-cols-7 pb-1">
                  {WEEKDAYS.map((day) => (
                    <div
                      key={day}
                      className="py-1.5 text-center text-[11px] font-medium uppercase tracking-wider text-muted-foreground"
                    >
                      {day}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1" role="grid" aria-label={format(currentMonth, 'MMMM yyyy')}>
                  {calendarDays.map((day) => {
                    const iso = format(day, 'yyyy-MM-dd');
                    const dayEntries = entriesByDate.get(iso) ?? [];
                    const inMonth = isSameMonth(day, currentMonth);
                    const isToday = isSameDay(day, todayDate);
                    const isSelected = isSameDay(day, selectedDateObj);

                    const hasMakeup = dayEntries.some((e) => e.kind === 'makeup');
                    const hasOvertime = dayEntries.some((e) => e.kind === 'overtime');
                    const hasIncident = dayEntries.some((e) => e.kind === 'incident');

                    const summaryLabel = [
                      formatDisplayDate(iso),
                      hasMakeup ? 'make-up duty' : null,
                      hasOvertime ? 'extra duty' : null,
                      hasIncident ? 'late or absence' : null,
                    ]
                      .filter(Boolean)
                      .join(', ');

                    return (
                      <button
                        key={iso}
                        type="button"
                        onClick={() => setSelectedDateIso(iso)}
                        aria-label={summaryLabel}
                        aria-pressed={isSelected}
                        className={cn(
                          'flex min-h-12 sm:min-h-16 flex-col items-center justify-between rounded-lg border p-1.5 transition-[background-color,border-color,color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent cursor-pointer',
                          isSelected
                            ? 'border-accent bg-accent-soft/70 text-foreground'
                            : 'border-transparent hover:border-border hover:bg-muted/50',
                          !inMonth && 'opacity-45',
                        )}
                      >
                        <span
                          className={cn(
                            'flex h-6 w-6 items-center justify-center rounded-full text-xs tabular-nums',
                            isToday && !isSelected && 'bg-primary font-semibold text-primary-foreground',
                            isSelected && 'bg-accent font-semibold text-accent-foreground',
                            !isToday && !isSelected && 'font-medium text-foreground',
                          )}
                        >
                          {format(day, 'd')}
                        </span>

                        <div className="flex min-h-2 items-center justify-center gap-1">
                          {hasMakeup ? (
                            <span
                              aria-hidden="true"
                              className="h-1.5 w-1.5 rounded-full bg-success"
                            />
                          ) : null}
                          {hasOvertime ? (
                            <span
                              aria-hidden="true"
                              className="h-1.5 w-1.5 rounded-full bg-accent"
                            />
                          ) : null}
                          {hasIncident ? (
                            <span
                              aria-hidden="true"
                              className="h-1.5 w-1.5 rounded-full bg-warning"
                            />
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </Card>

          {/* 5-Category Visual Legend */}
          <Card variant="subtle" className="p-4 sm:p-5 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Calendar Legend
            </h3>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 text-xs">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-success-surface text-success">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="text-foreground">Completed make-up</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="text-foreground">Extra duty (overtime)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-warning-surface text-warning">
                  <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="text-foreground">Late or absence</span>
              </div>
              <div className="flex items-center gap-2 opacity-75">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground">
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="text-muted-foreground">Classes (coming soon)</span>
              </div>
              <div className="flex items-center gap-2 opacity-75">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-dashed border-info-border bg-info-surface/60 text-info">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="text-muted-foreground">Open slots (coming soon)</span>
              </div>
            </div>
          </Card>

          {/* Future Excel Schedule Import Entry Point */}
          <Card variant="dashed" className="p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-info-surface text-info">
                <Upload className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-foreground">
                    Upload your class schedule
                  </h3>
                  <Badge variant="info">Coming soon</Badge>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Soon you&apos;ll be able to upload an Excel copy of your class schedule so
                  On-Time can highlight open times for make-up duties and extra shifts. You&apos;ll
                  always review and fix any entries before saving.
                </p>
              </div>
            </div>
          </Card>
        </div>

        {/* Selected Day Details Panel */}
        <Card className="p-5 space-y-4 lg:sticky lg:top-6 animate-fade-in">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <CalendarIcon className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <h2 className="truncate text-base font-semibold tracking-tight text-foreground">
                {formatDisplayDate(selectedDateIso)}
              </h2>
            </div>
            {isSameDay(selectedDateObj, todayDate) ? <Badge variant="info">Today</Badge> : null}
          </div>

          {selectedEntries.length === 0 ? (
            <EmptyState
              compact
              title="Nothing logged on this day"
              description="No make-up duties, extra shifts, or lates were recorded for this date."
            />
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border overflow-hidden">
              {selectedEntries.map((entry) => (
                <li key={entry.id}>
                  <Link
                    to={entry.href}
                    className="flex items-start gap-3 bg-surface p-3.5 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md',
                        entry.kind === 'makeup' && 'bg-success-surface text-success',
                        entry.kind === 'overtime' && 'bg-accent-soft text-accent',
                        entry.kind === 'incident' && 'bg-warning-surface text-warning',
                      )}
                    >
                      {entry.kind === 'makeup' ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : entry.kind === 'overtime' ? (
                        <Clock className="h-3.5 w-3.5" />
                      ) : (
                        <AlertCircle className="h-3.5 w-3.5" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="text-sm font-medium text-foreground">{entry.title}</span>
                        <span
                          className={cn(
                            'text-xs font-semibold tabular-nums',
                            entry.kind === 'incident' ? 'text-warning' : 'text-success',
                          )}
                        >
                          {entry.hoursLabel}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground leading-snug">{entry.detail}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <div className="space-y-2 border-t border-border pt-3.5">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Quick add
            </p>
            <div className="grid gap-2">
              <Link
                to="/makeup"
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground shadow-[var(--shadow-xs)] transition-colors hover:bg-primary/90"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Log Make-Up Duty</span>
              </Link>
              <Link
                to="/overtime"
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-foreground shadow-[var(--shadow-xs)] transition-colors hover:bg-muted/70"
              >
                <Clock className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                <span>Log Extra Duty</span>
              </Link>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
