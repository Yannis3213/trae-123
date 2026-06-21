import { Component, createEffect, createSignal, Show } from 'solid-js';
import { authStore } from './store';
import { ROLE_LABEL } from './api';

export const [path, setPath] = createSignal(window.location.pathname + window.location.search);

window.addEventListener('popstate', () => setPath(window.location.pathname + window.location.search));

export function navigate(to: string) {
  window.history.pushState({}, '', to);
  setPath(to);
}

export const Link: Component<{ href: string; class?: string; onClick?: () => void; children: any }> = (props) => {
  return (
    <a
      href={props.href}
      class={props.class}
      onClick={(e) => {
        e.preventDefault();
        if (props.onClick) props.onClick();
        navigate(props.href);
      }}
    >
      {props.children}
    </a>
  );
};

export const useNavigate = () => navigate;

export const A = Link;

export const Navigate: Component<{ href: string }> = (props) => {
  createEffect(() => navigate(props.href));
  return null as any;
};

export const useParams = (): Record<string, string> => {
  const p = path();
  const parts = p.split('?')[0].split('/').filter(Boolean);
  if (parts.length >= 2 && parts[0] === 'plans' && parts[1] !== 'create') {
    return { id: parts[1] };
  }
  return {};
};

const App: Component<{ children: any }> = (props) => {
  const user = authStore.user();
  const handleLogout = () => {
    authStore.clearAuth();
    navigate('/login');
  };
  return (
    <Show when={user}>
      <div class="layout">
        <header class="header">
          <h1>🦷 口腔连锁门诊 · 历史记录追溯治疗计划单系统</h1>
          <div class="user-info">
            <span>{user!.store}</span>
            <span>{user!.name}</span>
            <span class="role">{ROLE_LABEL[user!.role]}</span>
            <button class="logout" onClick={handleLogout}>退出登录</button>
          </div>
        </header>
        <main class="main">
          {props.children}
        </main>
      </div>
    </Show>
  );
};

export default App;
