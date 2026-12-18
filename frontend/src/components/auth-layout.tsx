import * as React from 'react';
import { useLocation } from 'react-router-dom';
import { ui } from '@vapt/content';
import { Wordmark } from './page';

// Sign-in screens: full-viewport split. The form on the LEFT scrolls
// when its content is taller than the viewport; the dark brand panel on
// the RIGHT stays put inside the grid cell. Switching between /login,
// /signup, /forgot-password etc. fades-and-slides the inner content via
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

      {/* Brand side: minimalist editorial card. One hero orbit graphic
          sits off to the right; a short pullquote-style tagline + three
          one-line pointers sit on the left; a single mono footer runs
          along the bottom edge. */}
      <aside className="relative hidden h-screen md:block">
        <div className="relative m-4 flex h-[calc(100vh-2rem)] flex-col justify-between overflow-hidden rounded-[22px] bg-panel text-white">
          <BrandIllustration />

          {/* Top-right marker: a small mono index line, like a case file. */}
          <div className="relative flex justify-end px-10 pt-10 font-mono text-[11px] tracking-[0.2em] opacity-50">
            <span>S/R · 2026</span>
          </div>

          {/* Middle: tagline + three lower-case tags separated by rules. */}
          <div className="relative flex max-w-[460px] flex-col gap-10 px-10">
            <h2 className="font-display text-[52px] font-bold leading-[0.96] tracking-[-0.035em]">
              {t.tagline}
            </h2>

            <div className="h-px w-16 bg-white/30" />

            <ul className="flex flex-col gap-3 text-[15px] font-medium">
              {t.points.map((p) => (
                <li key={p.title} className="flex items-baseline gap-3">
                  <span className="h-1 w-1 rounded-full bg-white/80" />
                  <span>{p.title}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Bottom-left: mono footer with a leading long rule. */}
          <div className="relative flex items-center gap-3 px-10 pb-10 font-mono text-[11px] tracking-[0.15em] opacity-55">
            <span className="h-px w-10 bg-white/50" />
            <span>{t.footer}</span>
          </div>
        </div>
      </aside>
    </main>
  );
}

/**
 * Brand-panel illustration.
 *
 * Shifts away from the previous "scan window" aesthetic (corner brackets,
 * measured grid, report stack) to a softer editorial composition:
 *
 *  - Two very large blurred radial glows provide the depth / ambient
 *    lighting of an aurora, without introducing any colour.
 *  - A big minimal orbit graphic (ring + tilted ellipse + satellite)
 *    sits on the right half as the hero graphic.
 *  - Three thin flowing white curves drift across the panel as light
 *    secondary strokes.
 *  - A matte film-grain overlay tames the gradients.
 *
 * All strokes are white at low opacity — no colour, no brand hue, per
 * CLAUDE.md §16. aria-hidden; screen readers skip it.
 */
function BrandIllustration() {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      {/* Ambient light — two soft blurred glows. */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(900px 600px at 100% 0%, rgba(255,255,255,0.14), transparent 60%),' +
            ' radial-gradient(700px 500px at 0% 100%, rgba(255,255,255,0.06), transparent 60%)',
        }}
      />

      {/* Hero orbit — minimal, large, on the right half. */}
      <svg
        className="absolute right-[-120px] top-1/2 h-[720px] w-[720px] -translate-y-1/2 opacity-[0.85]"
        viewBox="0 0 600 600"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Planet ring. */}
        <circle cx="300" cy="300" r="220" fill="none" stroke="#ffffff" strokeOpacity="0.14" strokeWidth="1" />
        {/* Inner subtle ring. */}
        <circle cx="300" cy="300" r="140" fill="none" stroke="#ffffff" strokeOpacity="0.09" strokeWidth="1" />
        {/* Tilted orbit — a wide ellipse rotated 24°. */}
        <ellipse
          cx="300"
          cy="300"
          rx="290"
          ry="120"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.28"
          strokeWidth="1.1"
          transform="rotate(-24 300 300)"
        />
        {/* Dashed second orbit — thinner, offset. */}
        <ellipse
          cx="300"
          cy="300"
          rx="260"
          ry="98"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.18"
          strokeWidth="1"
          strokeDasharray="2 7"
          transform="rotate(14 300 300)"
        />
        {/* Nucleus dot. */}
        <circle cx="300" cy="300" r="4" fill="#ffffff" fillOpacity="0.9" />
        {/* Satellite dot, parked on the tilted orbit at θ ≈ 32°. */}
        <g transform="rotate(-24 300 300)">
          <circle cx="552" cy="310" r="6" fill="#ffffff" fillOpacity="0.95" />
          <circle cx="552" cy="310" r="14" fill="none" stroke="#ffffff" strokeOpacity="0.3" strokeWidth="1" />
        </g>
      </svg>

      {/* Flowing drifting curves — three thin strokes crossing the
          composition at different angles. Kept very low opacity so they
          read as atmosphere, not pattern. */}
      <svg
        className="absolute inset-0 h-full w-full opacity-[0.22]"
        viewBox="0 0 600 900"
        preserveAspectRatio="xMidYMid slice"
        xmlns="http://www.w3.org/2000/svg"
      >
        <g fill="none" stroke="#ffffff" strokeWidth="1" strokeLinecap="round">
          <path d="M -20 180 C 120 120, 320 260, 620 160" />
          <path d="M -20 520 C 160 460, 340 600, 620 520" strokeOpacity="0.6" />
          <path d="M -20 800 C 180 740, 360 860, 620 760" strokeOpacity="0.4" />
        </g>
      </svg>

      {/* Film-grain overlay — a tiny repeating SVG noise pattern dropped
          over everything at very low opacity. Keeps the dark areas from
          going flat. */}
      <div
        className="absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 1 0'/></filter><rect width='120' height='120' filter='url(%23n)'/></svg>\")",
        }}
      />
    </div>
  );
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
