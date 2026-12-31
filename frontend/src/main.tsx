import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import { SessionProvider } from './providers/session.provider';
import { ToastProvider } from './providers/toast.provider';
import { ThemeProvider } from './providers/theme.provider';
import { ThemeSync } from './providers/theme-sync';
import { SmoothScroll } from './lib/smooth-scroll';
import { installPress } from './lib/press';
import { PageTransition } from './lib/page-transition';
import { ApiLoadingOverlay } from './components/api-loading-overlay';
// Fonts are self-hosted so the app works offline and never leaves 127.0.0.1.
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/600.css';
import '@fontsource/space-grotesk/700.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import './styles/palette.css';
import './styles/globals.css';
import './styles/motion.css';
import './styles/art.css';

installPress();

const query = new QueryClient({
  defaultOptions: {
    queries: { retry: false, refetchOnWindowFocus: false, staleTime: 15_000 },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <QueryClientProvider client={query}>
        <BrowserRouter>
          <ToastProvider>
            <SessionProvider>
              <ThemeSync />
              <PageTransition>
                <SmoothScroll />
                <App />
              </PageTransition>
              <ApiLoadingOverlay />
            </SessionProvider>
          </ToastProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </ThemeProvider>
  </StrictMode>,
);
