import { Clock3, LogOut, Settings } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { ALL_NAV_ITEMS, PRIMARY_NAV_ITEMS, SETTINGS_NAV_ITEM } from '@/components/layout/nav-items';
import { useAuth } from '@/features/auth/AuthContext';
import { SyncStatusBanner } from '@/features/offline/SyncStatusBanner';
import { cn } from '@/lib/utils';

export function AppShell() {
  const { user, signOut } = useAuth();
  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside
        aria-label="Desktop navigation"
        className="hidden md:flex md:w-60 md:flex-col md:fixed md:inset-y-0 md:border-r md:border-border md:bg-surface"
      >
        <div className="flex h-16 items-center gap-2.5 px-5 border-b border-border">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Clock3 className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 leading-tight">
            <span className="block text-sm font-semibold tracking-tight">on time</span>
            <span
              className="block truncate text-[11px] text-muted-foreground"
              title="OT OT, there's never much love when we go OT..."
            >
              OT OT, there&apos;s never much love when we go OT...
            </span>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Main navigation">
          {ALL_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors min-h-11',
                    isActive
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {user ? (
          <div className="border-t border-border p-3 space-y-2">
            <p className="truncate px-3 text-xs text-muted-foreground" title={user.email ?? ''}>
              {user.email}
            </p>
            <button
              type="button"
              onClick={() => void signOut()}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground min-h-11 cursor-pointer"
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        ) : null}
      </aside>

      {/* Mobile Top Header */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-surface/95 px-4 backdrop-blur md:hidden">
        <NavLink to="/" className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Clock3 className="h-4 w-4" aria-hidden="true" />
          </div>
          <span className="text-base font-semibold tracking-tight">on time</span>
        </NavLink>

        <NavLink
          to={SETTINGS_NAV_ITEM.to}
          aria-label="Settings"
          className={({ isActive }) =>
            cn(
              'inline-flex h-11 w-11 items-center justify-center rounded-lg transition-colors',
              isActive
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )
          }
        >
          <Settings className="h-5 w-5" aria-hidden="true" />
        </NavLink>
      </header>

      {/* Main Content */}
      <main className="flex-1 md:pl-60">
        <div className="mx-auto w-full max-w-5xl px-4 py-6 pb-24 md:px-8 md:py-8 md:pb-10">
          <SyncStatusBanner />
          <Outlet />
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 backdrop-blur pb-safe md:hidden"
      >
        <div className="grid grid-cols-5">
          {PRIMARY_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-14 flex-col items-center justify-center gap-1 px-1 py-1.5 text-[11px] font-medium transition-colors',
                    isActive ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={cn('h-5 w-5', isActive ? 'stroke-[2.25]' : 'stroke-[1.75]')}
                      aria-hidden="true"
                    />
                    <span className="truncate max-w-full">{item.shortLabel}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
