import { useEffect } from 'react';
import { useQueryClient, type Query } from '@tanstack/react-query';
import { TAB_ID } from './api';

/** Several changes close together are loaded once. */
const GATHER_MS = 800;
/** How often to look again while someone is typing. */
const BUSY_MS = 2_000;
/** After the server refused the stream, for example while it restarts. */
const RETRY_MS = 30_000;

/** These fill a form each time they load, so loading them again would undo what is being typed. */
const FORMS = new Set<unknown>(['profile', 'checklist']);
const isRefreshable = (q: Query) => !FORMS.has(q.queryKey[0]);

/** A dialog or a text field in use: its screen must not change under the person. */
function busy(): boolean {
  if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return true;
  const el = document.activeElement;
  return el instanceof HTMLElement && el.matches('textarea, input:not([type="search"], [type="checkbox"], [type="radio"]), [contenteditable="true"]');
}

/**
 * Loads the open screen again when a colleague, or this person in another tab,
 * changes something. The server only says that something changed. A hidden tab
 * closes its stream, because a browser allows few connections per site, and
 * catches up when it is shown again.
 */
export function useLiveUpdates(signedIn: boolean) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!signedIn) return;
    let source: EventSource | null = null;
    let refreshTimer: number | undefined;
    let retryTimer: number | undefined;
    let missed = false;

    const refresh = () => {
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
        if (busy()) {
          refreshTimer = window.setTimeout(refresh, BUSY_MS);
          return;
        }
        void qc.invalidateQueries({ predicate: isRefreshable });
      }, GATHER_MS);
    };

    const open = () => {
      window.clearTimeout(retryTimer);
      if (source || document.hidden) return;
      source = new EventSource(`/api/live/listenForChanges?tab=${TAB_ID}`);
      source.onopen = () => {
        if (missed) refresh();
        missed = false;
      };
      source.onmessage = refresh;
      source.onerror = () => {
        missed = true;
        // The browser reconnects by itself, unless the server gave an error.
        if (source?.readyState !== EventSource.CLOSED) return;
        source = null;
        retryTimer = window.setTimeout(open, RETRY_MS);
      };
    };
    const close = () => {
      window.clearTimeout(retryTimer);
      source?.close();
      source = null;
    };
    const onVisibility = () => {
      if (!document.hidden) return open();
      missed = true;
      close();
    };

    open();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearTimeout(refreshTimer);
      close();
    };
  }, [signedIn, qc]);
}
