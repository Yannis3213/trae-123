import { h } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import Router from 'preact-router';
import { useAuth } from './hooks/useAuth';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { CalibrationList } from './pages/CalibrationList';
import { CalibrationDetail } from './pages/CalibrationDetail';
import { MonthlyQueue } from './pages/MonthlyQueue';
import { StatsExport } from './pages/StatsExport';

function Redirect({ to }: { to: string }) {
  useEffect(() => {
    location.href = to;
  }, []);
  return null;
}

function AuthGuard({ children }: { children: preact.ComponentChildren }) {
  const { isLoggedIn } = useAuth();
  if (!isLoggedIn) return <Redirect to="/login" />;
  return <Layout>{children}</Layout>;
}

export function App() {
  const [currentUrl, setCurrentUrl] = useState(location.pathname + location.search);

  useEffect(() => {
    const handler = () => setCurrentUrl(location.pathname + location.search);
    window.addEventListener('popstate', handler);
    window.addEventListener('pushstate', handler);
    window.addEventListener('replacestate', handler);
    return () => {
      window.removeEventListener('popstate', handler);
      window.removeEventListener('pushstate', handler);
      window.removeEventListener('replacestate', handler);
    };
  }, []);

  const isLoginPage = currentUrl.startsWith('/login');

  if (isLoginPage) {
    return (
      <Router>
        {/* @ts-expect-error preact-router path prop */}
        <LoginPage path="/login" />
      </Router>
    );
  }

  return (
    <AuthGuard>
      <Router>
        {/* @ts-expect-error preact-router path prop */}
        <CalibrationList path="/" />
        {/* @ts-expect-error preact-router path prop */}
        <CalibrationDetail path="/calibration/:id" />
        {/* @ts-expect-error preact-router path prop */}
        <MonthlyQueue path="/queue" />
        {/* @ts-expect-error preact-router path prop */}
        <StatsExport path="/stats" />
      </Router>
    </AuthGuard>
  );
}
