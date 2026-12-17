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
import { buildActivityFeed, calculateObligationPace } from '@/domain/activity';
import { formatHours } from '@/domain/hours';
import { formatDisplayDate } from '@/domain/time';
import { useDutyRecords } from '@/features/records/useDutyRecords';

const QUICK_ACTIONS = [
  {
    to: '/incidents',
    label: 'Log Incident',
    sublabel: 'Late or absence',
    icon: AlertCircle,
  },
  {
    to: '/overtime',
    label: 'Add Overtime',
    sublabel: 'Log rendered hours',
    icon: Clock,
  },
  {
    to: '/makeup',
    label: 'Record Make-Up',
    sublabel: 'Completed duty',
    icon: CheckCircle2,
  },
  {
    to: '/forecast',
    label: 'View Forecast',
    sublabel: 'Projections',
    icon: TrendingUp,
  },
] as const;

export function DashboardPage() {
  const {
    incidents,
    overtimeEntries,
    makeupDutyEntries,
    userSettings,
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
        <section
          aria-label="Loading dashboard"
          className="rounded-xl border border-border bg-surface p-6 text-sm text-muted-foreground"
        >
          Loading your duty records...
        </section>
      ) : (
        <>
          {/* Hero Balance Summary */}
          <section
            aria-labelledby="balance-overview-heading"
            className="rounded-xl border border-border bg-surface p-5 sm:p-6 space-y-4"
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
              {pace ? (
                <p>
                  <strong className="text-foreground">
                    ~{formatHours(pace.hoursPerWeek)}h / week
                  </strong>{' '}
                  needed across {pace.daysRemaining} day(s) to clear obligations before{' '}
                  {formatDisplayDate(userSettings!.semester_end!)}.
                </p>
              ) : balance.remainingMakeupHours > 0 ? (
                <p>
                  Set a semester end date in{' '}
                  <Link to="/settings" className="font-medium text-foreground underline underline-offset-4">
                    Settings
                  </Link>{' '}
                  to see weekly pace, or simulate scenarios in{' '}
                  <Link to="/forecast" className="font-medium text-foreground underline underline-offset-4">
                    Forecast
                  </Link>
                  .
                </p>
              ) : (
                <p>No remaining make-up obligations.</p>
              )}
            </div>
          </section>

          {/* Quick Actions */}
          <section aria-labelledby="quick-actions-heading" className="space-y-3">
            <h2 id="quick-actions-heading" className="text-sm font-semibold text-foreground">
              Quick Actions
            </h2>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {QUICK_ACTIONS.map((action) => {
                const Icon = action.icon;
                return (
                  <Link
                    key={action.to}
                    to={action.to}
                    className="flex min-h-14 items-center gap-3 rounded-xl border border-border bg-surface p-3.5 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <span className="block truncate text-sm font-medium text-foreground">
                        {action.label}
                      </span>
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {action.sublabel}
                      </span>
                    </div>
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
            <dl className="grid grid-cols-2 divide-y divide-border rounded-xl border border-border bg-surface sm:grid-cols-3">
              <div className="p-4 space-y-1 border-r border-border">
                <dt className="text-xs text-muted-foreground">Accumulated Penalties</dt>
                <dd className="text-lg font-semibold tabular-nums text-foreground">
                  {formatHours(balance.accumulatedPenalties)}h
                </dd>
              </div>
              <div className="p-4 space-y-1 sm:border-r sm:border-border">
                <dt className="text-xs text-muted-foreground">Overtime Rendered</dt>
                <dd className="text-lg font-semibold tabular-nums text-foreground">
                  {formatHours(balance.totalOvertimeRendered)}h
                </dd>
              </div>
              <div className="p-4 space-y-1 border-r border-border sm:border-r-0">
                <dt className="text-xs text-muted-foreground">Overtime Credits Applied</dt>
                <dd className="text-lg font-semibold tabular-nums text-foreground">
                  {formatHours(balance.overtimeCredits)}h
                </dd>
              </div>
              <div className="p-4 space-y-1 sm:border-r sm:border-border">
                <dt className="text-xs text-muted-foreground">Completed Make-Up</dt>
                <dd className="text-lg font-semibold tabular-nums text-foreground">
                  {formatHours(balance.completedMakeupHours)}h
                </dd>
              </div>
              <div className="p-4 space-y-1 border-r border-border">
                <dt className="text-xs text-muted-foreground">Total Lates</dt>
                <dd className="text-lg font-semibold tabular-nums text-foreground">
                  {balance.counts.totalLates}
                </dd>
              </div>
              <div className="p-4 space-y-1">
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
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-foreground">{item.title}</span>
                          <Badge variant={item.tone === 'credit' ? 'success' : 'secondary'}>
                            {item.hoursLabel}
                          </Badge>
                        </div>
                        <p className="truncate text-xs text-muted-foreground">
                          {formatDisplayDate(item.date)} · {item.detail}
                        </p>
                      </div>
                      <ChevronRight
                        className="h-4 w-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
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
