import { render } from 'solid-js/web';
import { Component, Show, createMemo } from 'solid-js';
import App, { path, navigate, useParams } from './router';
import Login from './pages/Login';
import PlanList from './pages/PlanList';
import PlanDetail from './pages/PlanDetail';
import CreatePlan from './pages/CreatePlan';
import './styles.css';
import { authStore } from './store';
import { api } from './api';

const Protected: Component<{ children: any }> = (props) => {
  return (
    <Show when={authStore.user()} fallback={<LoginRedirect />}>
      <App>{props.children}</App>
    </Show>
  );
};

const LoginRedirect: Component = () => {
  navigate('/login');
  return null as any;
};

const matchRoute = (): Component => {
  const p = path().split('?')[0];
  if (p === '/login') return Login as any;
  if (!authStore.user()) return Login as any;
  if (p === '/' || p === '') return (() => <Protected><PlanList /></Protected>) as any;
  if (p === '/plans') return (() => <Protected><PlanList /></Protected>) as any;
  if (p === '/plans/create') return (() => <Protected><CreatePlan /></Protected>) as any;
  const m = p.match(/^\/plans\/(\d+)$/);
  if (m) return (() => <Protected><PlanDetail /></Protected>) as any;
  return (() => <Protected><PlanList /></Protected>) as any;
};

const Router: Component = () => {
  const Route = createMemo(() => matchRoute());
  return <Route />;
};

async function bootstrap() {
  if (authStore.token()) {
    try {
      const me = await api.me();
      authStore.setUser(me);
    } catch {
      authStore.clearAuth();
    }
  }
  render(() => <Router />, document.getElementById('root') as HTMLElement);
}

bootstrap();
