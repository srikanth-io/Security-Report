import * as React from 'react';

/**
 * Keeps a closing layer on screen until its exit animation has played.
 * `state` goes on the layer as `data-state`, like Radix does.
 */
export function usePresence(open: boolean, exitMs: number): { present: boolean; state: 'open' | 'closed' } {
  const [present, setPresent] = React.useState(open);
  if (open && !present) setPresent(true);
  React.useEffect(() => {
    if (open || !present) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => setPresent(false), reduce ? 0 : exitMs);
    return () => window.clearTimeout(timer);
  }, [open, present, exitMs]);
  return { present: open || present, state: open ? 'open' : 'closed' };
}
