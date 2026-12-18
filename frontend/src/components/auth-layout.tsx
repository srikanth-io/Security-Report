import * as React from 'react';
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
        <div className="relative m-4 flex h-[calc(100vh-2rem)] flex-col justify-between overflow-hidden rounded-[20px] bg-panel text-white">
          <BrandIllustration />

          {/* Top: a single scan-reticle tag in mono. */}
          <div className="relative flex items-center gap-2 px-[52px] pt-12 font-mono text-[11px] uppercase tracking-[0.18em] opacity-60">
            <span className="h-px w-6 bg-white/50" />
            <span>{t.kicker}</span>
          </div>

          {/* Middle: tagline + numbered value points. */}
          <div className="relative flex max-w-[480px] flex-col gap-10 px-[52px]">
            <h2 className="font-display text-[44px] font-bold leading-[1.02] tracking-[-0.03em]">
              {t.tagline}
            </h2>
            <ol className="flex flex-col gap-5">
              {t.points.map((p, i) => (
                <li key={p.title} className="grid grid-cols-[auto_1fr] items-start gap-x-4">
                  <span className="flex min-w-[42px] items-center gap-2 pt-1 font-mono text-[11px] tracking-[0.1em] opacity-60">
                    <span className="h-px w-3 bg-white/50" />
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <div>
                    <div className="font-semibold leading-tight">{p.title}</div>
                    <div className="mt-1 text-[13px] leading-snug opacity-75">{p.body}</div>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* Bottom: footer label. */}
          <div className="relative flex items-center gap-2 px-[52px] pb-12 font-mono text-[11px] uppercase tracking-[0.18em] opacity-60">
            <span className="h-px w-6 bg-white/50" />
            <span>{t.footer}</span>
          </div>
        </div>
      </aside>
    </main>
  );
}

/**
 * Decorative background for the brand panel.
 *
 * Replaces the earlier dense "math motifs" layer with a calmer, more
 * on-brand composition: a soft diagonal wash, a measured line grid
 * (reads as graph paper / a scan window), a scan-reticle in the top-
 * right corner, corner brackets around the whole card, and an abstract
 * report-stack illustration in the bottom-right that represents what
 * the app actually produces (three overlapping report pages, each with
 * a row of five severity ticks in matte-white).
 *
 * Everything is white at low opacity — no colour, no brand hue
 * (CLAUDE.md §16). aria-hidden; screen readers skip it.
 */
function BrandIllustration() {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      {/* Diagonal wash — depth without pattern. */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(135deg, rgba(255,255,255,0.10) 0%, transparent 42%),' +
            ' radial-gradient(circle at 85% 10%, rgba(255,255,255,0.08), transparent 55%),' +
            ' radial-gradient(circle at 10% 95%, rgba(255,255,255,0.05), transparent 55%)',
        }}
      />

      {/* Measured line grid — reads as graph paper. */}
      <svg className="absolute inset-0 h-full w-full opacity-[0.07]" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="auth-grid" x="0" y="0" width="56" height="56" patternUnits="userSpaceOnUse">
            <path d="M 56 0 L 0 0 0 56" fill="none" stroke="#ffffff" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#auth-grid)" />
      </svg>

      {/* Scan reticle in the top-right. */}
      <svg
        className="absolute right-10 top-10 h-[180px] w-[180px] opacity-[0.18]"
        viewBox="0 0 180 180"
        xmlns="http://www.w3.org/2000/svg"
      >
        <g fill="none" stroke="#ffffff" strokeWidth="1">
          <circle cx="90" cy="90" r="40" />
          <circle cx="90" cy="90" r="72" strokeDasharray="2 6" />
          <line x1="0" y1="90" x2="38" y2="90" />
          <line x1="142" y1="90" x2="180" y2="90" />
          <line x1="90" y1="0" x2="90" y2="38" />
          <line x1="90" y1="142" x2="90" y2="180" />
        </g>
      </svg>

      {/* Corner brackets framing the panel — subtle scan-window cue. */}
      <span className="pointer-events-none absolute left-6 top-6 h-7 w-7 border-l border-t border-white/30" />
      <span className="pointer-events-none absolute right-6 top-6 h-7 w-7 border-r border-t border-white/30" />
      <span className="pointer-events-none absolute bottom-6 left-6 h-7 w-7 border-b border-l border-white/30" />
      <span className="pointer-events-none absolute bottom-6 right-6 h-7 w-7 border-b border-r border-white/30" />

      {/* Report-stack illustration anchor (bottom-right). Three overlapping
          pages, each carrying a row of five severity ticks that stand in
          for the report's severity summary strip. */}
      <ReportStack className="absolute bottom-10 right-8 h-[260px] w-[300px] opacity-[0.35]" />
    </div>
  );
}

function ReportStack({ className }: { className?: string }) {
  // Five ticks stand in for crit/high/med/low/info — all white here so
  // the illustration does not introduce colour (severity colour lives
  // inside the real app badges, not on the marketing panel).
  const ticks = [0, 1, 2, 3, 4];
  const page = (dx: number, dy: number, rotate: number, opacity: number) => (
    <g transform={`translate(${dx} ${dy}) rotate(${rotate} 130 160)`} opacity={opacity}>
      <rect x="0" y="0" width="260" height="320" rx="10" fill="rgba(255,255,255,0.03)" stroke="#ffffff" strokeWidth="1" />
      {/* Header strip. */}
      <rect x="20" y="24" width="90" height="8" rx="2" fill="#ffffff" opacity="0.55" />
      <rect x="20" y="40" width="40" height="5" rx="2" fill="#ffffff" opacity="0.25" />
      {/* Severity row. */}
      <g transform="translate(20 70)">
        {ticks.map((i) => (
          <rect key={i} x={i * 22} y="0" width="16" height="16" rx="3" fill="none" stroke="#ffffff" strokeOpacity="0.6" />
        ))}
      </g>
      {/* Content lines. */}
      {[108, 128, 148, 168, 196, 216].map((y, i) => (
        <rect
          key={y}
          x="20"
          y={y}
          width={i === 4 ? 180 : 220}
          height="4"
          rx="2"
          fill="#ffffff"
          opacity={i === 5 ? 0.15 : 0.25}
        />
      ))}
      {/* Mini chart. */}
      <polyline
        points="20,270 55,255 90,262 125,240 160,248 195,232 230,238"
        fill="none"
        stroke="#ffffff"
        strokeWidth="1.2"
        strokeOpacity="0.6"
      />
      {/* Footer page tag. */}
      <rect x="20" y="286" width="30" height="5" rx="2" fill="#ffffff" opacity="0.3" />
    </g>
  );
  return (
    <svg className={className} viewBox="0 0 400 360" xmlns="http://www.w3.org/2000/svg">
      {page(90, 32, -6, 0.3)}
      {page(70, 16, -2, 0.55)}
      {page(60, 0, 2, 1)}
    </svg>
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
