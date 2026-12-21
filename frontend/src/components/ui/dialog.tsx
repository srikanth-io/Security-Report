import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { cn } from '../../lib/utils';
import { ActionSlotPortal, ActionSlotProvider, ActionSlotTarget } from './action-slot';

// Dialog (LC18): card surface, 18px radius, 24px padding, dimmed backdrop.
// No corner close button: every dialog in the reference closes from its
// footer (Cancel) or Escape.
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
        'fixed left-1/2 top-1/2 z-50 flex max-h-[calc(100dvh/var(--app-zoom,1)-32px)] w-[calc(100%-24px)] max-w-[520px] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-2xl border border-border bg-card p-5 sm:max-h-[calc(100dvh/var(--app-zoom,1)-64px)] sm:w-[calc(100%-64px)] sm:p-6 text-foreground shadow-dialog duration-200',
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
export const DialogHeader = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className="flex items-start justify-between gap-3">
    <div className={cn('flex min-w-0 flex-1 flex-col text-left', className)} {...props} />
    <ActionSlotTarget />
  </div>
);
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
