// v2 shell: horizontal top-nav, 1200px content container, breadcrumb line,
// dark/light theme toggle in the header, profile menu for settings/logout.
// Nav items follow the mockup: Dashboard · Clients · Library. Settings and
// Sign out live in the profile dropdown.
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Book, LayoutDashboard, LogOut, Moon, Search, Settings, Sun, Users } from 'lucide-react';
import { useSession } from '../providers/session.provider';
import { useTheme } from '../providers/theme.provider';
import { cn } from '../lib/utils';

const nav = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/clients', label: 'Clients', icon: Users },
  { to: '/library', label: 'Library', icon: Book },
];

// Route → crumb text; falls back to the raw path if nothing matches so we
// never blank the breadcrumb line.
const BREADCRUMBS: Array<[RegExp, string | ((m: RegExpMatchArray) => string)]> = [
  [/^\/$/, 'Dashboard'],
  [/^\/clients$/, 'Clients'],
  [/^\/clients\/[^/]+$/, 'Client'],
  [/^\/engagements$/, 'Engagements'],
  [/^\/engagements\/new$/, 'New engagement'],
  [/^\/engagements\/[^/]+$/, 'Engagement'],
  [/^\/engagements\/[^/]+\/rounds\/[^/]+\/findings\/[^/]+$/, 'Finding'],
  [/^\/library$/, 'Library'],
  [/^\/settings$/, 'Settings'],
];

function crumb(pathname: string): string {
  for (const [re, label] of BREADCRUMBS) {
    const m = pathname.match(re);
    if (m) return typeof label === 'function' ? label(m) : label;
  }
  return pathname;
}

export function AppShell() {
  const location = useLocation();
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <TopNav />
      <div className="mx-auto w-full max-w-[1200px] px-8 pt-3.5 text-[13px] text-muted-foreground">
        <span>Home / {crumb(location.pathname)}</span>
      </div>
      <main className="mx-auto w-full max-w-[1200px] px-8 pb-10 pt-5 flex-1">
        <Outlet />
      </main>
    </div>
  );
}

function TopNav() {
  return (
    <header className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b bg-surface px-8 py-2.5">
      <div className="flex flex-1 min-w-max items-center">
        <Link to="/" aria-label="Security Report home" className="no-underline">
          <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap">
            Security <span className="text-primary">Report</span>
          </span>
        </Link>
      </div>

      <nav aria-label="Main" className="flex items-center justify-center gap-1">
        {nav.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn(
                'inline-flex h-9 items-center gap-2 rounded-md px-3 text-sm transition',
                isActive
                  ? 'bg-accent font-medium text-foreground'
                  : 'font-normal text-foreground/90 hover:bg-accent/60',
              )
            }
          >
            <Icon className="h-4 w-4" />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="flex flex-1 min-w-max items-center justify-end gap-2">
        <GlobalSearch />
        <ThemeToggle />
        <ProfileMenu />
      </div>
    </header>
  );
}

function GlobalSearch() {
  // Placeholder for the search frame in the mockup. Hooking it up to a real
  // cross-entity search is its own feature; for now the box is purely visual.
  return (
    <div className="relative hidden w-56 md:block">
      <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
      <input
        type="search"
        aria-label="Search"
        placeholder="Search"
        className="h-9 w-full rounded-md border border-border bg-background pl-8 pr-3 text-sm outline-none focus:ring-1 focus:ring-ring"
      />
    </div>
  );
}

function ThemeToggle() {
  const { theme, toggle } = useTheme();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      className="inline-flex h-9 w-9 items-center justify-center rounded-md text-foreground hover:bg-accent/60"
    >
      {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}

function ProfileMenu() {
  const { state, logout } = useSession();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const me = state.status === 'authed' ? state.me : null;
  const initials = (me?.fullName || me?.username || '?')
    .split(/\s+/)
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Open profile menu"
        className="h-9 w-9 rounded-full bg-muted text-xs font-semibold text-foreground"
      >
        {initials}
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-50 mt-2 w-56 overflow-hidden rounded-md border border-border bg-popover text-popover-foreground shadow-md"
        >
          <div className="border-b border-border px-3 py-2.5">
            <div className="truncate text-sm font-medium">{me?.fullName ?? me?.username}</div>
            {me?.email && <div className="truncate text-xs text-muted-foreground">{me.email}</div>}
          </div>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              navigate('/settings');
            }}
            className="flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-accent/60"
          >
            <Settings className="h-4 w-4" />
            Settings
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={async () => {
              setOpen(false);
              await logout();
              navigate('/login', { replace: true });
            }}
            className="flex w-full items-center gap-2 px-3 py-2 text-sm text-destructive hover:bg-destructive/10"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
