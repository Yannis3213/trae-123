import { component$ } from '@builder.io/qwik';
import { useAuth, doLogout, roleName } from '../utils/auth';

export const Header = component$(() => {
  const auth = useAuth();

  return (
    <header class="header">
      <div class="header-left">
        <div class="header-logo">充</div>
        <span class="header-title">新能源汽车充电站 · 备件领用单系统</span>
      </div>
      <div class="header-right">
        {auth.user.value && (
          <>
            <div class="header-user">
              <strong>{auth.user.value.name}</strong>
              <span class="header-role">{roleName(auth.user.value.role)}</span>
            </div>
            <button class="header-logout" onClick$={doLogout}>
              退出登录
            </button>
          </>
        )}
      </div>
    </header>
  );
});
