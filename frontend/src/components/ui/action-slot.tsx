import * as React from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../../lib/utils';

/**
 * Action buttons (cancel, save, confirm…) sit at the top right of a dialog or
 * sheet, on the title row (user decision 2026-12-21). The container that owns
 * the title renders an `ActionSlotTarget`; footers render `ActionSlotPortal`,
 * which moves their buttons into that target. A submit button moved out of
 * its <form> is linked back with the `form` attribute, so clicking it and
 * pressing Enter in a field still submit.
 */
type SlotState = { slot: HTMLElement | null; setSlot: (el: HTMLElement | null) => void };

const SlotCtx = React.createContext<SlotState | null>(null);

/**
 * The right end of a SectionCard's title row, for the retry button of an
 * ErrorState inside it (user decision 2026-12-22). Undefined outside a card.
 */
export const CardSlotCtx = React.createContext<HTMLElement | null | undefined>(undefined);

export function ActionSlotProvider({ children }: { children: React.ReactNode }) {
  const [slot, setSlot] = React.useState<HTMLElement | null>(null);
  const value = React.useMemo(() => ({ slot, setSlot }), [slot]);
  // A dialog opened from a card is not part of that card.
  return (
    <CardSlotCtx.Provider value={undefined}>
      <SlotCtx.Provider value={value}>{children}</SlotCtx.Provider>
    </CardSlotCtx.Provider>
  );
}

/** Where moved actions land: the right end of the title row. */
export function ActionSlotTarget({ className }: { className?: string }) {
  const ctx = React.useContext(SlotCtx);
  return (
    <div
      ref={ctx?.setSlot}
      data-action-slot=""
      className={cn('flex flex-none flex-wrap items-center justify-end gap-2 empty:hidden', className)}
    />
  );
}

let formSeq = 0;

/** Renders its children in the title row; inline when there is no title row. */
export function ActionSlotPortal({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  const ctx = React.useContext(SlotCtx);
  const marker = React.useRef<HTMLSpanElement>(null);
  const box = React.useRef<HTMLDivElement>(null);

  // Link submit buttons back to the form this footer was written in.
  React.useLayoutEffect(() => {
    const form = marker.current?.closest('form');
    const el = box.current;
    if (!form || !el || el.closest('form') === form) return;
    if (!form.id) form.id = `action-form-${++formSeq}`;
    el.querySelectorAll<HTMLButtonElement>('button[type="submit"]').forEach((b) => {
      if (!b.getAttribute('form')) b.setAttribute('form', form.id);
    });
  });

  const row = (
    <div ref={box} className={cn('flex flex-wrap items-center justify-end gap-2', className)} {...props}>
      {children}
    </div>
  );
  if (!ctx?.slot) return row;
  return (
    <>
      <span ref={marker} hidden />
      {createPortal(row, ctx.slot)}
    </>
  );
}
