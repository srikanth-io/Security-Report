import * as React from 'react';
import { createPortal } from 'react-dom';

/**
 * The buttons of an engagement tab sit at the right end of the title section
 * above the tabs, not on the tab's own card (user decision 2026-12-29). The
 * page wraps itself in the provider, the header renders the slot, and a tab
 * writes its buttons in `HeaderActions`. Search and filters stay with their
 * table. Without a slot the buttons render where they are written.
 */
const Ctx = React.createContext<{ slot: HTMLElement | null; setSlot: (el: HTMLElement | null) => void } | null>(null);

export function HeaderActionsProvider({ children }: { children: React.ReactNode }) {
  const [slot, setSlot] = React.useState<HTMLElement | null>(null);
  const value = React.useMemo(() => ({ slot, setSlot }), [slot]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function HeaderActionsSlot() {
  const ctx = React.useContext(Ctx);
  return <div ref={ctx?.setSlot} data-header-actions="" className="flex flex-wrap items-center gap-2 empty:hidden" />;
}

export function HeaderActions({ children }: { children: React.ReactNode }) {
  const ctx = React.useContext(Ctx);
  if (!ctx) return <>{children}</>;
  return ctx.slot ? createPortal(children, ctx.slot) : null;
}
