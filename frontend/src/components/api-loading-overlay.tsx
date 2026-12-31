import * as React from 'react';
import { useSyncExternalStore } from 'react';
import { ui } from '@security-report/content';
import { getPendingRequests, subscribeActivity } from '../lib/api-activity';
import { getLocalLoaders, subscribeLocalLoaders } from '../lib/loader-presence';

/** Requests faster than this show nothing: a flash reads as a glitch. */
const SHOW_AFTER_MS = 140;
/** The time the finished line takes to fade (motion.css `progress`). */
const FADE_MS = 480;

/**
 * Global loading line along the top edge, shown while an API request is
 * pending and no other loader is on screen. It never covers or blocks the
 * page (it replaced a full-screen overlay, user request 2026-12-28).
 */
export function ApiLoadingOverlay() {
  const pending = useSyncExternalStore(subscribeActivity, getPendingRequests, getPendingRequests);
  // A loader already on screen (button, skeleton, page loader…) speaks for
  // the request: the line stays away so only one loader shows at a time.
  const local = useSyncExternalStore(subscribeLocalLoaders, getLocalLoaders, getLocalLoaders);
  const busy = pending > 0 && local === 0;
  const [phase, setPhase] = React.useState<'idle' | 'busy' | 'done'>('idle');

  React.useEffect(() => {
    if (busy) {
      const timer = window.setTimeout(() => setPhase('busy'), SHOW_AFTER_MS);
      return () => window.clearTimeout(timer);
    }
    setPhase((p) => (p === 'busy' ? 'done' : p));
    const timer = window.setTimeout(() => setPhase('idle'), FADE_MS);
    return () => window.clearTimeout(timer);
  }, [busy]);

  if (phase === 'idle') return null;
  return (
    <div
      {...(phase === 'busy' ? { role: 'status', 'aria-label': ui.common.state.loading } : { 'aria-hidden': true, 'data-done': '' })}
      data-motion="progress"
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[2px]"
    >
      <div className="h-full w-full rounded-r-full bg-primary" />
    </div>
  );
}
