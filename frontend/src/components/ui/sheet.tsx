import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from '../icons';
import { cn } from '../../lib/utils';
import { ui } from '@vapt/content';
import { DialogOverlay, DialogPortal } from './dialog';
import { Tooltip } from './tooltip';
import { ActionSlotPortal, ActionSlotProvider, ActionSlotTarget } from './action-slot';

/** A sheet's action buttons; they render on the sheet's title row. */
export const SheetActions = ActionSlotPortal;

// Sheet: a bottom sheet for secondary forms or details. It rises from the
// bottom edge, centred, up to 88% of the viewport height, and scrolls inside. Built on the dialog
// primitives, so focus trapping and Escape behave the same way.
export const Sheet = DialogPrimitive.Root;
export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;

export const SheetContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & { title: string; description?: string }
>(({ className, children, title, description, ...props }, ref) => (
  <DialogPortal>
    <DialogOverlay />
    <DialogPrimitive.Content
      ref={ref}
      data-motion="sheet"
      className={cn(
        // The sheet itself never scrolls (its rounded top stays clean); the header
        // stays put and only the body below it scrolls, with a slim scrollbar
        // that shows while the pointer is over the sheet.
        'fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[calc(88dvh/var(--app-zoom,1))] w-full max-w-[880px] flex-col overflow-hidden rounded-t-3xl border border-b-0 border-[color:var(--card-border)] bg-card pt-3 text-foreground shadow-dialog',
        className,
      )}
      {...props}
    >
      <ActionSlotProvider>
      <div aria-hidden="true" className="mx-auto h-1.5 w-11 shrink-0 rounded-full bg-input" />
      <div className="flex shrink-0 items-start justify-between gap-3 px-5 pb-4 pt-3 sm:px-6">
        <div className="min-w-0">
          <DialogPrimitive.Title className="m-0 font-display text-lg font-semibold">{title}</DialogPrimitive.Title>
          {description && <DialogPrimitive.Description className="m-0 text-sm text-muted-foreground">{description}</DialogPrimitive.Description>}
        </div>
        {/* Right end of the title row: the sheet's own actions, then the one
            built-in close (user decision 2026-12-22: sheets never add a second
            Close/Cancel button of their own). */}
        <div className="flex flex-none items-center gap-2">
          <ActionSlotTarget />
          <Tooltip label={ui.common.actions.close}>
            <DialogPrimitive.Close className="inline-flex size-10 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring" aria-label={ui.common.actions.close}>
              <X className="size-4" aria-hidden="true" />
            </DialogPrimitive.Close>
          </Tooltip>
        </div>
      </div>
      <div className="sheet-scroll flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain px-5 pb-5 sm:px-6 sm:pb-6">{children}</div>
      </ActionSlotProvider>
    </DialogPrimitive.Content>
  </DialogPortal>
));
SheetContent.displayName = 'SheetContent';
