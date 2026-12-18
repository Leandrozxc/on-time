import { cn } from '@/lib/utils';

export interface BrandMarkProps {
  variant?: 'mark' | 'lockup';
  className?: string;
}

export function BrandMark({ variant = 'mark', className }: BrandMarkProps) {
  const baseUrl = import.meta.env.BASE_URL || '/';

  if (variant === 'lockup') {
    return (
      <img
        src={`${baseUrl}brand/on-time-logo.png`}
        alt="On-Time — For all time."
        className={cn('h-20 w-auto object-contain select-none', className)}
      />
    );
  }

  return (
    <img
      src={`${baseUrl}brand/on-time-mark.png`}
      alt=""
      aria-hidden="true"
      className={cn('h-8 w-8 object-contain select-none', className)}
    />
  );
}
