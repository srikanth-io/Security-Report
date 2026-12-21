import { useMemo, type ReactNode } from 'react';
import { Toaster, toast } from 'sonner';
import { CircleCheck, CircleX, Info, TriangleAlert, X } from '../components/icons';
import { Tooltip } from '../components/ui/tooltip';
import { ui } from '@vapt/content';
import { Spinner } from '../components/ui/spinner';

// Toaster and snackbar (LC22, LC51), both on sonner.
//   Toast    — result of something the user just did. Bottom-right stack,
//              max three. Success and info close after 4s; errors stay.
//   Snackbar — one short line with one optional action.
//              Bottom-centre, same card style as toasts, one at a time, 5s.
// Never use either for validation (under the field) or a persisting state
// (an Alert in the page).

type Variant = 'success' | 'error' | 'warning' | 'info' | 'default' | 'destructive';

const ICON = {
  success: <CircleCheck className="h-4 w-4 text-state-ok" aria-hidden="true" />,
  error: <CircleX className="h-4 w-4 text-sev-critical" aria-hidden="true" />,
  warning: <TriangleAlert className="h-4 w-4 text-sev-high" aria-hidden="true" />,
  info: <Info className="h-4 w-4 text-foreground" aria-hidden="true" />,
  loading: <Spinner size={18} />,
};

function card(kind: keyof typeof ICON, title: string, description: string | undefined, id: string | number) {
  const sticky = kind === 'error';
  return (
    <div
      role={sticky ? 'alert' : 'status'}
      className="toast-enter flex w-[340px] max-w-full items-start gap-2.5 rounded-xl border border-border bg-card px-3.5 py-3 text-foreground shadow-pop"
    >
      <span className="mt-0.5 shrink-0">{ICON[kind]}</span>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">{title}</div>
        {description && <div className="text-[13px] text-muted-foreground">{description}</div>}
      </div>
      {sticky && (
        <Tooltip label={ui.common.actions.dismiss}><button
          type="button"
          aria-label={ui.common.actions.dismiss}
          onClick={() => toast.dismiss(id)}
          className="rounded p-0.5 text-muted-foreground hover:text-foreground"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button></Tooltip>
      )}
    </div>
  );
}

function show(kind: keyof typeof ICON, title: string, description?: string, id?: string | number) {
  return toast.custom((t) => card(kind, title, description, t), {
    id,
    duration: kind === 'error' || kind === 'loading' ? Infinity : 4000,
  });
}

export type SnackbarOptions = { action?: { label: string; onClick: () => void } };

function snackbar(message: string, opts: SnackbarOptions = {}) {
  toast.custom(
    (t) => (
      <div
        role="status"
        className="snackbar-enter inline-flex max-w-full items-center gap-3 rounded-xl border border-border bg-card py-3 pl-3.5 pr-3 text-sm text-foreground shadow-pop"
      >
        <span className="min-w-0 flex-1">{message}</span>
        {opts.action && (
          <button
            type="button"
            className="rounded px-1 text-[13px] font-semibold text-primary hover:underline"
            onClick={() => {
              opts.action!.onClick();
              toast.dismiss(t);
            }}
          >
            {opts.action.label}
          </button>
        )}
        <Tooltip label={ui.common.actions.dismiss}><button
          type="button"
          aria-label={ui.common.actions.dismiss}
          className="inline-flex rounded p-1 text-muted-foreground hover:text-foreground"
          onClick={() => toast.dismiss(t)}
        >
          <X className="h-[15px] w-[15px]" aria-hidden="true" />
        </button></Tooltip>
      </div>
    ),
    { id: 'snackbar', position: 'bottom-center', duration: 5000 },
  );
}

type PushInput = { title: string; description?: string; variant?: Variant };

const api = {
  /** Back-compatible entry: `default` is a success, `destructive` an error. */
  push: ({ title, description, variant = 'default' }: PushInput) => {
    const kind =
      variant === 'destructive' ? 'error' : variant === 'default' ? 'success' : (variant as keyof typeof ICON);
    show(kind, title, description);
  },
  success: (title: string, description?: string) => show('success', title, description),
  error: (title: string, description?: string) => show('error', title, description),
  warning: (title: string, description?: string) => show('warning', title, description),
  info: (title: string, description?: string) => show('info', title, description),
  /** Loading toast; call the returned `done`/`fail` to turn it into the result. */
  loading: (title: string, description?: string) => {
    const id = show('loading', title, description);
    return {
      done: (t: string, d?: string) => show('success', t, d, id),
      fail: (t: string, d?: string) => show('error', t, d, id),
    };
  },
  snackbar,
};

export function ToastProvider({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <Toaster position="bottom-right" visibleToasts={3} gap={8} offset={20} toastOptions={{ unstyled: true }} />
    </>
  );
}

export function useToast() {
  return useMemo(() => api, []);
}
