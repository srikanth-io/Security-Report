// Command registry: every static action and destination the command center
// offers. The dashboard Shortcuts card and the global hotkeys read the same
// list, so a shortcut shown anywhere is the one that works everywhere.
import type { ComponentType } from 'react';
import {
  KeyRound,
  ShieldCheck,
  BookOpen,
  BookText,
  FilePlus2,
  FolderPlus,
  History,
  ListChecks,
  Home,
  Link2,
  LogOut,
  Moon,
  Search,
  Settings,
  UserPlus,
  UserRound,
  Users,
  DatabaseBackup,
} from '../icons';
import { ui } from '@security-report/content';

const c = ui.common.command;

export type CommandContext = {
  navigate: (to: string) => void;
  toggleTheme: () => void;
  signOut: () => void;
};

export type CommandGroup = 'actions' | 'navigate';

export type Command = {
  id: string;
  group: CommandGroup;
  label: string;
  icon: ComponentType<{ className?: string }>;
  /** Extra words that should find this command. */
  keywords?: string;
  /** Two-key chord, e.g. ['G', 'D'] = press G then D. */
  keys?: [string, string];
  run: (ctx: CommandContext) => void;
};

const go = (to: string) => (ctx: CommandContext) => ctx.navigate(to);

export const COMMANDS: Command[] = [
  { id: 'new-engagement', group: 'actions', label: c.actions.newEngagement, icon: FolderPlus, keys: ['N', 'E'], keywords: 'create add test', run: go('/engagements/new') },
  { id: 'new-client', group: 'actions', label: c.actions.newClient, icon: UserPlus, keys: ['N', 'C'], keywords: 'create add organisation customer', run: go('/clients?new=1') },
  { id: 'new-template', group: 'actions', label: c.actions.newTemplate, icon: FilePlus2, keys: ['N', 'T'], keywords: 'create add library finding', run: go('/library?template=new') },
  { id: 'toggle-theme', group: 'actions', label: c.actions.toggleTheme, icon: Moon, keywords: 'dark light mode appearance', run: (ctx) => ctx.toggleTheme() },
  { id: 'sign-out', group: 'actions', label: c.actions.signOut, icon: LogOut, keywords: 'logout log out exit', run: (ctx) => ctx.signOut() },

  { id: 'go-dashboard', group: 'navigate', label: c.pages.dashboard, icon: Home, keys: ['G', 'D'], keywords: 'home overview', run: go('/') },
  { id: 'go-clients', group: 'navigate', label: c.pages.clients, icon: Users, keys: ['G', 'C'], run: go('/clients') },
  { id: 'go-checklists', group: 'navigate', label: c.pages.checklists, icon: ListChecks, keys: ['G', 'K'], keywords: 'checklist test cases owasp ptes coverage builder', run: go('/checklists') },
  { id: 'go-library', group: 'navigate', label: c.pages.library, icon: BookOpen, keys: ['G', 'L'], keywords: 'templates', run: go('/library') },
  { id: 'go-search', group: 'navigate', label: c.pages.search, icon: Search, run: go('/search') },
  { id: 'go-settings', group: 'navigate', label: c.pages.settings, icon: Settings, keys: ['G', 'S'], keywords: 'preferences', run: go('/settings') },
  { id: 'go-glossary', group: 'navigate', label: c.pages.glossary, icon: BookText, keywords: 'terms', run: go('/settings/glossary') },
  { id: 'go-references', group: 'navigate', label: c.pages.references, icon: Link2, keywords: 'links', run: go('/settings/references') },
  { id: 'go-account', group: 'navigate', label: c.pages.account, icon: UserRound, keywords: 'profile photo name signature', run: go('/settings/account') },
  { id: 'go-security', group: 'navigate', label: c.pages.security, icon: ShieldCheck, keywords: 'password 2fa two-factor passkey totp recovery sessions sign-in', run: go('/settings/security') },
  { id: 'go-api-tokens', group: 'navigate', label: c.pages.apiTokens, icon: KeyRound, keywords: 'ai agent mcp key claude chatgpt codex opencode cursor gemini connect plugin extension', run: go('/settings/apiTokens') },
  { id: 'go-people', group: 'navigate', label: c.pages.people, icon: UserRound, keywords: 'invite members team company roles', run: go('/settings/people') },
  { id: 'go-backup', group: 'navigate', label: c.pages.backup, icon: DatabaseBackup, keywords: 'backup restore schedule export encrypt', run: go('/settings/backup') },
  { id: 'go-audit', group: 'navigate', label: c.pages.audit, icon: History, keys: ['G', 'A'], keywords: 'log history activity', run: go('/settings/audit') },
];

/** Every query word must appear somewhere in the haystack. */
export function matches(query: string, ...fields: Array<string | null | undefined>): boolean {
  const hay = fields.filter(Boolean).join(' ').toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => hay.includes(word));
}
