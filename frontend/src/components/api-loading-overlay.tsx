import * as React from 'react';
import { useSyncExternalStore } from 'react';
import { ui } from '@vapt/content';
import { getPendingRequests, subscribeActivity } from '../lib/api-activity';
import { Spinner } from './ui/spinner';
import { Card } from './ui/card';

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
      data-motion="overlay"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-background/50 backdrop-blur-[1px]"
    >
      <Card className="flex items-center justify-center p-6">
        <Spinner size={96} label={ui.common.state.loading} />
      </Card>
    </div>
  );
}
