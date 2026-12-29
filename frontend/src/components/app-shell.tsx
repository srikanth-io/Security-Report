// App shell (section 4 of the UI brief): no sidebar. A floating navbar sits
// inside the 1200px container — wordmark left, Dashboard · Clients · Library
// grouped in the centre, search + theme toggle + avatar on the right.
// Settings and Sign out live only in the profile menu. Each page renders its
// own back button and breadcrumb through <Page>.
import * as React from 'react';
import { Suspense, type MouseEvent } from 'react';
import { PageLoader } from './math-loader';
import { flushSync } from 'react-dom';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BookOpen, ListChecks, Home, LogOut, Moon, Search, Settings, Sun, Users } from './icons';
import { ui } from '@vapt/content';
import { useSession } from '../providers/session.provider';
import { useTheme } from '../providers/theme.provider';
import { cn } from '../lib/utils';
import { useSlidingIndicator } from '../lib/use-sliding-indicator';
import { Button } from './ui/button';
import { REVEAL_GROUP, RevealText } from './ui/reveal-text';
import { Wordmark } from './page';
import { ErrorBoundary } from './error-boundary';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from './ui/dropdown-menu';
import { Avatar, AvatarFallback, AvatarImage } from './ui/avatar';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { CommandProvider } from './command/command-provider';
import { useCommandCenter } from './command/command-context';
import { CommandCenter } from './command/command-center';
import { formatWhen, parseAgent, readDevice } from '../lib/device-info';

type SignInInfo = {
  session: { createdAt: string; lastSeenAt: string; expiresAt: string; ipAddress: string | null } | null;
  activeSessions: number;
  previousLoginAt: string | null;
  previousLoginIp: string | null;
  previousLoginAgent: string | null;
  lanAddresses?: string[];
};

/** One label / value line in a profile-menu panel; left out when the value is empty. */
function InfoRow({ label, value, mono }: { label: string; value: string | number | null | undefined; mono?: boolean }) {
  if (value === null || value === undefined || value === '') return null;
  return (
    <div className="flex items-baseline justify-between gap-3 text-[13px]">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className={cn('min-w-0 truncate text-right', mono && 'font-mono text-xs')}>{value}</span>
    </div>
  );
}

const t = ui.common;

const nav = [
  { to: '/', label: t.nav.dashboard, icon: Home, match: /^\/($|engagements)/ },
  { to: '/clients', label: t.nav.clients, icon: Users, match: /^\/clients/ },
  { to: '/library', label: t.nav.library, icon: BookOpen, match: /^\/library/ },
  { to: '/checklists', label: t.nav.checklists, icon: ListChecks, match: /^\/checklists/ },
];

export function AppShell() {
  const location = useLocation();
  return (
    <CommandProvider>
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <div data-page-top className="sticky top-0 z-40">
          <TopNav />
        </div>
        <main data-page={location.pathname} className="mx-auto w-full max-w-page flex-1 px-[var(--page-gutter)] pb-[clamp(24px,4vw,48px)]">
          {/* Keyed by path: every page starts fresh. Its transition is lib/page-transition.tsx;
              `page-enter` is the entry for browsers without view transitions. */}
          <div key={location.pathname} className="page-enter">
            <ErrorBoundary>
              <Suspense fallback={<PageLoader />}>
                <Outlet />
              </Suspense>
            </ErrorBoundary>
          </div>
        </main>
      </div>
      <CommandCenter />
    </CommandProvider>
  );
}

function TopNav() {
  const { pathname } = useLocation();
  const slide = useSlidingIndicator<HTMLElement>(':scope > a[aria-current="page"]');
  return (
    <header className="surface flex w-full flex-wrap items-center gap-2 rounded-none border-x-0 border-t-0 px-[var(--page-gutter)] py-2.5 shadow-sm max-sm:justify-between max-sm:pb-0 sm:flex-nowrap sm:gap-4">
      <div className="flex min-w-max flex-none items-center">
        <Link to="/" aria-label={t.brand.home} className="no-underline">
          <Wordmark />
        </Link>
      </div>

      <nav
        ref={slide}
        aria-label={t.nav.main}
        data-rv-bounds=""
        className="scrollbar-hide relative order-last flex w-full min-w-0 items-stretch self-stretch max-sm:overflow-x-auto sm:order-none sm:ml-6 sm:w-auto sm:flex-none sm:gap-1"
      >
        <span data-slide="line" aria-hidden="true" />
        {nav.map(({ to, label, icon: Icon, match }) => (
          <Link
            key={to}
            to={to}
            aria-current={match.test(pathname) ? 'page' : undefined}
            data-motion="navlink"
            data-reveal=""
            className={cn(
                REVEAL_GROUP,
                'relative flex h-full flex-none items-center gap-2 whitespace-nowrap px-1 sm:max-lg:gap-0 text-sm no-underline transition-colors max-sm:h-11 max-sm:flex-1 max-sm:justify-center max-sm:text-[13px] sm:px-3.5',
                match.test(pathname)
                  ? 'font-semibold text-foreground'
                  : 'font-medium text-muted-foreground hover:text-foreground',
              )}
          >
            {/* Phones: a row of labels under the logo. Tablets: icons only, the label stays for screen readers. */}
            <Icon aria-hidden="true" className="h-4 w-4 shrink-0 max-sm:hidden" />
            <span className="sm:max-lg:sr-only">{label}</span>
            <RevealText className="hidden sm:max-lg:flex">{label}</RevealText>
          </Link>
        ))}
      </nav>

      <div aria-hidden="true" className="hidden flex-1 sm:block" />

      <div className="flex min-w-max flex-none items-center justify-end gap-1 sm:gap-2">
        <GlobalSearch />
        <ThemeToggle />
        <ProfileMenu />
      </div>
    </header>
  );
}

// Search icon: opens the command center (also Ctrl K / ⌘K or /).
function GlobalSearch() {
  const { setOpen } = useCommandCenter();
  return (
    <Button
        variant="ghost"
        size="icon"
        onClick={() => setOpen(true)}
        aria-label={t.command.open}
        aria-keyshortcuts="Control+K Meta+K"
      >
        <Search aria-hidden="true" />
      </Button>
  );
}

function ThemeToggle() {
  const { theme, toggle } = useTheme();
  // The new theme is revealed as a circle growing out of the toggle
  // (View Transitions API; browsers without it just switch).
  const onClick = (e: MouseEvent<HTMLButtonElement>) => {
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!doc.startViewTransition || reduce) return toggle();
    const r = e.currentTarget.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const root = document.documentElement.style;
    root.setProperty('--m-vt-x', `${x}px`);
    root.setProperty('--m-vt-y', `${y}px`);
    root.setProperty('--m-vt-r', `${Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))}px`);
    // Colour transitions (buttons, links, rows) would still be easing from
    // the old theme when the new snapshot is taken, so parts of the page
    // showed the old colours and then snapped. Switch them off meanwhile.
    const html = document.documentElement;
    html.classList.add('m-theme-switching');
    const vt = doc.startViewTransition(() => {
      flushSync(toggle);
      // Apply the class now so the new snapshot already shows the new theme.
      html.classList.toggle('dark', theme !== 'dark');
    }) as { finished?: Promise<unknown> } | undefined;
    const done = () => html.classList.remove('m-theme-switching');
    if (vt?.finished) vt.finished.then(done, done);
    else done();
  };
  return (
    <Button variant="ghost" size="icon" onClick={onClick} aria-label={t.nav.switchTheme}>
      <span key={theme} className="m-theme-icon inline-flex">
        {theme === 'dark' ? <Sun aria-hidden="true" className="size-4" /> : <Moon aria-hidden="true" className="size-4" />}
      </span>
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

// Profile menu (LC45): name and username, this device (address, browser, system,
// screen, time zone, language), this sign-in (signed in, last active, session end,
// previous sign-in, active sessions), Settings, Sign out.
function ProfileMenu() {
  const { state, logout } = useSession();
  const navigate = useNavigate();
  const me = state.status === 'authed' ? state.me : null;
  const name = me?.fullName || me?.username || '';
  const initials = initialsOf(name);
  // Same ['profile'] query as Settings → Account, so an upload or removal there refreshes the navbar photo.
  const profileQ = useQuery({
    queryKey: ['profile'],
    queryFn: () => api.get<{ hasAvatar: boolean }>('/profile/getProfile'),
    enabled: !!me,
  });
  const [open, setOpen] = React.useState(false);
  // Fresh sign-in details each time the menu opens (last active moves on).
  const signInQ = useQuery({
    queryKey: ['auth', 'sign-in'],
    queryFn: () => api.get<SignInInfo>('/auth/getCurrentUser'),
    enabled: !!me && open,
    staleTime: 0,
  });
  const device = React.useMemo(readDevice, []);
  const s = signInQ.data;
  const prevAgent = s?.previousLoginAgent ? parseAgent(s.previousLoginAgent) : null;
  const avatarSrc = profileQ.data?.hasAvatar ? `/api/profile/getAvatar?v=${profileQ.dataUpdatedAt}` : null;
  const item =
    'flex h-10 cursor-pointer items-center gap-2.5 rounded-md px-3 text-sm font-medium text-foreground outline-none data-[highlighted]:bg-muted';

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={t.nav.openProfile}
          data-reveal=""
          className="group/rv flex flex-none items-center rounded-full text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:bg-muted outline-none data-[state=open]:shadow-[0_0_0_3px_rgb(var(--acc))]"
        >
          <Avatar className="size-[38px]">
            {avatarSrc && <AvatarImage src={avatarSrc} alt="" className="object-cover" />}
            <AvatarFallback className="bg-primary/[0.1] text-xs font-bold text-foreground">{initials}</AvatarFallback>
          </Avatar>
          <RevealText><span className="pl-2.5">{t.nav.openProfile}</span></RevealText>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={12} aria-label={t.profile.menu} className="w-[min(320px,calc(100vw-24px))] rounded-3xl p-2.5 shadow-menu">
        <div className="flex items-center gap-3 p-2.5">
          <Avatar className="size-[42px]">
            {avatarSrc && <AvatarImage src={avatarSrc} alt="" className="object-cover" />}
            <AvatarFallback className="bg-primary/[0.1] text-sm font-bold text-foreground">{initials}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">{name}</div>
            {me?.fullName && <div className="truncate text-xs text-muted-foreground">{me.username}</div>}
          </div>
        </div>
        <div className="my-1 flex flex-col gap-1.5 rounded-xl bg-muted p-3">
          <div className="text-xs font-semibold text-muted-foreground">{t.profile.device}</div>
          <InfoRow label={t.profile.address} value={s?.lanAddresses?.join(', ')} mono />
          <InfoRow label={t.profile.appAddress} value={s?.session?.ipAddress?.replace(/^::ffff:/, '') || t.profile.addressValue} mono />
          <InfoRow label={t.profile.browser} value={device.browser} />
          <InfoRow label={t.profile.os} value={device.os} />
          <InfoRow label={t.profile.screen} value={device.screen} />
          <InfoRow label={t.profile.timeZone} value={device.timeZone} />
          <InfoRow label={t.profile.language} value={device.language} />
        </div>
        {s?.session && (
          <div className="m-fade-in my-1 flex flex-col gap-1.5 rounded-xl bg-muted p-3">
            <div className="text-xs font-semibold text-muted-foreground">{t.profile.sessionTitle}</div>
            <InfoRow label={t.profile.signedIn} value={formatWhen(s.session.createdAt)} />
            <InfoRow label={t.profile.lastActive} value={formatWhen(s.session.lastSeenAt)} />
            <InfoRow label={t.profile.expires} value={formatWhen(s.session.expiresAt)} />
            {s.previousLoginAt ? (
              <>
                <InfoRow label={t.profile.previousLogin} value={formatWhen(s.previousLoginAt)} />
                <InfoRow
                  label={t.profile.previousFrom}
                  value={[prevAgent?.browser, prevAgent?.os, s.previousLoginIp?.replace(/^::ffff:/, '')].filter(Boolean).join(' · ')}
                />
              </>
            ) : (
              <InfoRow label={t.profile.previousLogin} value={t.profile.firstLogin} />
            )}
            <InfoRow label={t.profile.activeSessions} value={s.activeSessions} />
          </div>
        )}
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
