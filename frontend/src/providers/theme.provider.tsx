// Theme provider — persists light/dark in localStorage and toggles the
// .dark class on <html>. Single user, single device → localStorage is fine;
// nothing leaves 127.0.0.1.
import { createContext, useContext, useEffect, useState } from 'react';

type Theme = 'light' | 'dark';
type ThemeContextShape = { theme: Theme; toggle: () => void; set: (t: Theme) => void };

const KEY = 'vapt-theme';
const ThemeContext = createContext<ThemeContextShape | null>(null);

function readStored(): Theme {
  if (typeof window === 'undefined') return 'light';
  const v = window.localStorage.getItem(KEY);
  if (v === 'light' || v === 'dark') return v;
  // First visit: honour the OS preference so the app doesn't feel brittle on
  // a dark-mode machine. Still overridable by the toggle.
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<Theme>(readStored);

  useEffect(() => {
    const el = document.documentElement;
    el.classList.toggle('dark', theme === 'dark');
    el.style.colorScheme = theme;
    window.localStorage.setItem(KEY, theme);
  }, [theme]);

  return (
    <ThemeContext.Provider
      value={{ theme, toggle: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')), set: setTheme }}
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
