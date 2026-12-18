import * as React from 'react';
import { useSyncExternalStore } from 'react';
import { ui } from '@vapt/content';
import { getPendingRequests, subscribeActivity } from '../lib/api-activity';
import { Spinner } from './ui/spinner';

const SHOW_AFTER_MS = 0;
// Once shown, the loader stays at least this long, so fast responses still
// register as loading instead of flashing past.
const MIN_VISIBLE_MS = 450;

/** Global loader: shown while any API request is pending, hidden once all settle. */
export function ApiLoadingOverlay() {
  const pending = useSyncExternalStore(subscribeActivity, getPendingRequests, getPendingRequests);
  const busy = pending > 0;
  const [visible, setVisible] = React.useState(false);

  const shownAt = React.useRef(0);

  React.useEffect(() => {
    if (busy) {
      const timer = window.setTimeout(() => {
        shownAt.current = Date.now();
        setVisible(true);
      }, SHOW_AFTER_MS);
      return () => window.clearTimeout(timer);
    }
    const elapsed = shownAt.current ? Date.now() - shownAt.current : MIN_VISIBLE_MS;
    const hide = window.setTimeout(() => setVisible(false), Math.max(0, MIN_VISIBLE_MS - elapsed));
    return () => window.clearTimeout(hide);
  }, [busy]);

  if (!visible) return null;

  return (
    <div
      aria-busy="true"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-background/60 backdrop-blur-[2px]"
    >
      <div className="surface flex flex-col items-center rounded-xl px-7 py-6">
        <Spinner size={96} label={ui.common.state.loading} />
      </div>
    </div>
  );
}
