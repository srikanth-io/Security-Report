// App shell (section 4 of the UI brief): no sidebar. A floating navbar sits
// inside the 1200px container — wordmark left, Dashboard · Clients · Library
// grouped in the centre, search + theme toggle + avatar on the right.
// Settings and Sign out live only in the profile menu. Each page renders its
// own back button and breadcrumb through <Page>.
import { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { BookOpen, Home, LogOut, Moon, Search, Settings, Sun, Users } from 'lucide-react';
import { ui } from '@vapt/content';
import { useSession } from '../providers/session.provider';
import { useTheme } from '../providers/theme.provider';
import { cn } from '../lib/utils';
import { Button } from './ui/button';
import { Tooltip } from './ui/tooltip';
import { Input } from './ui/input';
import { Wordmark } from './page';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from './ui/dropdown-menu';
import { Avatar, AvatarFallback } from './ui/avatar';
import { Kbd } from './ui/kbd';

const t = ui.common;

const nav = [
  { to: '/', label: t.nav.dashboard, icon: Home, match: /^\/($|engagements)/ },
  { to: '/clients', label: t.nav.clients, icon: Users, match: /^\/clients/ },
  { to: '/library', label: t.nav.library, icon: BookOpen, match: /^\/library/ },
];

export function AppShell() {
  const location = useLocation();
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <div className="sticky top-0 z-40">
        <TopNav />
      </div>
      <main className="mx-auto w-full max-w-page flex-1 px-8">
        {/* Keyed by path so every route change plays the entry animation. */}
        <div key={location.pathname} className="page-enter">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

function TopNav() {
  const { pathname } = useLocation();
  return (
    <header className="surface flex w-full items-center gap-4 rounded-none border-x-0 border-t-0 py-2.5 pl-8 pr-6 shadow-sm">
      <div className="flex min-w-max flex-none items-center">
        <Link to="/" aria-label={t.brand.home} className="no-underline">
          <Wordmark />
        </Link>
      </div>

      <nav aria-label={t.nav.main} className="ml-6 flex flex-none items-stretch gap-1 self-stretch">
        {nav.map(({ to, label, icon: Icon, match }) => (
          <Link
            key={to}
            to={to}
            aria-current={match.test(pathname) ? 'page' : undefined}
            className={cn(
                'relative flex h-full flex-none items-center gap-2 whitespace-nowrap px-3.5 text-sm no-underline transition-colors',
                match.test(pathname)
                  ? 'font-semibold text-foreground after:absolute after:inset-x-3 after:bottom-0 after:h-[2px] after:rounded-full after:bg-foreground'
                  : 'font-medium text-muted-foreground hover:text-foreground',
              )}
          >
            <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
            {label}
          </Link>
        ))}
      </nav>

      <div aria-hidden="true" className="flex-1" />

      <div className="flex min-w-max flex-none items-center justify-end gap-2">
        <GlobalSearch />
        <ThemeToggle />
        <ProfileMenu />
      </div>
    </header>
  );
}

// Submits to /search?q=…; Ctrl K (or ⌘K) focuses the field.
function GlobalSearch() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        ref.current?.focus();
        ref.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <form
      role="search"
      className="relative min-w-[180px] w-[320px] max-w-full"
      onSubmit={(e) => {
        e.preventDefault();
        const term = q.trim();
        if (term) navigate(`/search?q=${encodeURIComponent(term)}`);
      }}
    >
      <Search aria-hidden="true" className="pointer-events-none absolute left-[13px] top-3 h-4 w-4 text-muted-foreground" />
      <Input
        ref={ref}
        type="search"
        aria-label={t.nav.search}
        placeholder={t.nav.search}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        className="pl-9 pr-16"
      />
      <span className="pointer-events-none absolute right-2.5 top-2.5 hidden items-center gap-1 sm:flex" aria-hidden="true">
        <Kbd>{/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'}</Kbd>
        <Kbd>K</Kbd>
      </span>
    </form>
  );
}

function ThemeToggle() {
  const { theme, toggle } = useTheme();
  return (
    <Button variant="ghost" size="icon" onClick={toggle} aria-label={t.nav.switchTheme}>
      {theme === 'dark' ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
    </Button>
  );
}

export function initialsOf(name: string): string {
  return (
    name
      .split(/\s+/)
      .map((p) => p[0])
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase() || '?'
  );
}

// Profile menu (LC45): name and username, the bound address, Settings, Sign out.
function ProfileMenu() {
  const { state, logout } = useSession();
  const navigate = useNavigate();
  const me = state.status === 'authed' ? state.me : null;
  const name = me?.fullName || me?.username || '';
  const initials = initialsOf(name);
  const item =
    'flex h-10 cursor-pointer items-center gap-2.5 rounded-md px-3 text-sm font-medium text-foreground outline-none data-[highlighted]:bg-muted';

  return (
    <DropdownMenu>
      <Tooltip label={t.nav.openProfile}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={t.nav.openProfile}
          className="flex-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card data-[state=open]:shadow-[0_0_0_3px_rgb(var(--acc))]"
        >
          <Avatar className="size-[38px]">
            <AvatarFallback className="bg-primary text-xs font-bold text-primary-foreground">{initials}</AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenuTrigger>
      </Tooltip>
      <DropdownMenuContent align="end" sideOffset={12} aria-label={t.profile.menu} className="w-[290px] rounded-3xl p-2.5 shadow-menu">
        <div className="flex items-center gap-3 p-2.5">
          <Avatar className="size-[42px]">
            <AvatarFallback className="bg-primary text-sm font-bold text-primary-foreground">{initials}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">{name}</div>
            {me?.fullName && <div className="truncate text-xs text-muted-foreground">{me.username}</div>}
          </div>
        </div>
        <div className="my-1 flex flex-col gap-1.5 rounded-xl bg-muted p-3">
          <div className="text-xs font-semibold text-muted-foreground">{t.profile.device}</div>
          <div className="flex justify-between gap-3 text-[13px]">
            <span className="text-muted-foreground">{t.profile.address}</span>
            <span className="font-mono text-xs">{t.profile.addressValue}</span>
          </div>
        </div>
        <DropdownMenuItem className={item} onSelect={() => navigate('/settings')}>
          <Settings aria-hidden="true" className="h-4 w-4" />
          {t.profile.settings}
        </DropdownMenuItem>
        <DropdownMenuItem
          className={item}
          onSelect={async () => {
            await logout();
            navigate('/login', { replace: true });
          }}
        >
          <LogOut aria-hidden="true" className="h-4 w-4" />
          {t.profile.signOut}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
