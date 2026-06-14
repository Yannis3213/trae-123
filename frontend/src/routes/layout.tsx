import { component$, Slot, useSignal, useTask$ } from '@builder.io/qwik';
import { useNavigate, useLocation } from '@builder.io/qwik-city';
import { authApi } from '~/services/api';
import { RoleLabels, type User } from '~/types';

export default component$(() => {
  const nav = useNavigate();
  const location = useLocation();
  const currentUser = useSignal<User | null>(null);
  const isLoading = useSignal(true);

  useTask$(async () => {
    if (location.url.pathname === '/login') {
      isLoading.value = false;
      return;
    }

    const token = authApi.getToken();
    if (!token) {
      nav('/login');
      return;
    }

    try {
      const user = authApi.getUser();
      if (user) {
        currentUser.value = user;
      } else {
        const me = await authApi.getMe();
        currentUser.value = me;
        authApi.setUser(me);
      }
    } catch {
      authApi.logout();
      nav('/login');
    } finally {
      isLoading.value = false;
    }
  });

  const handleLogout = () => {
    authApi.logout();
    nav('/login');
  };

  if (isLoading.value && location.url.pathname !== '/login') {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh' }}>
        <div>加载中...</div>
      </div>
    );
  }

  if (location.url.pathname === '/login') {
    return <Slot />;
  }

  return (
    <div>
      <header class="page-header">
        <div class="container flex justify-between items-center">
          <div>
            <h1>❄️ 冷链物流仓 - 月底集中处理冷链出库单系统</h1>
            <div class="subtitle">出库复核 · 装车交接 · 签收回写</div>
          </div>
          <div class="flex items-center gap-4">
            {currentUser.value && (
              <div class="role-switcher">
                <span style={{ fontSize: '13px', opacity: 0.9 }}>
                  当前角色：<strong>{RoleLabels[currentUser.value.role]}</strong>
                </span>
                <span style={{ fontSize: '13px', opacity: 0.9 }}>
                  （{currentUser.value.full_name}）
                </span>
              </div>
            )}
            <button class="btn btn-default btn-sm" onClick$={handleLogout}>
              退出登录
            </button>
          </div>
        </div>
      </header>
      <main class="container">
        <Slot />
      </main>
    </div>
  );
});
