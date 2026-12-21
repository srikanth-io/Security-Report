import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from '../icons';
import { cn } from '../../lib/utils';
import { ui } from '@vapt/content';
import { DialogOverlay, DialogPortal } from './dialog';
import { Tooltip } from './tooltip';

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
        'fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[88dvh] w-full max-w-[880px] flex-col gap-5 overflow-y-auto rounded-t-3xl border border-b-0 border-[color:var(--card-border)] bg-card px-5 pb-5 pt-3 text-foreground shadow-dialog sm:px-6 sm:pb-6',
        className,
      )}
      {...props}
    >
      <div aria-hidden="true" className="mx-auto -mb-2 h-1.5 w-11 shrink-0 rounded-full bg-input" />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <DialogPrimitive.Title className="m-0 font-display text-lg font-semibold">{title}</DialogPrimitive.Title>
          {description && <DialogPrimitive.Description className="m-0 text-sm text-muted-foreground">{description}</DialogPrimitive.Description>}
        </div>
        <Tooltip label={ui.common.actions.close}>
          <DialogPrimitive.Close className="rounded-md p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={ui.common.actions.close}>
            <X className="size-4" aria-hidden="true" />
          </DialogPrimitive.Close>
        </Tooltip>
      </div>
      {children}
    </DialogPrimitive.Content>
  </DialogPortal>
));
SheetContent.displayName = 'SheetContent';
