import { component$, useStore, useVisibleTask$, $ } from '@builder.io/qwik';
import { useNavigate, useLocation } from '@builder.io/qwik-city';
import { authApi, type User } from '~/api';

interface AppState {
  user: User | null;
  loading: boolean;
}

export default component$(() => {
  const nav = useNavigate();
  const loc = useLocation();
  const state = useStore<AppState>({
    user: null,
    loading: true,
  });

  useVisibleTask$(async () => {
    try {
      const user = await authApi.me();
      state.user = user;
    } catch {
      state.user = null;
    } finally {
      state.loading = false;
    }
  });

  const handleLogout = $(async () => {
    try {
      await authApi.logout();
    } catch {}
    state.user = null;
    nav('/login');
  });

  if (state.loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh' }}>
        <div class="spin"></div>
      </div>
    );
  }

  const isLoginPage = loc.url.pathname === '/login' || loc.url.pathname.startsWith('/login');

  if (!state.user && !isLoginPage) {
    nav('/login');
    return null;
  }

  if (isLoginPage) {
    return (
      <div>
        <slot />
      </div>
    );
  }

  return (
    <div>
      <header class="header">
        <div class="header-logo">外贸公司订舱申请系统</div>
        <div class="header-user">
          <span>
            {state.user?.first_name}{state.user?.last_name}（{state.user?.role_display}）
          </span>
          <button class="btn btn-sm" onClick$={handleLogout}>退出</button>
        </div>
      </header>
      <main class="container">
        <slot />
      </main>
    </div>
  );
});
