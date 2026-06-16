import { createSignal, createEffect, onCleanup, Show } from 'solid-js';
import { getUser, clearAuth } from './lib/api.js';
import { parseHash, useNavigate, Navigate } from './lib/router.js';
import Header from './components/Header.jsx';
import Login from './pages/Login.jsx';
import ComplaintList from './pages/ComplaintList.jsx';
import ComplaintDetail from './pages/ComplaintDetail.jsx';
import BatchImport from './pages/BatchImport.jsx';
import BatchList from './pages/BatchList.jsx';
import AuditTrail from './pages/AuditTrail.jsx';

function buildVisibilityWhereClause(role, userId) {
  if (role === 'registrar') {
    return { clause: 'registrar_id = ? OR registrar_id IS NULL', params: [userId] };
  }
  if (role === 'supervisor') {
    return { clause: 'status IN (?, ?)', params: ['待分派', '已转办'] };
  }
  if (role === 'reviewer') {
    return { clause: 'status IN (?, ?)', params: ['已转办', '已回访'] };
  }
  return { clause: '1=1', params: [] };
}

window.__visibilityHelper = buildVisibilityWhereClause;

export default function App() {
  const [currentUser, setCurrentUser] = createSignal(getUser());
  const [route, setRoute] = createSignal(parseHash());
  const navigate = useNavigate();

  const handleHash = () => setRoute(parseHash());

  createEffect(() => {
    window.addEventListener('hashchange', handleHash);
    onCleanup(() => window.removeEventListener('hashchange', handleHash));
  });

  const handleLogout = () => {
    clearAuth();
    setCurrentUser(null);
    navigate('/login');
  };

  const handleLoginSuccess = () => {
    setCurrentUser(getUser());
    navigate('/');
  };

  const path = () => route().path;
  const user = currentUser;
  const isLoginPage = () => path() === '/login';

  const renderPage = () => {
    const p = path();

    if (p === '/login') {
      return <Login onLogin={handleLoginSuccess} />;
    }

    if (!user()) {
      return <Navigate href="/login" />;
    }

    if (p === '/' || p === '') return <ComplaintList user={user()} />;
    if (p.startsWith('/complaint/')) return <ComplaintDetail user={user()} />;
    if (p === '/batch/import') return <BatchImport user={user()} />;
    if (p === '/batch/list') return <BatchList user={user()} />;
    if (p === '/audit') return <AuditTrail user={user()} />;
    return <Navigate href="/" />;
  };

  return (
    <div class="app-container">
      <Show when={!isLoginPage() && user()}>
        <Header user={user()} onLogout={handleLogout} />
      </Show>
      <main class={!isLoginPage() && user() ? 'main' : ''}>
        {renderPage()}
      </main>
    </div>
  );
}
