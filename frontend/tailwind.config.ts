import type { Config } from 'tailwindcss';
import animate from 'tailwindcss-animate';

// Tokens mirror security-report-ui.html (v2, matte black). The shadcn colour
// names are kept so primitives stay conventional; each maps onto one of the
// reference tokens declared in src/styles/globals.css. The PDF renderer in
// The report package (backend repo) keeps its own print palette.
const c = (v: string) => `rgb(var(${v}) / <alpha-value>)`;

export default {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // One inner padding for every card (globals.css --card-pad).
      spacing: { card: 'var(--card-pad)' },
      colors: {
        background: c('--bg'),
        foreground: c('--fg'),
        card: { DEFAULT: c('--card'), foreground: c('--fg') },
        popover: { DEFAULT: c('--card'), foreground: c('--fg') },
        surface: c('--card'),
        muted: { DEFAULT: c('--muted'), foreground: c('--mfg') },
        secondary: { DEFAULT: c('--muted'), foreground: c('--fg') },
        accent: { DEFAULT: c('--acc'), foreground: c('--pfg') },
        primary: { DEFAULT: c('--pri'), foreground: c('--pfg') },
        destructive: { DEFAULT: c('--dest'), foreground: c('--pfg') },
        border: c('--bd'),
        input: c('--fill'),
        th: c('--th'),
        ring: c('--ring'),
        panel: { DEFAULT: c('--panel'), foreground: c('--panel-fg') },
        tertiary: c('--ter'),
        field: c('--field'),
        hover: c('--hover'),
        raised: { DEFAULT: c('--raised'), hover: c('--raised-hover') },
        'sev-critical': c('--c-crit'),
        'sev-high': c('--c-high'),
        'sev-medium': c('--c-med'),
        'sev-low': c('--c-low'),
        'sev-info': c('--mfg'),
        'state-ok': c('--c-ok'),
        'state-reopen': c('--c-pur'),
      },
      // Semi-rounded, never pill. badge 9 · button/nav 10 · input 12 ·
      // alert/tile 14 · navbar 16 · card/dialog 18 · hero card 22.
      borderRadius: {
        // Every corner is a squircle (globals.css sets corner-shape where the
        // browser supports it and raises --sq so the curve keeps its size).
        sm: 'calc(9px * var(--sq))',
        md: 'calc(10px * var(--sq))',
        lg: 'calc(12px * var(--sq))',
        xl: 'calc(14px * var(--sq))',
        nav: 'calc(16px * var(--sq))',
        '2xl': 'calc(18px * var(--sq))',
        '3xl': 'calc(22px * var(--sq))',
      },
      boxShadow: {
        card: 'var(--shadow)',
        btn: 'var(--shadow-btn)',
        sm: 'var(--shadow-btn)',
        md: 'var(--shadow)',
        lg: 'var(--shadow-float)',
        pop: 'var(--shadow-float)',
        menu: 'var(--shadow-float)',
        dialog: 'var(--shadow-float)',
        snack: 'var(--shadow-float)',
      },
      opacity: { 13: '0.13' },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      maxWidth: { page: '1200px' },
      // Every hover change eases at one pace (motion.css).
      transitionDuration: { DEFAULT: 'var(--dur-hover)' },
      transitionTimingFunction: { DEFAULT: 'var(--ease-smooth)', fluid: 'var(--ease-fluid)' },
    },
  },
  plugins: [animate],
} satisfies Config;
