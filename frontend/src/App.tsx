import { Navigate, Route, Routes } from 'react-router-dom';
import { useSession } from './providers/session.provider';
import { LoginPage } from './pages/login.page';
import { FirstRunPage } from './pages/first-run.page';
import { ForgotPasswordPage } from './pages/forgot-password.page';
import { TermsPage, PrivacyPage } from './pages/legal.page';
import { PageLoader } from './components/math-loader';
import { AppShell } from './components/app-shell';
import { DashboardPage } from './pages/dashboard.page';
import { LibraryPage } from './pages/library.page';
import { ChecklistsPage } from './pages/checklists.page';
import { SettingsPage } from './pages/settings.page';
import { ClientsPage } from './pages/clients.page';
import { ClientDetailPage } from './pages/client-detail.page';
import { EngagementsPage } from './pages/engagements.page';
import { NewEngagementPage } from './pages/new-engagement.page';
import { EngagementDetailPage } from './pages/engagement-detail.page';
import { SearchPage } from './pages/search.page';
import { FindingEditorPage } from './pages/finding-editor.page';

export function App() {
  const { state } = useSession();

  if (state.status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <PageLoader />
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
        <Route path="/signup" element={<FirstRunPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        {/* Keep the historical URL working for anyone with a bookmark. */}
        <Route path="/first-run" element={<Navigate to="/signup" replace />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={<Navigate to="/" replace />} />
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
      </Route>
    </Routes>
  );
}
