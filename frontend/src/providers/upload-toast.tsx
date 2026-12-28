import { useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { ui } from '@vapt/content';
import { CircleCheck, CircleX, Upload, X } from '../components/icons';
import { Button } from '../components/ui/button';
import { formatBytes } from '../components/finding/format';
import { useLoaderPresence } from '../lib/loader-presence';
import { cn } from '../lib/utils';

// Upload toast: one card that follows a file from picked to stored. The bar
// fills with the bytes that really left the browser, then the same card turns
// into the result, so nothing is replaced on screen.

type State = {
  phase: 'sending' | 'done' | 'failed';
  title: string;
  detail?: string;
  /** Bytes in all, for "1.2 of 3 MB". */
  bytes: number;
  fraction: number;
};

export type UploadHandle = {
  /** Share sent, 0 to 1. Pass it straight to `api.upload`. */
  progress: (fraction: number) => void;
  /** Moves on to the next file of the same batch. */
  next: (name: string, bytes: number) => void;
  done: (title: string, detail?: string) => void;
  fail: (title: string, detail?: string) => void;
  /** Closes the card when another message reports the result. */
  close: () => void;
};

const t = ui.common.upload;

export function startUpload(name: string, bytes: number): UploadHandle {
  let state: State = { phase: 'sending', title: name, bytes, fraction: 0 };
  const listeners = new Set<() => void>();
  const store = {
    get: () => state,
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
  const set = (next: Partial<State>) => {
    state = { ...state, ...next };
    listeners.forEach((l) => l());
  };
  const card = (id: string | number) => <UploadCard id={id} store={store} />;
  const id = toast.custom(card, { duration: Infinity });
  return {
    progress: (fraction) => set({ fraction }),
    next: (title, size) => set({ title, bytes: size, fraction: 0 }),
    done: (title, detail) => {
      set({ phase: 'done', title, detail, fraction: 1 });
      toast.custom(card, { id, duration: 4000 });
    },
    // An error stays until it is dismissed, like every error toast.
    fail: (title, detail) => set({ phase: 'failed', title, detail }),
    close: () => toast.dismiss(id),
  };
}

type Store = { get: () => State; subscribe: (l: () => void) => () => void };

function Busy() {
  useLoaderPresence();
  return null;
}

function UploadCard({ id, store }: { id: string | number; store: Store }) {
  const s = useSyncExternalStore(store.subscribe, store.get);
  const sending = s.phase === 'sending';
  const sent = s.fraction >= 1;
  const percent = Math.round(s.fraction * 100);
  return (
    <div
      // While it runs the progress bar speaks for it; a live region would read out every percent.
      role={sending ? undefined : s.phase === 'failed' ? 'alert' : 'status'}
      data-upload={s.phase}
      className="toast-enter w-[340px] max-w-full rounded-xl border border-border bg-card px-3.5 py-3 text-foreground shadow-pop"
    >
      {sending && <Busy />}
      <div className="flex items-center gap-3">
        <span key={s.phase} className={cn('m-pop grid size-9 shrink-0 place-items-center rounded-lg [&_svg]:size-4', s.phase === 'done' ? 'bg-foreground text-card' : 'bg-muted', sending && 'upload-rise')}>
          {sending ? <Upload aria-hidden="true" /> : s.phase === 'done' ? <CircleCheck aria-hidden="true" /> : <CircleX aria-hidden="true" />}
        </span>
        <div className="min-w-0 flex-1">
          <div className={cn('text-sm font-medium', sending && 'truncate')}>{s.title}</div>
          {(sending || s.detail) && (
            <div className="text-[13px] tabular-nums text-muted-foreground">
              {!sending ? s.detail : sent ? t.finishing : t.sent(formatBytes(s.bytes * s.fraction), formatBytes(s.bytes))}
            </div>
          )}
        </div>
        {sending && <span aria-hidden="true" className="text-sm font-semibold tabular-nums">{percent}%</span>}
        {s.phase === 'failed' && (
          <Button variant="ghost" size="icon-sm" aria-label={ui.common.actions.dismiss} onClick={() => toast.dismiss(id)} className="size-7 text-muted-foreground hover:text-foreground">
            <X aria-hidden="true" />
          </Button>
        )}
      </div>
      {/* Folds away once the upload is over. */}
      <div className="upload-track" data-over={sending ? undefined : ''}>
        <div role="progressbar" aria-label={t.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="relative h-1.5 overflow-hidden rounded-full bg-muted">
          <div className="upload-bar" data-waiting={sending && sent ? '' : undefined} style={{ transform: `scaleX(${s.fraction})` }} />
        </div>
      </div>
    </div>
  );
}
