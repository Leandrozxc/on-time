import type { ReactNode } from 'react';
import { BrandMark } from '@/components/layout/BrandMark';
import { Card } from '@/components/ui/card';

export interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col justify-center px-4 py-8">
      <div className="mx-auto w-full max-w-sm space-y-6 animate-page-enter">
        <div className="flex flex-col items-center text-center space-y-3">
          <BrandMark variant="lockup" className="h-20 w-auto" />
          <div className="space-y-1">
            <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
            <p className="text-sm leading-relaxed text-muted-foreground">{subtitle}</p>
          </div>
        </div>

        <Card className="p-5 sm:p-6 space-y-5 shadow-[var(--shadow-sm)]">{children}</Card>

        {footer ? <div className="text-center text-sm text-muted-foreground">{footer}</div> : null}
      </div>
    </div>
  );
}
