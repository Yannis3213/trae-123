import { component$ } from '@builder.io/qwik';
import { Link, useLocation, routeLoader$, Cookie } from '@builder.io/qwik-city';
import { ROLE_LABELS, User } from '~/types';

export const useAuthUser = routeLoader$(({ cookie }) => {
  const userStr = cookie.get('auth_user');
  if (!userStr) return null;
  try {
    return JSON.parse(userStr.value) as User;
  } catch {
    return null;
  }
});

export function getAuthUser(cookie: Cookie): User | null {
  const userStr = cookie.get('auth_user');
  if (!userStr) return null;
  try {
    return JSON.parse(userStr.value) as User;
  } catch {
    return null;
  }
}

export function getAuthToken(cookie: Cookie): string | null {
  const t = cookie.get('auth_token');
  return t ? t.value : null;
}

export default component$(() => {
  const loc = useLocation();
  const user = useAuthUser();
  const isActive = (path: string) => loc.url.pathname.startsWith(path);

  const onLogout$ = async () => {
    document.cookie = 'auth_token=; path=/; max-age=0';
    document.cookie = 'auth_user=; path=/; max-age=0';
    window.location.href = '/login';
  };

  return (
    <div>
      <div style={{ background: '#001529', padding: '0 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '32px' }}>
          <div style={{ color: '#fff', fontSize: '18px', fontWeight: 600, padding: '16px 0' }}>
            🏠 长租公寓退租管理系统
          </div>
          <nav style={{ display: 'flex', gap: '4px' }}>
            <Link href="/applications" style={{
              padding: '16px 20px',
              color: isActive('/applications') ? '#fff' : 'rgba(255,255,255,0.65)',
              background: isActive('/applications') ? '#1890ff' : 'transparent',
              display: 'inline-block',
            }}>
              退租申请
            </Link>
            <Link href="/applications/new" style={{
              padding: '16px 20px',
              color: isActive('/applications/new') ? '#fff' : 'rgba(255,255,255,0.65)',
              background: isActive('/applications/new') ? '#1890ff' : 'transparent',
              display: 'inline-block',
            }}>
              新建申请
            </Link>
            <Link href="/batch" style={{
              padding: '16px 20px',
              color: isActive('/batch') ? '#fff' : 'rgba(255,255,255,0.65)',
              background: isActive('/batch') ? '#1890ff' : 'transparent',
              display: 'inline-block',
            }}>
              批次台账
            </Link>
            <Link href="/logs" style={{
              padding: '16px 20px',
              color: isActive('/logs') ? '#fff' : 'rgba(255,255,255,0.65)',
              background: isActive('/logs') ? '#1890ff' : 'transparent',
              display: 'inline-block',
            }}>
              操作记录
            </Link>
          </nav>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', color: '#fff' }}>
          <span>
            {user.value?.realName}
            <span style={{ marginLeft: '8px', padding: '2px 8px', background: '#1890ff', borderRadius: '4px', fontSize: '12px' }}>
              {user.value ? ROLE_LABELS[user.value.role] : ''}
            </span>
          </span>
          <button onClick$={onLogout$} class="btn btn-sm" style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.3)', background: 'transparent' }}>
            退出登录
          </button>
        </div>
      </div>
    </div>
  );
});
