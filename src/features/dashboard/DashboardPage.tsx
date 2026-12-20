import { useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Clock,
  Search,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { SegmentedProgress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import {
  buildActivityFeed,
  calculateObligationPace,
  getSemesterDeadlineStatus,
} from '@/domain/activity';
import { formatHours } from '@/domain/hours';
import { formatDisplayDate } from '@/domain/time';
import { useDutyRecords } from '@/features/records/useDutyRecords';
import { cn } from '@/lib/utils';

const QUICK_ACTION_LINKS = [
  {
    to: '/overtime',
    label: 'Add Overtime',
    icon: Clock,
  },
  {
    to: '/makeup',
    label: 'Record Make-Up',
    icon: CheckCircle2,
  },
  {
    to: '/forecast',
    label: 'View Forecast',
    icon: TrendingUp,
  },
  {
    to: '/incidents',
    label: 'Log Incident',
    icon: AlertCircle,
  },
] as const;

export function DashboardPage() {
  const [overtimeFinderOpen, setOvertimeFinderOpen] = useState(false);

  const {
    incidents,
    overtimeEntries,
    makeupDutyEntries,
    userSettings,
    effectivePolicy,
    balance,
    isLoading,
    error,
  } = useDutyRecords();

  const activity = buildActivityFeed({
    incidents,
    overtimeEntries,
    makeupDutyEntries,
    limit: 8,
  });

  const pace = calculateObligationPace(
    balance.remainingMakeupHours,
    userSettings?.semester_end ?? null,
  );
  const deadlineStatus = getSemesterDeadlineStatus(userSettings?.semester_end ?? null);

  const unconfirmedCount = Object.values(effectivePolicy.rules).filter(
    (rule) => rule.source === 'unconfirmed',
  ).length;
  const hasNoRecords =
    balance.counts.totalIncidents === 0 &&
    balance.counts.overtimeEntries === 0 &&
    balance.counts.makeupDutyEntries === 0;

  const hasObligations = balance.accumulatedPenalties > 0;
  const coveredHours = hasObligations
    ? Math.min(balance.totalCredits, balance.accumulatedPenalties)
    : 0;
  const progressPercent = hasObligations
    ? Math.min(100, Math.round((balance.totalCredits / balance.accumulatedPenalties) * 100))
    : 0;
  const overtimeSegmentPercent = hasObligations
    ? Math.min(100, (balance.overtimeCredits / balance.accumulatedPenalties) * 100)
    : 0;
  const makeupSegmentPercent = hasObligations
    ? Math.max(
        0,
        Math.min(
          100 - overtimeSegmentPercent,
          (balance.completedMakeupHours / balance.accumulatedPenalties) * 100,
        ),
      )
    : 0;

  const statusBadge =
    balance.surplusCredits > 0 ? (
      <Badge variant="success">Surplus Credit</Badge>
    ) : balance.remainingMakeupHours === 0 ? (
      <Badge variant="success">All Clear</Badge>
    ) : (
      <Badge variant="warning">Action Needed</Badge>
    );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Your live make-up duty balance, credits, and recent activity."
      />

      {error ? <Alert variant="destructive">{error.message}</Alert> : null}

      {isLoading ? (
        <section aria-label="Loading dashboard" className="space-y-6">
          <span className="sr-only">Loading your duty records...</span>
          <Card className="p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-2">
                <Skeleton className="h-3 w-40" />
                <Skeleton className="h-10 w-28" />
              </div>
              <Skeleton className="h-5 w-24 rounded-full" />
            </div>
            <Skeleton className="h-2.5 w-full rounded-full" />
            <Skeleton className="h-10 w-full rounded-lg" />
            <div className="flex flex-wrap gap-2">
              <Skeleton className="h-10 w-44" />
              <Skeleton className="h-10 w-28" />
              <Skeleton className="h-10 w-32" />
            </div>
          </Card>
          <div className="grid gap-4 lg:grid-cols-2">
            {Array.from({ length: 2 }).map((_, idx) => (
              <Card key={idx} className="p-5 space-y-4">
                <Skeleton className="h-4 w-40" />
                <div className="grid grid-cols-3 gap-3">
                  {Array.from({ length: 3 }).map((__, colIdx) => (
                    <div key={colIdx} className="space-y-2">
                      <Skeleton className="h-3 w-16" />
                      <Skeleton className="h-6 w-12" />
                    </div>
                  ))}
                </div>
              </Card>
            ))}
          </div>
        </section>
      ) : (
        <>
          {unconfirmedCount > 0 && hasNoRecords ? (
            <Alert variant="warning">
              <strong>{unconfirmedCount} incident categories</strong> are unconfirmed in your
              policy.{' '}
              <Link
                to="/settings"
                className="font-medium underline underline-offset-4 hover:opacity-80"
              >
                Configure them in Settings
              </Link>{' '}
              before logging.
            </Alert>
          ) : null}

          {/* Hero Balance & Progress Summary */}
          <Card
            className="p-5 sm:p-6 space-y-5 shadow-[var(--shadow-sm)] animate-stagger-item"
            style={{ animationDelay: '0ms' }}
            aria-labelledby="balance-overview-heading"
            role="region"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1.5">
                <h2
                  id="balance-overview-heading"
                  className="text-xs font-medium uppercase tracking-wider text-muted-foreground"
                >
                  Remaining Make-Up Hours
                </h2>
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <span className="text-4xl font-semibold tracking-tight tabular-nums text-foreground">
                    {formatHours(balance.remainingMakeupHours)}h
                  </span>
                  {balance.surplusCredits > 0 ? (
                    <Badge variant="success">
                      +{formatHours(balance.surplusCredits)}h surplus credit
                    </Badge>
                  ) : null}
                </div>
              </div>
              {statusBadge}
            </div>

            {hasObligations ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium text-foreground tabular-nums">
                    {progressPercent}% cleared
                  </span>
                  <span className="text-muted-foreground tabular-nums">
                    {formatHours(coveredHours)}h of {formatHours(balance.accumulatedPenalties)}h
                    covered
                  </span>
                </div>
                <SegmentedProgress
                  label="Obligation progress"
                  totalValue={progressPercent}
                  segments={[
                    {
                      id: 'overtime',
                      value: overtimeSegmentPercent,
                      className: 'bg-accent',
                    },
                    {
                      id: 'makeup',
                      value: makeupSegmentPercent,
                      className: 'bg-success',
                    },
                  ]}
                />
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
                    Overtime credits ({formatHours(balance.overtimeCredits)}h)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-success" aria-hidden="true" />
                    Completed make-up ({formatHours(balance.completedMakeupHours)}h)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-muted-foreground/30" aria-hidden="true" />
                    Remaining ({formatHours(balance.remainingMakeupHours)}h)
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground leading-relaxed">
                {balance.formulaSummary}
              </p>
            )}

            <div className="flex items-start gap-2.5 rounded-lg border border-border bg-surface-subtle px-3.5 py-2.5 text-xs text-muted-foreground">
              <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              {balance.remainingMakeupHours > 0 ? (
                deadlineStatus === 'future' && pace ? (
                  <p className="leading-relaxed">
                    <strong className="font-semibold text-foreground tabular-nums">
                      ~{formatHours(pace.hoursPerWeek)}h / week
                    </strong>{' '}
                    needed across {pace.daysRemaining} day(s) to clear obligations before{' '}
                    {formatDisplayDate(userSettings!.semester_end!)}.
                  </p>
                ) : deadlineStatus === 'today' ? (
                  <p className="leading-relaxed">
                    Your semester ends today ({formatDisplayDate(userSettings!.semester_end!)}).
                    Coordinate with your department to settle remaining hours.
                  </p>
                ) : deadlineStatus === 'past' ? (
                  <p className="leading-relaxed">
                    Your semester end date ({formatDisplayDate(userSettings!.semester_end!)}) has
                    passed with {formatHours(balance.remainingMakeupHours)}h remaining. Update dates
                    in{' '}
                    <Link
                      to="/settings"
                      className="font-medium text-foreground underline underline-offset-4"
                    >
                      Settings
                    </Link>{' '}
                    if a new term has started.
                  </p>
                ) : (
                  <p className="leading-relaxed">
                    Set a semester end date in{' '}
                    <Link
                      to="/settings"
                      className="font-medium text-foreground underline underline-offset-4"
                    >
                      Settings
                    </Link>{' '}
                    to see weekly pace, or simulate scenarios in{' '}
                    <Link
                      to="/forecast"
                      className="font-medium text-foreground underline underline-offset-4"
                    >
                      Forecast
                    </Link>
                    .
                  </p>
                )
              ) : (
                <p className="leading-relaxed">No remaining make-up obligations.</p>
              )}
            </div>

            {hasObligations ? (
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                {balance.formulaSummary}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
              <Button
                type="button"
                variant="accent"
                size="sm"
                className="min-h-10 px-4 text-xs"
                onClick={() => setOvertimeFinderOpen(true)}
              >
                <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Find Available Overtime</span>
              </Button>

              {QUICK_ACTION_LINKS.map((action) => {
                const Icon = action.icon;
                return (
                  <Link
                    key={action.to}
                    to={action.to}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 py-2 text-xs font-medium text-foreground shadow-[var(--shadow-xs)] transition-[background-color,border-color,transform] duration-150 ease-[var(--ease-out)] hover:border-border-strong hover:bg-muted/70 active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span>{action.label}</span>
                  </Link>
                );
              })}
            </div>
          </Card>

          {/* Grouped Obligation & Credit Breakdown */}
          <section
            aria-labelledby="summary-breakdown-heading"
            className="space-y-3 animate-stagger-item"
            style={{ animationDelay: '50ms' }}
          >
            <h2
              id="summary-breakdown-heading"
              className="text-sm font-semibold tracking-tight text-foreground"
            >
              Obligation &amp; Credit Breakdown
            </h2>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card className="p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-md bg-success-surface text-success">
                      <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <h3 className="text-sm font-medium text-foreground">
                      Credits &amp; Completed Duty
                    </h3>
                  </div>
                  <span className="text-[11px] font-medium text-success tabular-nums">
                    {formatHours(balance.totalCredits)}h total
                  </span>
                </div>

                <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="space-y-0.5">
                    <dt className="text-xs text-muted-foreground">Overtime Rendered</dt>
                    <dd className="text-lg font-semibold tabular-nums text-foreground">
                      {formatHours(balance.totalOvertimeRendered)}h
                    </dd>
                  </div>
                  <div className="space-y-0.5">
                    <dt className="text-xs text-muted-foreground">Overtime Credits Applied</dt>
                    <dd className="text-lg font-semibold tabular-nums text-accent">
                      {formatHours(balance.overtimeCredits)}h
                    </dd>
                  </div>
                  <div className="space-y-0.5">
                    <dt className="text-xs text-muted-foreground">Completed Make-Up</dt>
                    <dd className="text-lg font-semibold tabular-nums text-success">
                      {formatHours(balance.completedMakeupHours)}h
                    </dd>
                  </div>
                </dl>
              </Card>

              <Card className="p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        'flex h-7 w-7 items-center justify-center rounded-md',
                        balance.accumulatedPenalties > 0
                          ? 'bg-warning-surface text-warning'
                          : 'bg-muted text-muted-foreground',
                      )}
                    >
                      <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <h3 className="text-sm font-medium text-foreground">
                      Obligations &amp; Incidents
                    </h3>
                  </div>
                  <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                    {balance.counts.totalIncidents} logged
                  </span>
                </div>

                <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="space-y-0.5">
                    <dt className="text-xs text-muted-foreground">Accumulated Penalties</dt>
                    <dd
                      className={cn(
                        'text-lg font-semibold tabular-nums',
                        balance.accumulatedPenalties > 0 ? 'text-warning' : 'text-foreground',
                      )}
                    >
                      {formatHours(balance.accumulatedPenalties)}h
                    </dd>
                  </div>
                  <div className="space-y-0.5">
                    <dt className="text-xs text-muted-foreground">Total Lates</dt>
                    <dd className="text-lg font-semibold tabular-nums text-foreground">
                      {balance.counts.totalLates}
                    </dd>
                  </div>
                  <div className="space-y-0.5">
                    <dt className="text-xs text-muted-foreground">Total Absences</dt>
                    <dd className="text-lg font-semibold tabular-nums text-foreground">
                      {balance.counts.totalAbsences}
                    </dd>
                  </div>
                </dl>
              </Card>
            </div>
          </section>

          {/* Recent Activity History */}
          <section
            aria-labelledby="recent-activity-heading"
            className="space-y-3 animate-stagger-item"
            style={{ animationDelay: '100ms' }}
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                id="recent-activity-heading"
                className="text-sm font-semibold tracking-tight text-foreground"
              >
                Recent Activity
              </h2>
              <span className="text-xs text-muted-foreground tabular-nums">
                {activity.length} shown
              </span>
            </div>

            {activity.length === 0 ? (
              <EmptyState
                icon={<Clock className="h-5 w-5" />}
                title="No duty activity yet"
                description="Use a quick action above to log an overtime shift, record completed make-up duty, or log an attendance incident."
              />
            ) : (
              <Card className="overflow-hidden">
                <ul className="divide-y divide-border">
                  {activity.map((item) => {
                    const isCredit = item.tone === 'credit';
                    return (
                      <li key={item.id}>
                        <Link
                          to={item.href}
                          className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5 transition-colors duration-150 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              aria-hidden="true"
                              className={cn(
                                'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                                isCredit
                                  ? 'bg-success-surface text-success'
                                  : 'bg-warning-surface text-warning',
                              )}
                            >
                              {isCredit ? (
                                <ArrowDownLeft className="h-4 w-4" />
                              ) : (
                                <ArrowUpRight className="h-4 w-4" />
                              )}
                            </span>
                            <div className="min-w-0 space-y-0.5">
                              <span className="block truncate text-sm font-medium text-foreground">
                                {item.title}
                              </span>
                              <p className="truncate text-xs text-muted-foreground">
                                {formatDisplayDate(item.date)} · {item.detail}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={cn(
                                'text-sm font-semibold tabular-nums',
                                isCredit ? 'text-success' : 'text-foreground',
                              )}
                            >
                              {item.hoursLabel}
                            </span>
                            <ChevronRight
                              className="h-4 w-4 text-muted-foreground"
                              aria-hidden="true"
                            />
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            )}
          </section>
        </>
      )}

      {/* Future Schedule Availability Entry Point */}
      <Dialog
        open={overtimeFinderOpen}
        onClose={() => setOvertimeFinderOpen(false)}
        title="Find Available Overtime"
        description="Schedule-based overtime recommendations are planned for a future release."
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setOvertimeFinderOpen(false)}
            >
              Close
            </Button>
            <Link
              to="/forecast"
              onClick={() => setOvertimeFinderOpen(false)}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-border bg-surface px-3 text-xs font-medium text-foreground shadow-[var(--shadow-xs)] transition-colors hover:bg-muted"
            >
              <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Open Forecast</span>
            </Link>
            <Link
              to="/overtime"
              onClick={() => setOvertimeFinderOpen(false)}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground shadow-[var(--shadow-xs)] transition-colors hover:bg-primary/90"
            >
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Log Overtime</span>
            </Link>
          </>
        }
      >
        <div className="flex items-start gap-3 rounded-lg border border-info-border bg-info-surface p-3.5 text-xs text-info leading-relaxed">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div className="space-y-1">
            <Badge variant="info">Coming soon</Badge>
            <p>
              Soon you&apos;ll be able to import your class and duty schedule to automatically spot
              open windows for overtime shifts. For now, log completed overtime directly or model
              extra hours in Forecast.
            </p>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
