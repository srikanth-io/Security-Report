import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { cn } from '../../lib/utils';
import { ui } from '@vapt/content';
import { X } from '../icons';
import { ActionSlotPortal, ActionSlotProvider, ActionSlotTarget } from './action-slot';
import { Button } from './button';
import { useRevealReserve } from './reveal-text';

// Dialog (LC18): card surface, 18px radius, 24px padding, dimmed backdrop.
// One built-in close (X) at the right end of the title row, after the
// dialog's own actions; dialogs never add a Cancel button (user decision
// 2026-12-22).
export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogPortal = DialogPrimitive.Portal;
export const DialogClose = DialogPrimitive.Close;

export const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    data-motion="backdrop"
    className={cn(
      'fixed inset-0 z-50 bg-black/45',
      className,
    )}
    {...props}
  />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

export const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(({ className, children, onInteractOutside, ...props }, ref) => (
  <DialogPortal>
    <DialogOverlay />
    <DialogPrimitive.Content
      ref={ref}
      data-motion="modal"
      className={cn(
        'fixed left-1/2 top-1/2 z-50 flex max-h-[calc(100dvh-32px)] w-[calc(100%-24px)] max-w-[520px] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-2xl border border-border bg-card p-5 sm:max-h-[calc(100dvh-64px)] sm:w-[calc(100%-64px)] sm:p-6 text-foreground shadow-dialog duration-200',
        className,
      )}
      onInteractOutside={(e) => {
        // Dropdown and calendar lists are portalled outside the dialog; clicks in them must not close it.
        if ((e.target as HTMLElement | null)?.closest?.('[data-floating-list]')) e.preventDefault();
        onInteractOutside?.(e);
      }}
      {...props}
    >
      <ActionSlotProvider>{children}</ActionSlotProvider>
    </DialogPrimitive.Content>
  </DialogPortal>
));
DialogContent.displayName = DialogPrimitive.Content.displayName;

// Title on the left, the dialog's actions (moved up from DialogFooter) on the right.
export const DialogHeader = ({
  className,
  close = true,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  /** Show the built-in close button (off only while the dialog must not be dismissed). */
  close?: boolean;
}) => {
  const actions = useRevealReserve<HTMLDivElement>();
  return (
  // The actions float right so the description uses the full width below
  // them. Room for the widest hover name is reserved (useRevealReserve), so
  // opening one never re-wraps the title or resizes the dialog.
  <div className="flow-root">
    <div ref={actions} data-rv-reserve="" className="float-right mb-1 ml-3 flex items-center justify-end gap-2">
      <ActionSlotTarget />
      {close && (
        <DialogPrimitive.Close asChild>
          <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-foreground" aria-label={ui.common.actions.close}>
            <X aria-hidden="true" />
          </Button>
        </DialogPrimitive.Close>
      )}
    </div>
    {/* Block, not flex: a flex box would not wrap around the floated actions. */}
    <div className={cn('min-w-0 text-left', className)} {...props} />
  </div>
  );
};
DialogHeader.displayName = 'DialogHeader';

// Rendered on the title row (DialogHeader); inline only when the dialog has no header.
export const DialogFooter = (props: React.HTMLAttributes<HTMLDivElement>) => <ActionSlotPortal {...props} />;
DialogFooter.displayName = 'DialogFooter';

export const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title ref={ref} className={cn('m-0 font-display text-lg font-semibold', className)} {...props} />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

export const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description ref={ref} className={cn('m-0 text-sm text-muted-foreground', className)} {...props} />
));
DialogDescription.displayName = DialogPrimitive.Description.displayName;
