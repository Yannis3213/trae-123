import { createSignal, createEffect, onCleanup, Switch, Match, Show } from 'solid-js';
import { getUser, clearAuth } from './lib/api.js';
import { parseHash, useNavigate, Navigate } from './lib/router.js';
import Header from './components/Header.jsx';
import Login from './pages/Login.jsx';
import ComplaintList from './pages/ComplaintList.jsx';
import ComplaintDetail from './pages/ComplaintDetail.jsx';
import BatchImport from './pages/BatchImport.jsx';
import BatchList from './pages/BatchList.jsx';
import AuditTrail from './pages/AuditTrail.jsx';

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
  const isLoggedIn = () => !!user();

  return (
    <div class="app-container">
      <Show when={isLoggedIn() && !isLoginPage()}>
        <Header user={user()} onLogout={handleLogout} />
      </Show>
      <main class={isLoggedIn() && !isLoginPage() ? 'main' : ''}>
        <Switch fallback={<Navigate href="/" />}>
          <Match when={path() === '/login'}>
            <Login onLogin={handleLoginSuccess} />
          </Match>
          <Match when={!isLoggedIn()}>
            <Navigate href="/login" />
          </Match>
          <Match when={path() === '/' || path() === ''}>
            <ComplaintList user={user()} />
          </Match>
          <Match when={path().startsWith('/complaint/')}>
            <ComplaintDetail user={user()} />
          </Match>
          <Match when={path() === '/batch/import'}>
            <BatchImport user={user()} />
          </Match>
          <Match when={path() === '/batch/list'}>
            <BatchList user={user()} />
          </Match>
          <Match when={path() === '/audit'}>
            <AuditTrail user={user()} />
          </Match>
        </Switch>
      </main>
    </div>
  );
}
