import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Clock,
  TrendingUp,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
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

const QUICK_ACTIONS = [
  {
    to: '/incidents',
    label: 'Log Incident',
    icon: AlertCircle,
  },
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
] as const;

export function DashboardPage() {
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
          <div className="rounded-xl border border-border bg-surface p-5 sm:p-6 space-y-4">
            <Skeleton className="h-3 w-36" />
            <Skeleton className="h-10 w-28" />
            <Skeleton className="h-3 w-3/4" />
            <div className="flex flex-wrap gap-2 pt-1">
              <Skeleton className="h-10 w-28" />
              <Skeleton className="h-10 w-28" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="bg-surface p-4 space-y-2">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-6 w-14" />
              </div>
            ))}
          </div>
        </section>
      ) : (
        <>
          {unconfirmedCount > 0 && hasNoRecords ? (
            <Alert>
              <strong>{unconfirmedCount} incident categories</strong> are unconfirmed in your
              policy.{' '}
              <Link
                to="/settings"
                className="font-medium text-foreground underline underline-offset-4"
              >
                Configure them in Settings
              </Link>{' '}
              before logging.
            </Alert>
          ) : null}

          {/* Hero Balance Summary */}
          <section
            aria-labelledby="balance-overview-heading"
            className="rounded-xl border border-border bg-surface p-5 sm:p-6 space-y-4 shadow-[0_1px_2px_rgba(23,23,23,0.04)]"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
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

            <p className="text-xs text-muted-foreground leading-relaxed">
              {balance.formulaSummary}
            </p>

            <div className="flex items-start gap-2.5 border-t border-border pt-3.5 text-xs text-muted-foreground">
              <CalendarClock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              {balance.remainingMakeupHours > 0 ? (
                deadlineStatus === 'future' && pace ? (
                  <p>
                    <strong className="text-foreground">
                      ~{formatHours(pace.hoursPerWeek)}h / week
                    </strong>{' '}
                    needed across {pace.daysRemaining} day(s) to clear obligations before{' '}
                    {formatDisplayDate(userSettings!.semester_end!)}.
                  </p>
                ) : deadlineStatus === 'today' ? (
                  <p>
                    Your semester ends today ({formatDisplayDate(userSettings!.semester_end!)}).
                    Coordinate with your department to settle remaining hours.
                  </p>
                ) : deadlineStatus === 'past' ? (
                  <p>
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
                  <p>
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
                <p>No remaining make-up obligations.</p>
              )}
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {QUICK_ACTIONS.map((action, index) => {
                const Icon = action.icon;
                const isPrimary = index === 0;
                return (
                  <Link
                    key={action.to}
                    to={action.to}
                    className={
                      isPrimary
                        ? 'inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-3.5 py-2 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2'
                        : 'inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-surface px-3.5 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2'
                    }
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{action.label}</span>
                  </Link>
                );
              })}
            </div>
          </section>

          {/* Summary Breakdown */}
          <section aria-labelledby="summary-breakdown-heading" className="space-y-3">
            <h2 id="summary-breakdown-heading" className="text-sm font-semibold text-foreground">
              Obligation &amp; Credit Breakdown
            </h2>
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border lg:grid-cols-3">
              <div className="bg-surface p-4 space-y-1">
                <dt className="text-xs text-muted-foreground">Accumulated Penalties</dt>
                <dd className="text-lg font-semibold tabular-nums text-foreground">
                  {formatHours(balance.accumulatedPenalties)}h
                </dd>
              </div>
              <div className="bg-surface p-4 space-y-1">
                <dt className="text-xs text-muted-foreground">Overtime Rendered</dt>
                <dd className="text-lg font-semibold tabular-nums text-foreground">
                  {formatHours(balance.totalOvertimeRendered)}h
                </dd>
              </div>
              <div className="bg-surface p-4 space-y-1">
                <dt className="text-xs text-muted-foreground">Overtime Credits Applied</dt>
                <dd className="text-lg font-semibold tabular-nums text-foreground">
                  {formatHours(balance.overtimeCredits)}h
                </dd>
              </div>
              <div className="bg-surface p-4 space-y-1">
                <dt className="text-xs text-muted-foreground">Completed Make-Up</dt>
                <dd className="text-lg font-semibold tabular-nums text-foreground">
                  {formatHours(balance.completedMakeupHours)}h
                </dd>
              </div>
              <div className="bg-surface p-4 space-y-1">
                <dt className="text-xs text-muted-foreground">Total Lates</dt>
                <dd className="text-lg font-semibold tabular-nums text-foreground">
                  {balance.counts.totalLates}
                </dd>
              </div>
              <div className="bg-surface p-4 space-y-1">
                <dt className="text-xs text-muted-foreground">Total Absences</dt>
                <dd className="text-lg font-semibold tabular-nums text-foreground">
                  {balance.counts.totalAbsences}
                </dd>
              </div>
            </dl>
          </section>

          {/* Recent Activity History */}
          <section aria-labelledby="recent-activity-heading" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 id="recent-activity-heading" className="text-sm font-semibold text-foreground">
                Recent Activity
              </h2>
              <span className="text-xs text-muted-foreground">{activity.length} shown</span>
            </div>

            {activity.length === 0 ? (
              <div className="rounded-xl border border-border bg-surface p-6 text-center space-y-1.5">
                <p className="text-sm font-medium text-foreground">No duty activity yet</p>
                <p className="text-xs text-muted-foreground">
                  Use a quick action above to log an incident, overtime shift, or completed make-up
                  duty.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
                {activity.map((item) => (
                  <li key={item.id}>
                    <Link
                      to={item.href}
                      className="flex items-center justify-between gap-3 p-4 transition-colors hover:bg-muted/60"
                    >
                      <div className="min-w-0 space-y-1">
                        <span className="block text-sm font-medium text-foreground">
                          {item.title}
                        </span>
                        <p className="truncate text-xs text-muted-foreground">
                          {formatDisplayDate(item.date)} · {item.detail}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={cn(
                            'text-sm font-semibold tabular-nums',
                            item.tone === 'credit' ? 'text-success' : 'text-foreground',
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
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
