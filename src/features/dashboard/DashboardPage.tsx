import { useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Disclosure } from '@/components/ui/disclosure';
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
import { toFriendlyError } from '@/lib/friendlyErrors';
import { cn } from '@/lib/utils';

const QUICK_ACTION_LINKS = [
  {
    to: '/makeup',
    label: 'Log Make-Up Duty',
    icon: CheckCircle2,
  },
  {
    to: '/overtime',
    label: 'Log Extra Duty',
    icon: Clock,
  },
  {
    to: '/incidents',
    label: 'Record Late / Absence',
    icon: AlertCircle,
  },
  {
    to: '/forecast',
    label: 'Check Estimate',
    icon: TrendingUp,
  },
] as const;

export function DashboardPage() {
  const [setupDismissed, setSetupDismissed] = useState(false);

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
    limit: 6,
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
  const hasSemesterEnd = Boolean(userSettings?.semester_end);
  const hasPolicySelected = Boolean(userSettings?.selected_policy_id);
  const showQuickSetup = !setupDismissed && (hasNoRecords || !hasSemesterEnd);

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
      <Badge variant="success">Extra credit</Badge>
    ) : balance.remainingMakeupHours === 0 ? (
      <Badge variant="success">All caught up</Badge>
    ) : (
      <Badge variant="warning">Hours left</Badge>
    );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Home"
        description="See what you still owe, what you have completed, and what to do next."
      />

      {error ? <Alert variant="destructive">{toFriendlyError(error)}</Alert> : null}

      {isLoading ? (
        <section aria-label="Loading home summary" className="space-y-6">
          <span className="sr-only">Loading your duty summary...</span>
          <Card className="p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-2">
                <Skeleton className="h-3 w-36" />
                <Skeleton className="h-10 w-28" />
              </div>
              <Skeleton className="h-5 w-24 rounded-full" />
            </div>
            <Skeleton className="h-2.5 w-full rounded-full" />
            <Skeleton className="h-10 w-full rounded-lg" />
            <div className="flex flex-wrap gap-2">
              <Skeleton className="h-10 w-40" />
              <Skeleton className="h-10 w-32" />
            </div>
          </Card>
          <Skeleton className="h-14 w-full rounded-xl" />
        </section>
      ) : (
        <>
          {/* Quick Setup Onboarding for First-Time Users */}
          {showQuickSetup ? (
            <Card
              variant="subtle"
              className="p-4 sm:p-5 space-y-3 animate-stagger-item"
              style={{ animationDelay: '0ms' }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="space-y-0.5">
                    <h2 className="text-sm font-semibold text-foreground">Quick Setup</h2>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Three quick steps to personalize On-Time. You can change these anytime in
                      Settings.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Dismiss quick setup"
                  onClick={() => setSetupDismissed(true)}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <ul className="grid gap-2 sm:grid-cols-3 text-xs">
                <li>
                  <Link
                    to="/settings"
                    className="flex h-full items-start gap-2 rounded-lg border border-border bg-surface p-3 transition-colors hover:border-border-strong"
                  >
                    <CheckCircle2
                      className={cn(
                        'mt-0.5 h-4 w-4 shrink-0',
                        hasPolicySelected ? 'text-success' : 'text-muted-foreground/50',
                      )}
                      aria-hidden="true"
                    />
                    <div className="space-y-0.5">
                      <span className="block font-medium text-foreground">
                        1. Pick your department
                      </span>
                      <span className="block text-muted-foreground leading-snug">
                        {unconfirmedCount > 0
                          ? `${unconfirmedCount} rule(s) still need hours set.`
                          : 'Loads your default hour rules.'}
                      </span>
                    </div>
                  </Link>
                </li>
                <li>
                  <Link
                    to="/settings"
                    className="flex h-full items-start gap-2 rounded-lg border border-border bg-surface p-3 transition-colors hover:border-border-strong"
                  >
                    <CheckCircle2
                      className={cn(
                        'mt-0.5 h-4 w-4 shrink-0',
                        hasSemesterEnd ? 'text-success' : 'text-muted-foreground/50',
                      )}
                      aria-hidden="true"
                    />
                    <div className="space-y-0.5">
                      <span className="block font-medium text-foreground">
                        2. Set your term end date
                      </span>
                      <span className="block text-muted-foreground leading-snug">
                        Shows if you&apos;re on track before finals.
                      </span>
                    </div>
                  </Link>
                </li>
                <li>
                  <Link
                    to="/makeup"
                    className="flex h-full items-start gap-2 rounded-lg border border-border bg-surface p-3 transition-colors hover:border-border-strong"
                  >
                    <CheckCircle2
                      className={cn(
                        'mt-0.5 h-4 w-4 shrink-0',
                        !hasNoRecords ? 'text-success' : 'text-muted-foreground/50',
                      )}
                      aria-hidden="true"
                    />
                    <div className="space-y-0.5">
                      <span className="block font-medium text-foreground">
                        3. Log your first entry
                      </span>
                      <span className="block text-muted-foreground leading-snug">
                        Mistakes can always be edited or removed.
                      </span>
                    </div>
                  </Link>
                </li>
              </ul>
            </Card>
          ) : null}

          {/* Hero Status Summary (Basic Layer) */}
          <Card
            role="region"
            aria-labelledby="balance-overview-heading"
            className="p-5 sm:p-6 space-y-5 shadow-[var(--shadow-sm)] animate-stagger-item"
            style={{ animationDelay: '40ms' }}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1.5">
                <h2
                  id="balance-overview-heading"
                  className="text-xs font-medium uppercase tracking-wider text-muted-foreground"
                >
                  Hours you still owe
                </h2>
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <span className="text-4xl font-semibold tracking-tight tabular-nums text-foreground">
                    {formatHours(balance.remainingMakeupHours)}h
                  </span>
                  {balance.surplusCredits > 0 ? (
                    <Badge variant="success">
                      +{formatHours(balance.surplusCredits)}h extra credit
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
                    {progressPercent}% completed
                  </span>
                  <span className="text-muted-foreground tabular-nums">
                    {formatHours(coveredHours)}h completed of{' '}
                    {formatHours(balance.accumulatedPenalties)}h owed
                  </span>
                </div>
                <SegmentedProgress
                  label="Hours completed progress"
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
                    Extra duty ({formatHours(balance.overtimeCredits)}h)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-success" aria-hidden="true" />
                    Make-up ({formatHours(balance.completedMakeupHours)}h)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full bg-muted-foreground/30"
                      aria-hidden="true"
                    />
                    Still owed ({formatHours(balance.remainingMakeupHours)}h)
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground leading-relaxed">
                {balance.surplusCredits > 0
                  ? `You have ${formatHours(balance.surplusCredits)}h of extra credit banked ahead of any future lates or absences.`
                  : 'You\u2019re all caught up right now with 0h owed.'}
              </p>
            )}

            {/* Plain-Language On-Track Message */}
            <div className="flex items-start gap-2.5 rounded-lg border border-border bg-surface-subtle px-3.5 py-2.5 text-xs text-muted-foreground">
              <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              {balance.remainingMakeupHours > 0 ? (
                deadlineStatus === 'future' && pace ? (
                  <p className="leading-relaxed">
                    About{' '}
                    <strong className="font-semibold text-foreground tabular-nums">
                      {formatHours(pace.hoursPerWeek)}h per week
                    </strong>{' '}
                    will clear everything before {formatDisplayDate(userSettings!.semester_end!)} (
                    {pace.daysRemaining} day(s) left).
                  </p>
                ) : deadlineStatus === 'today' ? (
                  <p className="leading-relaxed">
                    Your term ends today ({formatDisplayDate(userSettings!.semester_end!)}). Check
                    in with your department to wrap up remaining hours.
                  </p>
                ) : deadlineStatus === 'past' ? (
                  <p className="leading-relaxed">
                    Your term end date ({formatDisplayDate(userSettings!.semester_end!)}) has passed
                    with {formatHours(balance.remainingMakeupHours)}h left. Update dates in{' '}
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
                    Add your term end date in{' '}
                    <Link
                      to="/settings"
                      className="font-medium text-foreground underline underline-offset-4"
                    >
                      Settings
                    </Link>{' '}
                    to see a weekly pace, or try the{' '}
                    <Link
                      to="/forecast"
                      className="font-medium text-foreground underline underline-offset-4"
                    >
                      What-If Planner
                    </Link>
                    .
                  </p>
                )
              ) : (
                <p className="leading-relaxed">No hours left to finish. Great job staying on top of your schedule!</p>
              )}
            </div>

            {/* Clear Next Actions */}
            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
              <Link
                to="/calendar"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-medium text-accent-foreground shadow-[var(--shadow-xs)] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] hover:bg-accent/90 active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
              >
                <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Check Open Time</span>
              </Link>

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

          {/* Progressive Disclosure: Detailed Breakdown */}
          <Disclosure
            title="Show full breakdown"
            subtitle="See extra duty hours, completed make-up, lates, absences, and how your balance is calculated."
            contentClassName="space-y-4 bg-surface"
          >
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-lg border border-border bg-surface-subtle p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-success-surface text-success">
                      <ArrowDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <h3 className="text-sm font-medium text-foreground">Hours completed</h3>
                  </div>
                  <span className="text-xs font-medium text-success tabular-nums">
                    {formatHours(balance.totalCredits)}h total
                  </span>
                </div>

                <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-0.5">
                    <dt className="text-xs text-muted-foreground">Extra duty worked</dt>
                    <dd className="text-lg font-semibold tabular-nums text-foreground">
                      {formatHours(balance.totalOvertimeRendered)}h
                    </dd>
                  </div>
                  <div className="space-y-0.5">
                    <dt className="text-xs text-muted-foreground">Extra duty credit</dt>
                    <dd className="text-lg font-semibold tabular-nums text-accent">
                      {formatHours(balance.overtimeCredits)}h
                    </dd>
                  </div>
                  <div className="space-y-0.5">
                    <dt className="text-xs text-muted-foreground">Completed make-up</dt>
                    <dd className="text-lg font-semibold tabular-nums text-success">
                      {formatHours(balance.completedMakeupHours)}h
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-lg border border-border bg-surface-subtle p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        'flex h-6 w-6 items-center justify-center rounded-md',
                        balance.accumulatedPenalties > 0
                          ? 'bg-warning-surface text-warning'
                          : 'bg-muted text-muted-foreground',
                      )}
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <h3 className="text-sm font-medium text-foreground">Lates &amp; absences</h3>
                  </div>
                  <span className="text-xs font-medium text-muted-foreground tabular-nums">
                    {balance.counts.totalIncidents} logged
                  </span>
                </div>

                <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-0.5">
                    <dt className="text-xs text-muted-foreground">Hours added</dt>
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
                    <dt className="text-xs text-muted-foreground">Total lates</dt>
                    <dd className="text-lg font-semibold tabular-nums text-foreground">
                      {balance.counts.totalLates}
                    </dd>
                  </div>
                  <div className="space-y-0.5">
                    <dt className="text-xs text-muted-foreground">Total absences</dt>
                    <dd className="text-lg font-semibold tabular-nums text-foreground">
                      {balance.counts.totalAbsences}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            <p className="text-xs text-muted-foreground tabular-nums leading-relaxed">
              How it adds up: {balance.formulaSummary}
            </p>
          </Disclosure>

          {/* Recent Activity History */}
          <section
            aria-labelledby="recent-activity-heading"
            className="space-y-3 animate-stagger-item"
            style={{ animationDelay: '80ms' }}
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                id="recent-activity-heading"
                className="text-sm font-semibold tracking-tight text-foreground"
              >
                Recent Activity
              </h2>
              <Link
                to="/calendar"
                className="text-xs font-medium text-accent hover:underline underline-offset-4"
              >
                View calendar
              </Link>
            </div>

            {activity.length === 0 ? (
              <EmptyState
                icon={<Clock className="h-5 w-5" />}
                title="No activity yet"
                description="Log a completed make-up shift, extra duty, or late/absence to see your recent updates here."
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
                                isCredit ? 'text-success' : 'text-warning',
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
    </div>
  );
}
