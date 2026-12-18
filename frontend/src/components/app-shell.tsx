import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useSession } from '../providers/session.provider';
import { Button } from './ui/button';
import {
  LayoutDashboard,
  Users,
  Briefcase,
  Library,
  Settings,
  LogOut,
} from 'lucide-react';
import { cn } from '../lib/utils';

/**
 * Global shell: left sidebar nav + main pane. CLAUDE.md §10 left-rail items:
 * Dashboard, Clients, New engagement (via +), Library, Settings. An engagement
 * row opens its own sub-pane (handled inside engagement routes).
 */
const nav = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/clients', label: 'Clients', icon: Users },
  { to: '/engagements', label: 'Engagements', icon: Briefcase },
  { to: '/library', label: 'Library', icon: Library },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function AppShell() {
  const { state, logout } = useSession();
  const nav2 = useNavigate();

  const me = state.status === 'authed' ? state.me : null;

  async function onLogout() {
    await logout();
    nav2('/login', { replace: true });
  }

  return (
    <div className="flex min-h-screen">
      <aside className="w-60 shrink-0 border-r bg-muted/10 flex flex-col">
        <div className="p-4 border-b">
          <div className="font-display text-lg font-semibold">VAPT Manager</div>
          <div className="text-xs text-muted-foreground mt-0.5">Local · 127.0.0.1</div>
        </div>
        <nav className="flex-1 p-2 space-y-0.5">
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition',
                  isActive ? 'bg-primary/10 text-primary' : 'text-foreground hover:bg-muted',
                )
              }
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t p-3 text-sm">
          <div className="font-medium truncate">{me?.fullName ?? me?.username}</div>
          <div className="text-xs text-muted-foreground truncate">{me?.email ?? '—'}</div>
          <Button variant="ghost" size="sm" onClick={onLogout} className="mt-2 w-full justify-start gap-2">
            <LogOut className="h-4 w-4" />
            Sign out
          </Button>
        </div>
      </aside>
      <main className="flex-1 overflow-x-auto">
        <Outlet />
      </main>
    </div>
  );
}
