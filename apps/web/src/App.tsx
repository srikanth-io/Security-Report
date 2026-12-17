import { Navigate, Route, Routes } from 'react-router-dom';
import { useSession } from './providers/session.provider';
import { LoginPage } from './pages/login.page';
import { FirstRunPage } from './pages/first-run.page';
import { AppShell } from './components/app-shell';
import { DashboardPage } from './pages/dashboard.page';
import { PlaceholderPage } from './pages/placeholder.page';

export function App() {
  const { state } = useSession();

  if (state.status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center text-muted-foreground">
        Loading…
      </div>
    );
  }

  if (state.status === 'first-run') {
    return (
      <Routes>
        <Route path="*" element={<FirstRunPage />} />
      </Routes>
    );
  }

  if (state.status === 'anon') {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route element={<AppShell />}>
        <Route index element={<DashboardPage />} />
        <Route path="clients" element={<PlaceholderPage title="Clients" />} />
        <Route path="engagements" element={<PlaceholderPage title="Engagements" />} />
        <Route path="engagements/new" element={<PlaceholderPage title="New engagement" />} />
        <Route path="engagements/:id/*" element={<PlaceholderPage title="Engagement" />} />
        <Route path="library" element={<PlaceholderPage title="Library" />} />
        <Route path="settings" element={<PlaceholderPage title="Settings" />} />
      </Route>
    </Routes>
  );
}
