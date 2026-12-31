import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useSession } from './providers/session.provider';
import { LoginPage } from './pages/login.page';
import { PageLoader } from './components/math-loader';
import { AppShell } from './components/app-shell';
import { NotFoundPage } from './pages/not-found.page';
import { ErrorState } from './components/page';
import { ui } from '@security-report/content';
import { registerScreen } from './lib/page-transition';

/** A screen that is downloaded the first time it is opened. */
const loaders: Array<() => Promise<unknown>> = [];
const screen = <K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K, path?: RegExp) => {
  let ready: ComponentType | undefined;
  const get = () => load().then((m) => ({ default: (ready = m[name]) }));
  loaders.push(get);
  if (path) registerScreen(path, get);
  const Lazy = lazy(get) as unknown as ComponentType;
  // A lazy component always shows the loader once, even when its file is here:
  // a screen that is already loaded is drawn directly.
  return function Screen() {
    const [View] = useState(() => ({ Screen: ready ?? Lazy }));
    return <View.Screen />;
  };
};

/** Once signed in and idle, the other screens are fetched one by one, so moving
 *  to one glides straight to it instead of passing through a loader. */
function usePreloadScreens(on: boolean) {
  useEffect(() => {
    if (!on) return;
    let stop = false;
    const timer = window.setTimeout(async () => {
      for (const load of loaders) {
        if (stop) return;
        await load().catch(() => undefined); // offline: it is fetched when opened
      }
    }, 1200);
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, [on]);
}

const DashboardPage = screen(() => import('./pages/dashboard.page'), 'DashboardPage', /^\/$/);
const FirstRunPage = screen(() => import('./pages/first-run.page'), 'FirstRunPage');
const ForgotPasswordPage = screen(() => import('./pages/forgot-password.page'), 'ForgotPasswordPage');
const LibraryPage = screen(() => import('./pages/library.page'), 'LibraryPage', /^\/library/);
const ChecklistsPage = screen(() => import('./pages/checklists.page'), 'ChecklistsPage', /^\/checklists/);
const SettingsPage = screen(() => import('./pages/settings.page'), 'SettingsPage', /^\/settings/);
const ClientsPage = screen(() => import('./pages/clients.page'), 'ClientsPage', /^\/clients$/);
const ClientDetailPage = screen(() => import('./pages/client-detail.page'), 'ClientDetailPage', /^\/clients\/./);
const EngagementsPage = screen(() => import('./pages/engagements.page'), 'EngagementsPage', /^\/engagements$/);
const NewEngagementPage = screen(() => import('./pages/new-engagement.page'), 'NewEngagementPage', /^\/engagements\/new$/);
const EngagementDetailPage = screen(() => import('./pages/engagement-detail.page'), 'EngagementDetailPage', /^\/engagements\/(?!new$)[^/]+$/);
const SearchPage = screen(() => import('./pages/search.page'), 'SearchPage', /^\/search/);
const FindingEditorPage = screen(() => import('./pages/finding-editor.page'), 'FindingEditorPage', /\/findings\//);
const TermsPage = screen(() => import('./pages/legal.page'), 'TermsPage');
const PrivacyPage = screen(() => import('./pages/legal.page'), 'PrivacyPage');
const SignUpPage = screen(() => import('./pages/sign-up.page'), 'SignUpPage');
const JoinPage = screen(() => import('./pages/join.page'), 'JoinPage');

const fullPage = (
  <div className="flex min-h-screen items-center justify-center">
    <PageLoader />
  </div>
);

export function App() {
  return (
    <Suspense fallback={fullPage}>
      <Screens />
    </Suspense>
  );
}

function Screens() {
  const { state, refresh } = useSession();
  usePreloadScreens(state.status === 'authed');

  if (state.status === 'loading') {
    return fullPage;
  }

  if (state.status === 'unreachable') {
    return (
      <div className="mx-auto flex min-h-screen max-w-[480px] items-center px-4">
        <ErrorState message={ui.common.state.apiDown} onRetry={() => void refresh()} />
      </div>
    );
  }

  if (state.status === 'first-run') {
    return (
      <Routes>
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="*" element={<FirstRunPage />} />
      </Routes>
    );
  }

  if (state.status === 'anon') {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignUpPage />} />
        <Route path="/join" element={<JoinPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route path="/signup" element={<Navigate to="/" replace />} />
      <Route path="/join" element={<JoinPage />} />
      <Route element={<AppShell />}>
        <Route index element={<DashboardPage />} />
        <Route path="clients" element={<ClientsPage />} />
        <Route path="clients/:id" element={<ClientDetailPage />} />
        <Route path="engagements" element={<EngagementsPage />} />
        <Route path="engagements/new" element={<NewEngagementPage />} />
        <Route path="engagements/:engagementId/rounds/:roundId/findings/:findingId" element={<FindingEditorPage />} />
        <Route path="engagements/:id" element={<EngagementDetailPage />} />
        <Route path="engagements/:id/*" element={<EngagementDetailPage />} />
        <Route path="library" element={<LibraryPage />} />
        <Route path="checklists" element={<ChecklistsPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="settings/:section" element={<SettingsPage />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
