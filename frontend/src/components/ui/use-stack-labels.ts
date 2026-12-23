import { useLayoutEffect, useRef } from 'react';

/**
 * Copies each column's header text onto its body cells (`data-label`), which
 * the phone layout prints before the value. Reads the rendered table, so every
 * table gets it without repeating the header text in its cells.
 */
export function useStackLabels() {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const label = () => {
      const heads = [...root.querySelectorAll<HTMLElement>('thead tr:first-child > *')].map((h) => h.textContent?.trim() ?? '');
      for (const row of root.querySelectorAll('tbody > tr')) {
        const cells = [...row.children] as HTMLTableCellElement[];
        const matches = cells.length === heads.length;
        cells.forEach((cell, i) => {
          const text = matches && cell.tagName === 'TD' ? heads[i] ?? '' : '';
          if ((cell.dataset.label ?? '') !== text) cell.dataset.label = text;
        });
      }
    };
    label();
    const watch = new MutationObserver(label);
    watch.observe(root, { childList: true, subtree: true });
    return () => watch.disconnect();
  }, []);
  return ref;
}
