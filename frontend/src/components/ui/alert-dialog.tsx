import { Check, Trash2, X } from '../icons';
import * as React from 'react';
import * as AlertDialogPrimitive from '@radix-ui/react-alert-dialog';
import { cn } from '../../lib/utils';
import { Button } from './button';
import { useRevealReserve } from './reveal-text';

// Alert dialog (LC19): required before every destructive action. The confirm
// button is destructive and names the action.
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  onConfirm,
  destructive = true,
  loading = false,
  icon,
  children,
  confirmDisabled = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  destructive?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
  /** Extra input the action needs, such as the current password. */
  children?: React.ReactNode;
  confirmDisabled?: boolean;
}) {
  const actions = useRevealReserve<HTMLDivElement>();
  return (
    <AlertDialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialogPrimitive.Portal>
        <AlertDialogPrimitive.Overlay data-motion="backdrop" className="fixed inset-0 z-50 bg-black/45" />
        <AlertDialogPrimitive.Content data-motion="modal"
          className={cn(
            'fixed left-1/2 top-1/2 z-50 flex max-h-[calc(100dvh-32px)] w-[calc(100%-24px)] max-w-[440px] -translate-x-1/2 -translate-y-1/2 flex-col gap-3.5 overflow-y-auto rounded-2xl border border-border bg-card p-5 sm:w-[calc(100%-64px)] sm:p-6 text-foreground shadow-dialog',
          )}
        >
          {/* The actions float right so the description uses the full width
              below them. Room for the widest hover name is reserved
              (useRevealReserve), so opening one never re-wraps the title or
              resizes the dialog. */}
          <div className="flow-root">
            <div ref={actions} data-rv-reserve="" className="float-right mb-1 ml-3 flex items-center justify-end gap-2">
              <Button
                variant={destructive ? 'destructive' : 'default'}
                size="icon"
                aria-label={typeof confirmLabel === 'string' ? confirmLabel : undefined}
                loading={loading}
                disabled={confirmDisabled}
                onClick={onConfirm}
              >
                {icon ?? (destructive ? <Trash2 aria-hidden="true" /> : <Check aria-hidden="true" />)}
              </Button>
              {/* The close X at the end of the title row, like every dialog and sheet (no separate Cancel). */}
              <AlertDialogPrimitive.Cancel asChild>
                <Button size="icon" aria-label={cancelLabel} variant="ghost" className="text-muted-foreground hover:text-foreground"><X aria-hidden="true" /></Button>
              </AlertDialogPrimitive.Cancel>
            </div>
            <AlertDialogPrimitive.Title className="m-0 font-display text-lg font-semibold">
              {title}
            </AlertDialogPrimitive.Title>
            {description && (
              <AlertDialogPrimitive.Description className="m-0 text-sm text-muted-foreground">
                {description}
              </AlertDialogPrimitive.Description>
            )}
          </div>
          {children}
        </AlertDialogPrimitive.Content>
      </AlertDialogPrimitive.Portal>
    </AlertDialogPrimitive.Root>
  );
}
