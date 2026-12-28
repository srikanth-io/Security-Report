import * as React from 'react';
import { flushSync } from 'react-dom';
import { UNSAFE_LocationContext as LocationContext } from 'react-router-dom';

type ViewTransition = { finished: Promise<unknown> };
type Doc = Document & { startViewTransition?: (cb: () => void) => ViewTransition };

const screens: Array<{ path: RegExp; load: () => Promise<unknown> }> = [];
/** Tells which file a path needs, so the old page stays until the new one can be drawn. */
export const registerScreen = (path: RegExp, load: () => Promise<unknown>) => void screens.push({ path, load });
/** Longest wait for that file; a slower one shows the page loader instead. */
const WAIT_MS = 1500;
const fileOf = (pathname: string) =>
  Promise.race([
    Promise.all(screens.filter((s) => s.path.test(pathname)).map((s) => s.load())).catch(() => undefined), // the page itself reports it
    new Promise((r) => window.setTimeout(r, WAIT_MS)),
  ]);

/**
 * Page transitions (user request 2026-12-28): the old page glides out
 * while the new one glides in over it (motion.css, `html.m-page-switching`), with the navbar
 * standing still. The browser takes a picture of the old page, so nothing is
 * mounted twice. Everything under this component reads the location from here,
 * and so changes page exactly when that picture has been taken.
 *
 * Only a new path is a new page: a change of tab or filter (`?tab=`) goes
 * through at once. Without the View Transitions API, or under
 * prefers-reduced-motion, the page simply changes.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  const live = React.useContext(LocationContext);
  const [held, setHeld] = React.useState(live);
  const latest = React.useRef(live);
  latest.current = live;
  const same = held.location.pathname === live.location.pathname;

  React.useLayoutEffect(() => {
    if (same) {
      setHeld(live);
      return;
    }
    const show = () => setHeld(latest.current);
    const doc = document as Doc;
    if (!doc.startViewTransition || document.hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      show();
      return;
    }
    const html = document.documentElement;
    let left = false;
    void fileOf(live.location.pathname).then(() => {
      if (left) return; // another page was asked for meanwhile
      html.classList.add('m-page-switching');
      const run = doc.startViewTransition!(() => {
        const before = window.scrollY;
        flushSync(show);
        html.style.setProperty('--m-vt-scroll', `${before - window.scrollY}px`);
      });
      active = run;
      const done = () => {
        // A newer transition may have taken over meanwhile.
        if (active === run) html.classList.remove('m-page-switching');
      };
      run.finished.then(done, done);
    });
    return () => {
      left = true;
    };
  }, [live, same]);

  return <LocationContext.Provider value={same ? live : held}>{children}</LocationContext.Provider>;
}

let active: ViewTransition | null = null;
