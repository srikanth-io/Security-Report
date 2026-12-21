import * as React from 'react';

// Counts a number up from 0 when it first appears and eases between values
// when it changes. Respects prefers-reduced-motion (renders the final value).
export function CountUp({ value, duration = 700 }: { value: number; duration?: number }) {
  const [shown, setShown] = React.useState(0);
  const from = React.useRef(0);

  React.useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !Number.isFinite(value)) {
      from.current = value;
      setShown(value);
      return;
    }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const v = a + (value - a) * eased;
      setShown(v);
      if (p < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      from.current = value;
    };
  }, [value, duration]);

  const decimals = Number.isInteger(value) ? 0 : 1;
  return <span className="tabular-nums">{shown.toFixed(decimals)}</span>;
}
