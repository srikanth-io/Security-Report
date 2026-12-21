import * as React from 'react';
import { useSyncExternalStore } from 'react';
import { ui } from '@vapt/content';
import { getPendingRequests, subscribeActivity } from '../lib/api-activity';
import { getLocalLoaders, subscribeLocalLoaders } from '../lib/loader-presence';
import { Spinner } from './ui/spinner';
import { Card } from './ui/card';

const SHOW_AFTER_MS = 0;
// Once shown, the loader stays at least this long, so fast responses still
// register as loading instead of flashing past.
const MIN_VISIBLE_MS = 450;

/** Global loader: shown while any API request is pending, hidden once all settle. */
export function ApiLoadingOverlay() {
  const pending = useSyncExternalStore(subscribeActivity, getPendingRequests, getPendingRequests);
  // A loader already on screen (button, skeleton, page loader…) speaks for
  // the request: the overlay stays away so only one loader shows at a time.
  const local = useSyncExternalStore(subscribeLocalLoaders, getLocalLoaders, getLocalLoaders);
  const busy = pending > 0 && local === 0;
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
    if (local > 0) {
      setVisible(false);
      return;
    }
    const elapsed = shownAt.current ? Date.now() - shownAt.current : MIN_VISIBLE_MS;
    const hide = window.setTimeout(() => setVisible(false), Math.max(0, MIN_VISIBLE_MS - elapsed));
    return () => window.clearTimeout(hide);
  }, [busy, local]);

  if (!visible) return null;

  return (
    <div
      aria-busy="true"
      data-motion="overlay"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-background/50 backdrop-blur-[1px]"
    >
      <Card className="flex items-center justify-center p-6">
        <Spinner size={96} label={ui.common.state.loading} global />
      </Card>
    </div>
  );
}
