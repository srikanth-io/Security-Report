// Command center state and the global keyboard shortcuts.
//   Ctrl K / ⌘ K   open or close the command center (works even while typing)
//   /              open it (not while typing)
//   G then D|C|L|S|A, N then E|C|T   the chords listed in commands.ts
import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { useSession } from '../../providers/session.provider';
import { useTheme } from '../../providers/theme.provider';
import { COMMANDS, type Command, type CommandContext } from './commands';

type CommandCenterState = {
  open: boolean;
  setOpen: (open: boolean) => void;
  /** Runs a command with the app context (navigate, theme, sign out). */
  run: (command: Command) => void;
  ctx: CommandContext;
};

const Ctx = React.createContext<CommandCenterState | null>(null);

const CHORD_MS = 1200;

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

export function CommandProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  const navigate = useNavigate();
  const { toggle } = useTheme();
  const { logout } = useSession();

  const ctx = React.useMemo<CommandContext>(
    () => ({
      navigate: (to) => navigate(to),
      toggleTheme: toggle,
      signOut: () => {
        void logout().then(() => navigate('/login', { replace: true }));
      },
    }),
    [navigate, toggle, logout],
  );

  const run = React.useCallback(
    (command: Command) => {
      setOpen(false);
      command.run(ctx);
    },
    [ctx],
  );

  React.useEffect(() => {
    let pending: string | null = null;
    let timer = 0;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      // Leave keys alone while any dialog or menu is open.
      if (document.querySelector('[role="dialog"][data-state="open"], [role="menu"]')) return;
      const key = e.key.toUpperCase();
      if (e.key === '/') {
        e.preventDefault();
        setOpen(true);
        return;
      }
      if (pending) {
        const hit = COMMANDS.find((c) => c.keys && c.keys[0] === pending && c.keys[1] === key);
        pending = null;
        window.clearTimeout(timer);
        if (hit) {
          e.preventDefault();
          run(hit);
        }
        return;
      }
      if (COMMANDS.some((c) => c.keys?.[0] === key)) {
        pending = key;
        timer = window.setTimeout(() => (pending = null), CHORD_MS);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(timer);
    };
  }, [run]);

  const value = React.useMemo(() => ({ open, setOpen, run, ctx }), [open, run, ctx]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCommandCenter() {
  const v = React.useContext(Ctx);
  if (!v) throw new Error('useCommandCenter must be used within CommandProvider');
  return v;
}
