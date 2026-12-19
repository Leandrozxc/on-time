import { cn } from '@/lib/utils';

export interface ProgressProps {
  value: number;
  label: string;
  barClassName?: string;
  className?: string;
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

export function Progress({ value, label, barClassName, className }: ProgressProps) {
  const percent = clampPercent(value);

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
      className={cn('h-2 w-full overflow-hidden rounded-full bg-muted', className)}
    >
      <div
        className={cn(
          'h-full rounded-full bg-success transition-[width] duration-500 ease-[var(--ease-out)] motion-reduce:transition-none',
          barClassName,
        )}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}

export interface ProgressSegment {
  id: string;
  value: number;
  className: string;
}

export interface SegmentedProgressProps {
  segments: ProgressSegment[];
  totalValue: number;
  label: string;
  className?: string;
}

export function SegmentedProgress({
  segments,
  totalValue,
  label,
  className,
}: SegmentedProgressProps) {
  const clampedTotal = clampPercent(totalValue);

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clampedTotal)}
      className={cn('flex h-2.5 w-full overflow-hidden rounded-full bg-muted', className)}
    >
      {segments.map((segment) => {
        const width = clampPercent(segment.value);
        if (width <= 0) return null;
        return (
          <div
            key={segment.id}
            className={cn(
              'h-full transition-[width] duration-500 ease-[var(--ease-out)] motion-reduce:transition-none',
              segment.className,
            )}
            style={{ width: `${width}%` }}
          />
        );
      })}
    </div>
  );
}
