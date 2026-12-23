import { useMemo, useState } from 'react';
import { endOfMonth, parseISO } from 'date-fns';
import { Info, RotateCcw, TrendingUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Disclosure } from '@/components/ui/disclosure';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import {
  analyzeHistoricalRates,
  buildEndOfMonthProjection,
  buildEndOfSemesterProjection,
  buildProjectionSeries,
  simulateScenario,
} from '@/domain/forecast';
import { formatHours } from '@/domain/hours';
import { formatDisplayDate } from '@/domain/time';
import { useDutyRecords } from '@/features/records/useDutyRecords';
import { toFriendlyError } from '@/lib/friendlyErrors';

export function ForecastPage() {
  const {
    incidents,
    overtimeEntries,
    makeupDutyEntries,
    userSettings,
    effectivePolicy,
    conversionRatio,
    balance,
    isLoading,
    error,
  } = useDutyRecords();

  const [additionalLates, setAdditionalLates] = useState<string>('0');
  const [additionalAbsences, setAdditionalAbsences] = useState<string>('0');
  const [additionalOvertimeHours, setAdditionalOvertimeHours] = useState<string>('0');
  const [additionalMakeupHours, setAdditionalMakeupHours] = useState<string>('0');

  const rates = useMemo(
    () =>
      analyzeHistoricalRates({
        incidents,
        overtimeEntries,
        makeupDutyEntries,
        semesterStart: userSettings?.semester_start ?? null,
      }),
    [incidents, overtimeEntries, makeupDutyEntries, userSettings?.semester_start],
  );

  const endOfMonthProjection = useMemo(
    () =>
      buildEndOfMonthProjection({
        currentBalance: balance,
        rates,
      }),
    [balance, rates],
  );

  const endOfSemesterProjection = useMemo(
    () =>
      buildEndOfSemesterProjection({
        currentBalance: balance,
        rates,
        semesterEndIso: userSettings?.semester_end ?? null,
      }),
    [balance, rates, userSettings?.semester_end],
  );

  const scenario = useMemo(
    () =>
      simulateScenario({
        currentBalance: balance,
        effectivePolicy,
        conversionRatio,
        scenario: {
          additionalLates: Number(additionalLates) || 0,
          additionalAbsences: Number(additionalAbsences) || 0,
          additionalOvertimeHours: Number(additionalOvertimeHours) || 0,
          additionalMakeupHours: Number(additionalMakeupHours) || 0,
        },
      }),
    [
      balance,
      effectivePolicy,
      conversionRatio,
      additionalLates,
      additionalAbsences,
      additionalOvertimeHours,
      additionalMakeupHours,
    ],
  );

  const chartSeries = useMemo(() => {
    const now = new Date();
    const semEnd = userSettings?.semester_end ? parseISO(userSettings.semester_end) : null;
    return buildProjectionSeries({
      currentBalance: balance,
      rates,
      scenarioDeltaNet: scenario.deltaNetHours,
      endOfMonthDate: endOfMonth(now),
      semesterEndDate: endOfSemesterProjection ? semEnd : null,
      referenceDate: now,
    });
  }, [balance, rates, scenario.deltaNetHours, userSettings?.semester_end, endOfSemesterProjection]);

  function resetScenario() {
    setAdditionalLates('0');
    setAdditionalAbsences('0');
    setAdditionalOvertimeHours('0');
    setAdditionalMakeupHours('0');
  }

  const hasActiveScenario =
    Number(additionalLates) > 0 ||
    Number(additionalAbsences) > 0 ||
    Number(additionalOvertimeHours) > 0 ||
    Number(additionalMakeupHours) > 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Estimate"
        description="See if you\u2019re on track to finish on time and test how extra shifts or lates could change your hours."
      />

      <Alert variant="info" className="flex items-start gap-2.5">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p>
          These numbers are <strong>hypothetical estimates</strong> only and never change your
          actual saved hours.
        </p>
      </Alert>

      {error ? <Alert variant="destructive">{toFriendlyError(error)}</Alert> : null}

      {isLoading ? (
        <section aria-label="Loading forecast" className="space-y-6">
          <span className="sr-only">Analyzing your historical records...</span>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, idx) => (
              <Card key={idx} className="p-5 space-y-2.5">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-8 w-16" />
                <Skeleton className="h-3 w-36" />
              </Card>
            ))}
          </div>
          <Card className="p-6 space-y-4">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-56 w-full" />
          </Card>
        </section>
      ) : (
        <>
          {/* Actual vs Projected Summary */}
          <section aria-labelledby="projections-heading" className="space-y-3">
            <h2
              id="projections-heading"
              className="text-sm font-semibold tracking-tight text-foreground"
            >
              Actual vs. Projected Balance
            </h2>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Card className="p-5 space-y-2 shadow-[var(--shadow-sm)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">Current Balance</span>
                  <Badge variant="default">Actual</Badge>
                </div>
                <p className="text-2xl font-semibold tabular-nums text-foreground">
                  {formatHours(balance.remainingMakeupHours)}h
                </p>
                <p className="text-xs text-muted-foreground">
                  {balance.surplusCredits > 0
                    ? `+${formatHours(balance.surplusCredits)}h surplus credit`
                    : 'Verified from logged records'}
                </p>
              </Card>

              <Card variant="dashed" className="p-5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">End of Month</span>
                  <Badge variant="info">Projected</Badge>
                </div>
                <p className="text-2xl font-semibold tabular-nums text-foreground">
                  {formatHours(endOfMonthProjection.projectedRemainingHours)}h
                </p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  By {formatDisplayDate(endOfMonthProjection.targetDateIso)} (
                  {endOfMonthProjection.daysAhead}d)
                </p>
              </Card>

              <Card variant="dashed" className="p-5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">End of Semester</span>
                  <Badge variant="info">Projected</Badge>
                </div>
                {endOfSemesterProjection ? (
                  <>
                    <p className="text-2xl font-semibold tabular-nums text-foreground">
                      {formatHours(endOfSemesterProjection.projectedRemainingHours)}h
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      By {formatDisplayDate(endOfSemesterProjection.targetDateIso)} (
                      {endOfSemesterProjection.daysAhead}d)
                    </p>
                  </>
                ) : (
                  <p className="pt-1 text-xs leading-relaxed text-muted-foreground">
                    Set a future semester end date in{' '}
                    <Link
                      to="/settings"
                      className="font-medium text-foreground underline underline-offset-4"
                    >
                      Settings
                    </Link>{' '}
                    to view end-of-semester projections.
                  </p>
                )}
              </Card>
            </div>
          </section>

          {/* Interactive What-If Planner */}
          <Card
            role="region"
            aria-labelledby="scenario-simulator-heading"
            className="p-5 sm:p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    id="scenario-simulator-heading"
                    className="text-base font-semibold tracking-tight text-foreground"
                  >
                    What-If Planner
                  </h2>
                  <Badge variant="outline">Estimate only</Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  Try adding future lates, absences, extra duty, or make-up hours to see how your
                  total changes.
                </p>
              </div>

              {hasActiveScenario ? (
                <Button type="button" variant="outline" size="sm" onClick={resetScenario}>
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Reset</span>
                </Button>
              ) : null}
            </div>

            {scenario.unconfirmedLateMultiplier || scenario.unconfirmedAbsenceMultiplier ? (
              <Alert variant="warning">
                Some hour rules (
                {[
                  scenario.unconfirmedLateMultiplier ? 'Late > 10m' : null,
                  scenario.unconfirmedAbsenceMultiplier ? 'Unexcused Absence' : null,
                ]
                  .filter(Boolean)
                  .join(', ')}
                ) aren&apos;t set yet.{' '}
                <Link to="/settings" className="font-medium underline underline-offset-4">
                  Set them in Settings
                </Link>{' '}
                to include them here.
              </Alert>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="sim-lates">
                  Additional lates (
                  {effectivePolicy.rules.LATE_10M.multiplierHours !== null
                    ? `${formatHours(effectivePolicy.rules.LATE_10M.multiplierHours)}h each`
                    : 'Not set'}
                  )
                </Label>
                <Input
                  id="sim-lates"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  disabled={scenario.unconfirmedLateMultiplier}
                  value={additionalLates}
                  onChange={(e) => setAdditionalLates(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sim-absences">
                  Additional absences (
                  {effectivePolicy.rules.UEA.multiplierHours !== null
                    ? `${formatHours(effectivePolicy.rules.UEA.multiplierHours)}h each`
                    : 'Not set'}
                  )
                </Label>
                <Input
                  id="sim-absences"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  disabled={scenario.unconfirmedAbsenceMultiplier}
                  value={additionalAbsences}
                  onChange={(e) => setAdditionalAbsences(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sim-overtime">
                  Additional overtime hours ({formatHours(conversionRatio)}x credit)
                </Label>
                <Input
                  id="sim-overtime"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.5"
                  value={additionalOvertimeHours}
                  onChange={(e) => setAdditionalOvertimeHours(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sim-makeup">Additional completed make-up hours</Label>
                <Input
                  id="sim-makeup"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.5"
                  value={additionalMakeupHours}
                  onChange={(e) => setAdditionalMakeupHours(e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-4 rounded-lg border border-border bg-surface-subtle p-4 sm:grid-cols-2">
              <div className="space-y-0.5">
                <span className="block text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Actual Remaining
                </span>
                <span className="text-xl font-semibold tabular-nums text-foreground">
                  {formatHours(balance.remainingMakeupHours)}h
                </span>
              </div>
              <div className="space-y-0.5">
                <span className="block text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Estimated After Plan
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    data-testid="simulated-remaining-hours"
                    className="text-xl font-semibold tabular-nums text-accent"
                  >
                    {formatHours(scenario.simulatedRemainingHours)}h
                  </span>
                  {hasActiveScenario && scenario.deltaNetHours !== 0 ? (
                    <Badge variant={scenario.deltaNetHours < 0 ? 'success' : 'warning'}>
                      {scenario.deltaNetHours > 0 ? '+' : ''}
                      {formatHours(scenario.deltaNetHours)}h net
                    </Badge>
                  ) : null}
                  {scenario.simulatedSurplusCredits > 0 ? (
                    <Badge variant="success">
                      +{formatHours(scenario.simulatedSurplusCredits)}h extra
                    </Badge>
                  ) : null}
                </div>
              </div>
            </div>
          </Card>

          {/* Progressive Disclosure: Trajectory Chart & Historical Assumptions */}
          <Disclosure
            title="Show chart & calculation details"
            subtitle="See your projected balance graph and the weekly averages behind these estimates."
            contentClassName="space-y-4 bg-surface"
          >
            <div className="space-y-3 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-md bg-accent-soft text-accent">
                    <TrendingUp className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <h2
                    id="projection-chart-heading"
                    className="text-sm font-semibold tracking-tight text-foreground"
                  >
                    Balance over time
                  </h2>
                </div>
                <span className="text-xs text-muted-foreground">Hours still owed</span>
              </div>

              <div className="h-64 w-full min-w-0">
                <ResponsiveContainer
                  width="100%"
                  height="100%"
                  minWidth={0}
                  initialDimension={{ width: 480, height: 256 }}
                >
                  <LineChart data={chartSeries} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="label" tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }} />
                    <YAxis
                      tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }}
                      unit="h"
                      allowDecimals
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--surface)',
                        borderColor: 'var(--border)',
                        borderRadius: '0.625rem',
                        boxShadow: 'var(--shadow-sm)',
                        fontSize: '12px',
                      }}
                      formatter={(value) => [`${formatHours(Number(value ?? 0))}h`, undefined]}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Line
                      type="monotone"
                      dataKey="projectedRemaining"
                      name="At current pace"
                      stroke="var(--primary)"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      activeDot={{ r: 5 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="simulatedRemaining"
                      name="With What-If plan"
                      stroke="var(--accent)"
                      strokeWidth={2}
                      strokeDasharray="5 5"
                      dot={{ r: 3 }}
                      activeDot={{ r: 5 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-surface-subtle p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3
                  id="forecast-assumptions-heading"
                  className="text-sm font-semibold text-foreground"
                >
                  How these estimates work
                </h3>
                <Badge variant="outline">
                  {rates.dataConfidence === 'none'
                    ? 'Not enough history yet'
                    : rates.dataConfidence === 'low'
                      ? 'Early estimate'
                      : rates.dataConfidence === 'moderate'
                        ? 'Moderate history'
                        : 'Strong history'}
                </Badge>
              </div>

              {rates.dataConfidence === 'none' ? (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  No entries logged yet. Estimates stay flat until you record lates, absences, extra
                  duty, or make-up sessions.
                </p>
              ) : (
                <ul className="space-y-1.5 text-xs leading-relaxed text-muted-foreground">
                  <li>
                    Based on <strong className="text-foreground">{rates.observedDays} day(s)</strong>{' '}
                    of history since{' '}
                    {rates.observationStartIso ? formatDisplayDate(rates.observationStartIso) : '—'}.
                  </li>
                  <li>
                    Average new hours owed:{' '}
                    <strong className="text-foreground tabular-nums">
                      {formatHours(rates.weeklyPenaltyRate)}h / week
                    </strong>
                    .
                  </li>
                  <li>
                    Average hours cleared (extra duty + make-up):{' '}
                    <strong className="text-foreground tabular-nums">
                      {formatHours(rates.weeklyCreditRate)}h / week
                    </strong>
                    .
                  </li>
                </ul>
              )}
            </div>
          </Disclosure>
        </>
      )}
    </div>
  );
}
