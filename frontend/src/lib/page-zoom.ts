/**
 * The whole app renders at 90% (`--app-zoom` on <html>, globals.css), so at
 * Chrome's 100% it looks the way it did at 90% browser zoom. Pointer
 * coordinates (clientX/Y) are not zoomed while CSS lengths are: divide a
 * pointer distance by this before using it as a CSS length.
 */
export function pageZoom(): number {
  if (typeof document === 'undefined') return 1;
  const z = parseFloat(getComputedStyle(document.documentElement).zoom);
  return Number.isFinite(z) && z > 0 ? z : 1;
}
