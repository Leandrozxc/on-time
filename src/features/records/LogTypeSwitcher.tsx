import { AlertCircle, CheckCircle2, Clock } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { cn } from '@/lib/utils';

export type LogEntryKind = 'makeup' | 'overtime' | 'incident';

const LOG_TABS = [
  {
    kind: 'makeup' as const,
    to: '/makeup',
    label: 'Make-Up Duty',
    shortLabel: 'Make-Up',
    icon: CheckCircle2,
    hint: 'Completed a separate make-up session? Log it here to lower the hours you still owe.',
  },
  {
    kind: 'overtime' as const,
    to: '/overtime',
    label: 'Extra Duty',
    shortLabel: 'Extra Duty',
    icon: Clock,
    hint: 'Stayed extra hours after a shift (overtime)? Credits apply automatically — don\u2019t log it twice under Make-Up.',
  },
  {
    kind: 'incident' as const,
    to: '/incidents',
    label: 'Lates & Absences',
    shortLabel: 'Lates',
    icon: AlertCircle,
    hint: 'Arrived late or missed a shift? Record it here to see how many hours it adds.',
  },
] as const;

export interface LogTypeSwitcherProps {
  active: LogEntryKind;
}

export function LogTypeSwitcher({ active }: LogTypeSwitcherProps) {
  const activeTab = LOG_TABS.find((tab) => tab.kind === active) ?? LOG_TABS[0];

  return (
    <div className="space-y-2.5">
      <nav
        aria-label="Log entry type"
        className="grid grid-cols-3 gap-1 rounded-xl border border-border bg-muted/70 p-1"
      >
        {LOG_TABS.map((tab) => {
          const Icon = tab.icon;
          const isCurrent = tab.kind === active;
          return (
            <NavLink
              key={tab.kind}
              to={tab.to}
              aria-current={isCurrent ? 'page' : undefined}
              className={cn(
                'flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs sm:text-sm font-medium transition-[background-color,color,box-shadow] duration-150 ease-[var(--ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                isCurrent
                  ? 'bg-surface text-foreground shadow-[var(--shadow-xs)]'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Icon
                className={cn(
                  'h-4 w-4 shrink-0',
                  isCurrent ? 'text-accent' : 'text-muted-foreground',
                )}
                aria-hidden="true"
              />
              <span className="sm:hidden truncate">{tab.shortLabel}</span>
              <span className="hidden sm:inline truncate">{tab.label}</span>
            </NavLink>
          );
        })}
      </nav>
      <p className="px-1 text-xs leading-relaxed text-muted-foreground">{activeTab.hint}</p>
    </div>
  );
}
