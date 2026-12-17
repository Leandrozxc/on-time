import { Badge } from '@/components/ui/badge';
import type { BalanceBreakdown } from '@/domain/calculator';
import { formatHours } from '@/domain/hours';

export interface BalanceStripProps {
  balance: BalanceBreakdown;
  isLoading?: boolean;
}

export function BalanceStrip({ balance, isLoading = false }: BalanceStripProps) {
  if (isLoading) {
    return (
      <section
        aria-label="Current duty balance"
        className="rounded-xl border border-border bg-surface p-4"
      >
        <p className="text-sm text-muted-foreground">Calculating current duty balance...</p>
      </section>
    );
  }

  return (
    <section
      aria-label="Current duty balance"
      className="rounded-xl border border-border bg-surface p-4 space-y-3"
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="space-y-0.5">
          <span className="block text-xs text-muted-foreground">Remaining</span>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-lg font-semibold tabular-nums text-foreground">
              {formatHours(balance.remainingMakeupHours)}h
            </span>
            {balance.surplusCredits > 0 ? (
              <Badge variant="success">+{formatHours(balance.surplusCredits)}h surplus</Badge>
            ) : null}
          </div>
        </div>

        <div className="space-y-0.5">
          <span className="block text-xs text-muted-foreground">Penalties</span>
          <span className="block text-lg font-semibold tabular-nums text-foreground">
            {formatHours(balance.accumulatedPenalties)}h
          </span>
        </div>

        <div className="space-y-0.5">
          <span className="block text-xs text-muted-foreground">OT Credits</span>
          <span className="block text-lg font-semibold tabular-nums text-foreground">
            {formatHours(balance.overtimeCredits)}h
          </span>
        </div>

        <div className="space-y-0.5">
          <span className="block text-xs text-muted-foreground">Make-Up</span>
          <span className="block text-lg font-semibold tabular-nums text-foreground">
            {formatHours(balance.completedMakeupHours)}h
          </span>
        </div>
      </div>

      <p className="border-t border-border pt-2.5 text-xs text-muted-foreground">
        {balance.formulaSummary}
      </p>
    </section>
  );
}
