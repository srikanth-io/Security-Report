// One loading indicator at a time. Every on-screen loader (a spinner in a
// button, toast or drop zone, a page/job loader, a skeleton) registers here
// while it is mounted; the global API overlay stays hidden whenever one is
// showing, so a screen never shows two loaders at once.
import * as React from 'react';

let count = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function subscribeLocalLoaders(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
export const getLocalLoaders = () => count;

/** Register this component as a visible loader while `active`. */
export function useLoaderPresence(active = true) {
  React.useEffect(() => {
    if (!active) return;
    count += 1;
    emit();
    return () => {
      count -= 1;
      emit();
    };
  }, [active]);
}
