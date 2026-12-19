import type { HTMLAttributes } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const alertVariants = cva(
  'relative w-full rounded-lg border px-4 py-3 text-sm leading-relaxed animate-fade-in',
  {
    variants: {
      variant: {
        default: 'border-border bg-muted/70 text-foreground',
        info: 'border-info-border bg-info-surface text-info',
        warning: 'border-warning-border bg-warning-surface text-warning',
        destructive: 'border-destructive-border bg-destructive-surface text-destructive',
        success: 'border-success-border bg-success-surface text-success',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface AlertProps
  extends HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof alertVariants> {}

export function Alert({ className, variant, role = 'status', ...props }: AlertProps) {
  return (
    <div
      role={variant === 'destructive' ? 'alert' : role}
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  );
}
