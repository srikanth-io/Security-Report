import * as React from 'react';
import { Check } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { ui } from '@vapt/content';
import { Wordmark } from './page';

// Sign-in screens: full-viewport split. The form on the LEFT scrolls
// when its content is taller than the viewport; the dark brand panel on
// the RIGHT stays put inside the grid cell. A subtle generative
// illustration (dot grid + parametric curve) sits behind the brand copy
// to replace the earlier plain fill. Switching between /login, /signup,
// /forgot-password etc. fades-and-slides the inner content via
// tailwindcss-animate, keyed on `useLocation().pathname` so the
// animation re-fires on every route change.
const t = ui.common.auth;

export function AuthLayout({
  title,
  subtitle,
  top,
  children,
}: {
  title: string;
  subtitle?: string;
  top?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { pathname } = useLocation();
  return (
    <main className="grid h-screen grid-cols-1 bg-card text-foreground md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      {/* Form side: wordmark stays fixed at the top, only the inner
          content scrolls, and its scrollbar is hidden. */}
      <div className="flex h-screen min-h-0 flex-col overflow-hidden">
        <div className="flex-none px-8 pt-10">
          <Wordmark size={20} />
        </div>
        <div className="scrollbar-hide flex-1 overflow-y-auto px-8 pb-10">
          <div className="flex min-h-full items-center justify-center">
            <div
              key={pathname}
              className="flex w-full max-w-[380px] flex-col gap-5 py-8 duration-300 animate-in fade-in-0 slide-in-from-bottom-3"
            >
              {top && <div>{top}</div>}
              <div>
                <h1 className="m-0 font-display text-[34px] font-bold tracking-[-0.03em]">{title}</h1>
                {subtitle && <div className="mt-1.5 text-sm text-muted-foreground">{subtitle}</div>}
              </div>
              {children}
            </div>
          </div>
        </div>
      </div>

      {/* Brand side: fills its grid cell, never scrolls with the form. */}
      <aside className="relative hidden h-screen md:block">
        <div className="relative m-4 flex h-[calc(100vh-2rem)] flex-col justify-between gap-10 overflow-hidden rounded-[20px] bg-panel px-[52px] py-12 text-white">
          <BrandIllustration />
          <div className="relative flex max-w-[460px] flex-col gap-7">
            <div className="font-display text-[46px] font-bold leading-[1.04] tracking-[-0.03em]">{t.tagline}</div>
            <div className="flex flex-col gap-4">
              {t.points.map((p) => (
                <div key={p.title} className="flex items-start gap-3">
                  <span className="flex h-[26px] w-[26px] flex-none items-center justify-center rounded-full bg-white/[0.18]">
                    <Check aria-hidden="true" className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    <div className="font-semibold">{p.title}</div>
                    <div className="text-[13px] opacity-85">{p.body}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="relative font-mono text-xs opacity-85">{t.footer}</div>
        </div>
      </aside>
    </main>
  );
}

/**
 * Decorative background for the brand panel. Keeps the mathematical
 * motif used by `components/math-loader` — parametric curves over a dot
 * grid, with concentric rings, a constellation of points and a soft
 * glow. Rendered in low opacity so the content stays the loud thing.
 * aria-hidden; not read by screen readers.
 */
function BrandIllustration() {
  // Big lissajous near bottom-right. x = sin(3t+φ), y = sin(2t).
  const lissajousBig = React.useMemo(() => curve(260, 260, 200, 200, 3, 2, Math.PI / 4), []);
  // A thinner, narrower lissajous near top-left for balance. 5:4 ratio.
  const lissajousSmall = React.useMemo(() => curve(130, 130, 110, 110, 5, 4, 0), []);
  // Sine wave running along the bottom third, like the math-loader motif.
  const sine = React.useMemo(() => sineWave(600, 40, 3.5), []);

  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      {/* Dot grid — base texture. */}
      <svg className="absolute inset-0 h-full w-full opacity-[0.14]" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="auth-dots" x="0" y="0" width="22" height="22" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="1" fill="#ffffff" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#auth-dots)" />
      </svg>

      {/* Concentric rings — a targeting / radar motif. */}
      <svg
        className="absolute -right-32 top-16 h-[380px] w-[380px] opacity-[0.16]"
        viewBox="0 0 400 400"
        xmlns="http://www.w3.org/2000/svg"
      >
        <g fill="none" stroke="#ffffff" strokeWidth="1">
          {[40, 80, 120, 160, 200].map((r) => (
            <circle key={r} cx="200" cy="200" r={r} />
          ))}
          <line x1="0" y1="200" x2="400" y2="200" strokeDasharray="2 6" />
          <line x1="200" y1="0" x2="200" y2="400" strokeDasharray="2 6" />
        </g>
      </svg>

      {/* Small lissajous — top-left region. */}
      <svg
        className="absolute -left-10 top-10 h-[320px] w-[320px] opacity-[0.18]"
        viewBox="0 0 260 260"
        xmlns="http://www.w3.org/2000/svg"
      >
        <polyline
          points={lissajousSmall}
          fill="none"
          stroke="#ffffff"
          strokeWidth="1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {/* Big lissajous — bottom-right anchor curve. */}
      <svg
        className="absolute -bottom-24 -right-24 h-[560px] w-[560px] opacity-[0.22]"
        viewBox="0 0 520 520"
        xmlns="http://www.w3.org/2000/svg"
      >
        <polyline
          points={lissajousBig}
          fill="none"
          stroke="#ffffff"
          strokeWidth="1.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {/* Sine wave along the bottom. */}
      <svg
        className="absolute bottom-24 left-0 right-0 h-[90px] w-full opacity-[0.14]"
        viewBox="0 0 600 90"
        preserveAspectRatio="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <polyline
          points={sine}
          fill="none"
          stroke="#ffffff"
          strokeWidth="1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {/* Constellation of tiny marks — scattered deterministically. */}
      <svg
        className="absolute inset-0 h-full w-full opacity-[0.22]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <g fill="#ffffff">
          {[
            [12, 22],
            [78, 8],
            [38, 54],
            [88, 60],
            [20, 72],
            [55, 88],
            [92, 28],
            [6, 48],
            [66, 18],
            [45, 40],
          ].map(([x, y], i) => (
            <circle key={i} cx={`${x}%`} cy={`${y}%`} r={i % 3 === 0 ? 1.8 : 1.1} />
          ))}
        </g>
      </svg>

      {/* Two soft radial glows add depth without introducing colour. */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 88% 12%, rgba(255,255,255,0.09), transparent 50%),' +
            ' radial-gradient(circle at 12% 88%, rgba(255,255,255,0.06), transparent 50%)',
        }}
      />
    </div>
  );
}

/** Walk a lissajous curve and emit "x,y" points for a polyline. */
function curve(cx: number, cy: number, rx: number, ry: number, a: number, b: number, phi: number) {
  const pts: string[] = [];
  for (let i = 0; i <= 800; i++) {
    const t = (i / 800) * Math.PI * 2;
    const x = cx + rx * Math.sin(a * t + phi);
    const y = cy + ry * Math.sin(b * t);
    pts.push(`${x.toFixed(2)},${y.toFixed(2)}`);
  }
  return pts.join(' ');
}

/** Sine wave points stretched across the viewbox width. */
function sineWave(w: number, h: number, cycles: number) {
  const pts: string[] = [];
  const cy = h;
  for (let i = 0; i <= 300; i++) {
    const x = (i / 300) * w;
    const y = cy + h * 0.6 * Math.sin((i / 300) * Math.PI * 2 * cycles);
    pts.push(`${x.toFixed(2)},${y.toFixed(2)}`);
  }
  return pts.join(' ');
}

/** "or" divider between the primary and the alternative sign-in action. */
export function OrDivider() {
  return (
    <div className="flex items-center gap-3 text-xs text-muted-foreground">
      <span className="h-px flex-1 bg-border" />
      {t.signIn.or}
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}
