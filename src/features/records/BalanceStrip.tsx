import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { SegmentedProgress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import type { BalanceBreakdown } from '@/domain/calculator';
import { formatHours } from '@/domain/hours';
import { cn } from '@/lib/utils';

export interface BalanceStripProps {
  balance: BalanceBreakdown;
  isLoading?: boolean;
}

export function BalanceStrip({ balance, isLoading = false }: BalanceStripProps) {
  if (isLoading) {
    return (
      <Card
        role="region"
        aria-label="Current duty balance"
        className="p-4 sm:p-5 space-y-3"
      >
        <span className="sr-only">Calculating current duty balance...</span>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="space-y-1.5">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-6 w-14" />
            </div>
          ))}
        </div>
        <Skeleton className="h-1.5 w-full rounded-full" />
        <Skeleton className="h-3 w-2/3" />
      </Card>
    );
  }

  const hasObligations = balance.accumulatedPenalties > 0;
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

  return (
    <Card
      role="region"
      aria-label="Current duty balance"
      className="p-4 sm:p-5 space-y-3"
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="space-y-0.5">
          <span className="block text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Still owed
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-lg font-semibold tabular-nums text-foreground">
              {formatHours(balance.remainingMakeupHours)}h
            </span>
            {balance.surplusCredits > 0 ? (
              <Badge variant="success">+{formatHours(balance.surplusCredits)}h extra</Badge>
            ) : null}
          </div>
        </div>

        <div className="space-y-0.5">
          <span className="block text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Lates &amp; absences
          </span>
          <span
            className={cn(
              'block text-lg font-semibold tabular-nums',
              balance.accumulatedPenalties > 0 ? 'text-warning' : 'text-foreground',
            )}
          >
            {formatHours(balance.accumulatedPenalties)}h
          </span>
        </div>

        <div className="space-y-0.5">
          <span className="block text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Extra duty
          </span>
          <span
            className={cn(
              'block text-lg font-semibold tabular-nums',
              balance.overtimeCredits > 0 ? 'text-accent' : 'text-foreground',
            )}
          >
            {formatHours(balance.overtimeCredits)}h
          </span>
        </div>

        <div className="space-y-0.5">
          <span className="block text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Make-up
          </span>
          <span
            className={cn(
              'block text-lg font-semibold tabular-nums',
              balance.completedMakeupHours > 0 ? 'text-success' : 'text-foreground',
            )}
          >
            {formatHours(balance.completedMakeupHours)}h
          </span>
        </div>
      </div>

      {hasObligations ? (
        <SegmentedProgress
          label="Duty clearance progress"
          className="h-1.5"
          totalValue={progressPercent}
          segments={[
            { id: 'overtime', value: overtimeSegmentPercent, className: 'bg-accent' },
            { id: 'makeup', value: makeupSegmentPercent, className: 'bg-success' },
          ]}
        />
      ) : null}

      <p className="border-t border-border pt-2.5 text-xs text-muted-foreground tabular-nums">
        {balance.formulaSummary}
      </p>
    </Card>
  );
}
