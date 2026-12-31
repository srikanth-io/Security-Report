// Theme provider — toggles the .dark class on <html>. Default follows the
// OS; an explicit choice is remembered on this device (localStorage), so the
// sign-in page has it too, and on the account (`ThemeSync`), so it follows the
// person to another browser.
import { createContext, useContext, useEffect, useLayoutEffect, useState } from 'react';

type Theme = 'light' | 'dark';
/** The colour palettes (styles/palettes.css); the first is the default. */
export const PALETTES = ['rose', 'sage', 'cream', 'sky', 'ocean', 'stone', 'lagoon', 'mist', 'slate', 'mono'] as const;
export type Palette = (typeof PALETTES)[number];
export type ThemeChoice = Theme | 'system';
type ThemeContextShape = {
  theme: Theme;
  choice: ThemeChoice;
  toggle: () => void;
  set: (t: ThemeChoice) => void;
  palette: Palette;
  setPalette: (p: Palette) => void;
};

const KEY = 'security-report-theme';
/** Kept in this browser only, not on the account. */
const PALETTE_KEY = 'security-report-palette';
const ThemeContext = createContext<ThemeContextShape | null>(null);

const systemTheme = (): Theme =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';

function readStored(): ThemeChoice {
  // Default to light; the user picks dark (or system) themselves from the
  // profile menu. Prior pick is remembered in localStorage.
  if (typeof window === 'undefined') return 'light';
  const v = window.localStorage.getItem(KEY);
  return v === 'light' || v === 'dark' || v === 'system' ? v : 'light';
}

const readPalette = (): Palette => {
  const v = window.localStorage.getItem(PALETTE_KEY);
  return PALETTES.find((p) => p === v) ?? PALETTES[0];
};

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [choice, setChoice] = useState<ThemeChoice>(readStored);
  const [system, setSystem] = useState<Theme>(systemTheme);
  const [palette, setPalette] = useState<Palette>(readPalette);
  const theme = choice === 'system' ? system : choice;

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const on = () => setSystem(mq.matches ? 'dark' : 'light');
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  useEffect(() => {
    const el = document.documentElement;
    el.classList.toggle('dark', theme === 'dark');
    el.style.colorScheme = theme;
    window.localStorage.setItem(KEY, choice);
  }, [theme, choice]);

  // Before the first paint, so the page never shows another palette first.
  useLayoutEffect(() => {
    document.documentElement.dataset.palette = palette;
    window.localStorage.setItem(PALETTE_KEY, palette);
  }, [palette]);

  return (
    <ThemeContext.Provider
      value={{ theme, choice, toggle: () => setChoice(theme === 'dark' ? 'light' : 'dark'), set: setChoice, palette, setPalette }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
