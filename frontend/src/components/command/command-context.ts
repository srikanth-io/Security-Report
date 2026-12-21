// The command center context lives in its own module (no components) so a
// hot reload of command-provider.tsx keeps the same context object; a new
// object would leave an already-mounted CommandCenter reading the old one.
import * as React from 'react';
import type { Command, CommandContext } from './commands';

export type CommandCenterState = {
  open: boolean;
  setOpen: (open: boolean) => void;
  /** Runs a command with the app context (navigate, theme, sign out). */
  run: (command: Command) => void;
  ctx: CommandContext;
};

export const CommandCenterContext = React.createContext<CommandCenterState | null>(null);

export function useCommandCenter() {
  const v = React.useContext(CommandCenterContext);
  if (!v) throw new Error('useCommandCenter must be used within CommandProvider');
  return v;
}
