import { component$, Slot, useSignal, useVisibleTask$, $ } from '@builder.io/qwik';
import { type RequestHandler, useNavigate, Link } from '@builder.io/qwik-city';
import { clearAuth, getStoredUser, getMe } from '~/api';
import type { User } from '~/types';
import { ROLE_LABEL } from '~/types';

export const onGet: RequestHandler = async ({ cookie, redirect }) => {
  // SSR 端不强制校验，让前端检查 token
};

export default component$(() => {
  const nav = useNavigate();
  const user = useSignal<User | null>(null);
  const active = useSignal('list');

  useVisibleTask$(async () => {
    const stored = getStoredUser();
    if (!stored) {
      await nav('/');
      return;
    }
    user.value = stored;
    try {
      const res = await getMe();
      if (res.code === 200 && res.data) {
        user.value = res.data;
        localStorage.setItem('user', JSON.stringify(res.data));
      } else if (res.code === 401) {
        clearAuth();
        await nav('/');
      }
    } catch {
      // 忽略
    }
  });

  const logout = $(async () => {
    clearAuth();
    await nav('/');
  });

  const role = user.value?.role;

  const menus = [
    { key: 'list', label: '首检记录台账', roles: ['material_staff', 'quality_engineer', 'production_manager'] as const },
    { key: 'register', label: '首检记录登记', roles: ['material_staff'] as const },
    { key: 'verify', label: '过程核验', roles: ['quality_engineer'] as const },
    { key: 'review', label: '复核归档', roles: ['production_manager'] as const },
  ].filter((m) => !role || (m.roles as readonly string[]).includes(role));

  return (
    <div class="app-shell">
      <aside class="sidebar" style="position:relative;min-height:100vh;">
        <div class="logo">电子元器件工厂<br/>首检记录集中处理</div>
        <nav class="nav">
          {menus.map((m) => (
            <Link
              key={m.key}
              href={m.key === 'list' ? '/dashboard' : `/dashboard/${m.key}`}
              onClick$={() => (active.value = m.key)}
              class={{ 'nav-item': true, active: active.value === m.key }}
            >
              {m.label}
            </Link>
          ))}
        </nav>
        {user.value && (
          <div class="user-info">
            <div class="name">{user.value.real_name}</div>
            <div>{ROLE_LABEL[user.value.role]}</div>
            <div class="logout" onClick$={logout}>退出登录</div>
          </div>
        )}
      </aside>
      <div class="main">
        <div class="topbar">
          <div class="title">月底集中处理首检记录系统</div>
          <div class="actions">
            {user.value && (
              <span style="color:#6b7280;font-size:13px;">
                当前角色：<b style="color:#1f2937;">{ROLE_LABEL[user.value.role]}</b>
                {' | '}
                <span style="color:#1890ff;">{user.value.real_name}</span>
              </span>
            )}
            <button class="btn btn-sm" onClick$={logout}>切换账号</button>
          </div>
        </div>
        <div class="content">
          <Slot />
        </div>
      </div>
    </div>
  );
});
