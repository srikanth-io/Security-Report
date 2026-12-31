// Theme provider — toggles the .dark class on <html>. Default follows the
// OS; an explicit choice is remembered on this device (localStorage), so the
// sign-in page has it too, and on the account (`ThemeSync`), so it follows the
// person to another browser.
import { createContext, useContext, useEffect, useState } from 'react';

type Theme = 'light' | 'dark';
export type ThemeChoice = Theme | 'system';
type ThemeContextShape = {
  theme: Theme;
  choice: ThemeChoice;
  toggle: () => void;
  set: (t: ThemeChoice) => void;
};

const KEY = 'security-report-theme';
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

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [choice, setChoice] = useState<ThemeChoice>(readStored);
  const [system, setSystem] = useState<Theme>(systemTheme);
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

  // Left behind by the removed palette switch.
  useEffect(() => window.localStorage.removeItem('security-report-palette'), []);

  return (
    <ThemeContext.Provider
      value={{ theme, choice, toggle: () => setChoice(theme === 'dark' ? 'light' : 'dark'), set: setChoice }}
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
