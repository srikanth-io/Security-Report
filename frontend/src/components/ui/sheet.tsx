import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { ui } from '@vapt/content';
import { DialogOverlay, DialogPortal } from './dialog';
import { Tooltip } from './tooltip';

// Sheet: a side panel for secondary forms or details. Built on the dialog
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
        'fixed inset-y-0 right-0 z-50 flex w-full max-w-[420px] flex-col gap-5 overflow-y-auto border-l border-border bg-card p-6 text-foreground shadow-dialog',
        className,
      )}
      {...props}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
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
