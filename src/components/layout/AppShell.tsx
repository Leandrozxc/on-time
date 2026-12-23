import { LogOut, Settings } from 'lucide-react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { BrandMark } from '@/components/layout/BrandMark';
import {
  LOG_SUB_ITEMS,
  PRIMARY_NAV_ITEMS,
  SECONDARY_NAV_ITEMS,
  SETTINGS_NAV_ITEM,
  type NavItem,
} from '@/components/layout/nav-items';
import { useAuth } from '@/features/auth/AuthContext';
import { SyncStatusBanner } from '@/features/offline/SyncStatusBanner';
import { cn } from '@/lib/utils';

function getUserDisplay(fullName: unknown, email: string | null | undefined): {
  name: string;
  initials: string;
} {
  const cleanName = typeof fullName === 'string' ? fullName.trim() : '';
  const source = cleanName || email?.split('@')[0]?.replace(/[._-]+/g, ' ') || 'Student';
  const parts = source.trim().split(/\s+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
      : source.slice(0, 2).toUpperCase();

  return {
    name: cleanName || source,
    initials,
  };
}

function isNavItemActive(item: NavItem, pathname: string): boolean {
  if (item.matchPaths) {
    return item.matchPaths.some((path) => pathname === path || pathname.startsWith(`${path}/`));
  }
  if (item.to === '/') {
    return pathname === '/';
  }
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}

function SidebarNavLink({
  item,
  active,
  compact = false,
}: {
  item: NavItem;
  active: boolean;
  compact?: boolean;
}) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group relative flex items-center gap-3 rounded-lg px-3 transition-[background-color,color,box-shadow,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.99] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1',
        compact ? 'min-h-9 py-1.5 text-xs' : 'min-h-10 py-2 text-sm',
        active
          ? 'bg-muted/90 font-semibold text-foreground shadow-[inset_0_0_0_1px_var(--border)]'
          : 'font-medium text-muted-foreground hover:bg-muted/60 hover:text-foreground',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'absolute left-0 top-1/2 w-[3px] -translate-y-1/2 rounded-r-full bg-accent transition-opacity duration-150 ease-[var(--ease-out)]',
          compact ? 'h-4' : 'h-5',
          active ? 'opacity-100' : 'opacity-0',
        )}
      />
      <Icon
        className={cn(
          'shrink-0 transition-colors duration-150',
          compact ? 'h-3.5 w-3.5' : 'h-4 w-4',
          active ? 'text-accent' : 'text-muted-foreground group-hover:text-foreground',
        )}
        aria-hidden="true"
      />
      <span className="truncate">{item.label}</span>
    </NavLink>
  );
}

export function AppShell() {
  const { user, signOut } = useAuth();
  const location = useLocation();
  const userDisplay = getUserDisplay(user?.user_metadata?.full_name, user?.email);

  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside
        aria-label="Desktop navigation"
        className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 md:border-r md:border-border md:bg-surface"
      >
        <div className="flex h-16 items-center border-b border-border px-4">
          <NavLink
            to="/"
            className="flex items-center gap-2.5 rounded-lg px-1.5 py-1 transition-opacity duration-150 hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <BrandMark variant="mark" className="h-8 w-8 shrink-0" />
            <div className="leading-tight">
              <span className="block text-sm font-semibold tracking-tight text-foreground">
                On-Time
              </span>
              <span className="block text-[11px] text-muted-foreground">For all time.</span>
            </div>
          </NavLink>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Main navigation">
          <div className="space-y-1">
            <p className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground/80">
              Menu
            </p>
            {PRIMARY_NAV_ITEMS.map((item) => {
              const active = isNavItemActive(item, location.pathname);
              return (
                <div key={item.to} className="space-y-0.5">
                  <SidebarNavLink item={item} active={active} />
                  {item.matchPaths ? (
                    <div className="ml-4 space-y-0.5 border-l border-border pl-2 pt-0.5">
                      {LOG_SUB_ITEMS.map((sub) => (
                        <SidebarNavLink
                          key={sub.to}
                          item={sub}
                          active={location.pathname === sub.to}
                          compact
                        />
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          <div className="space-y-1 border-t border-border pt-4">
            <p className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground/80">
              Account
            </p>
            {SECONDARY_NAV_ITEMS.map((item) => (
              <SidebarNavLink
                key={item.to}
                item={item}
                active={isNavItemActive(item, location.pathname)}
              />
            ))}
          </div>
        </nav>

        {user ? (
          <div className="border-t border-border p-3 space-y-2">
            <div className="flex items-center gap-2.5 rounded-lg px-2 py-1.5">
              <div
                aria-hidden="true"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent"
              >
                {userDisplay.initials}
              </div>
              <div className="min-w-0 leading-tight">
                <p className="truncate text-xs font-medium text-foreground">{userDisplay.name}</p>
                <p className="truncate text-[11px] text-muted-foreground" title={user.email ?? ''}>
                  {user.email}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void signOut()}
              className="flex min-h-10 w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-[background-color,color,transform] duration-150 ease-[var(--ease-out)] hover:bg-muted/70 hover:text-foreground active:scale-[0.99] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent cursor-pointer"
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        ) : null}
      </aside>

      {/* Mobile Top Header */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-surface/95 px-4 backdrop-blur md:hidden">
        <NavLink
          to="/"
          className="flex items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <BrandMark variant="mark" className="h-7 w-7 shrink-0" />
          <div className="leading-none">
            <span className="block text-sm font-semibold tracking-tight text-foreground">
              On-Time
            </span>
            <span className="block text-[10px] text-muted-foreground mt-0.5">For all time.</span>
          </div>
        </NavLink>

        <NavLink
          to={SETTINGS_NAV_ITEM.to}
          aria-label="Settings"
          className={({ isActive }) =>
            cn(
              'inline-flex h-10 w-10 items-center justify-center rounded-lg transition-[background-color,color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.96] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
              isActive
                ? 'bg-accent-soft text-accent'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )
          }
        >
          <Settings className="h-5 w-5" aria-hidden="true" />
        </NavLink>
      </header>

      {/* Main Content */}
      <main className="flex-1 md:pl-64">
        <div className="mx-auto w-full max-w-5xl px-4 py-6 pb-24 md:px-8 md:py-8 md:pb-10">
          <SyncStatusBanner />
          <div key={location.pathname} className="animate-page-enter">
            <Outlet />
          </div>
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 backdrop-blur pb-safe md:hidden"
      >
        <div className="grid grid-cols-4">
          {PRIMARY_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isNavItemActive(item, location.pathname);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] transition-colors duration-150 ease-[var(--ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent',
                  active
                    ? 'font-semibold text-foreground'
                    : 'font-medium text-muted-foreground hover:text-foreground',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute inset-x-4 top-0 h-[2px] rounded-b-full bg-accent transition-opacity duration-150 ease-[var(--ease-out)]',
                    active ? 'opacity-100' : 'opacity-0',
                  )}
                />
                <span
                  className={cn(
                    'flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-150 ease-[var(--ease-out)]',
                    active ? 'bg-accent-soft text-accent' : 'bg-transparent',
                  )}
                >
                  <Icon
                    className={cn('h-[18px] w-[18px]', active ? 'stroke-[2.2]' : 'stroke-[1.75]')}
                    aria-hidden="true"
                  />
                </span>
                <span className="max-w-full truncate">{item.shortLabel}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
