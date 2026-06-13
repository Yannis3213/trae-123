import { component$, Slot, useContext, $, useTask$, useSignal } from '@builder.io/qwik';
import { useNavigate } from '@builder.io/qwik-city';
import { AppContext } from '~/routes/layout';
import { setToken, setUser, getUser, getToken, clearAuth } from '~/api';

const ROLE_SWITCH_MAP: Record<string, { username: string; role: string; name: string }> = {
  registrar: { username: 'registrar', role: 'registrar', name: '张登记' },
  auditor: { username: 'auditor', role: 'auditor', name: '李审核' },
  reviewer: { username: 'reviewer', role: 'reviewer', name: '王复核' },
};

const MOCK_TOKENS: Record<string, string> = {
  registrar: 'mock-registrar-token-123',
  auditor: 'mock-auditor-token-456',
  reviewer: 'mock-reviewer-token-789',
};

export default component$(() => {
  const app = useContext(AppContext);
  const nav = useNavigate();
  const mounted = useSignal(false);

  useTask$(() => {
    mounted.value = true;
    if (typeof window !== 'undefined') {
      const existing = getUser();
      if (!existing) {
        // SSR后若 localStorage 被清，但 cookie 有token，会被后端401重定向
        const t = getToken();
        if (!t) {
          // 兜底：如果路由不是 /，就跳 /
          if (!location.pathname.startsWith('/?') && location.pathname !== '/') {
            // 让具体路由的守卫处理
          }
        }
      }
    }
  });

  const doLogout = $(async () => {
    await app.logout();
  });

  const switchRole = $((target: string) => {
    const info = ROLE_SWITCH_MAP[target];
    if (!info || !app.user) return;
    if (app.user.role === target) return;
    // 角色切换：实际需重新登录后端，这里用演示账号登录
    fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: info.username, password: '123456' }),
    })
      .then(r => r.json())
      .then(r => {
        if (r.code === 0) {
          setToken(r.data.token);
          setUser(r.data.user);
          app.user = r.data.user;
          app.token = r.data.token;
          app.selectedIds = new Set();
          app.showToast(`已切换到：${r.data.user.role_name} - ${r.data.user.name}`, 'info');
          app.refreshList();
        } else {
          app.showToast(r.message || '切换失败', 'error');
        }
      })
      .catch(e => app.showToast('网络错误：' + e.message, 'error'));
  });

  if (!mounted.value || !app.user) {
    return <div style={{ minHeight: '100vh' }}><Slot /></div>;
  }

  return (
    <div class="app-shell">
      <header class="app-header">
        <div class="brand" onClick$={() => nav('/orders')} style={{ cursor: 'pointer' }}>
          高校实验室-月底集中处理仪器借用单系统
        </div>
        <div class="user-info">
          <div class="role-switcher" title="角色切换（演示）">
            <button
              class={`role-btn ${app.user.role === 'registrar' ? 'active' : ''}`}
              onClick$={() => switchRole('registrar')}
              title="仪器借用登记员"
            >
              📝 登记员
            </button>
            <button
              class={`role-btn ${app.user.role === 'auditor' ? 'active' : ''}`}
              onClick$={() => switchRole('auditor')}
              title="仪器借用审核主管"
            >
              🔍 审核主管
            </button>
            <button
              class={`role-btn ${app.user.role === 'reviewer' ? 'active' : ''}`}
              onClick$={() => switchRole('reviewer')}
              title="高校实验室复核负责人"
            >
              ✅ 复核负责人
            </button>
          </div>
          <div>
            <span style={{ opacity: 0.9 }}>{app.user.name}</span>
            <span class="role-tag" style={{ marginLeft: '8px' }}>
              {app.user.role_name}
            </span>
          </div>
          <button onClick$={doLogout}>退出</button>
        </div>
      </header>
      <main class="app-main">
        <Slot />
      </main>
    </div>
  );
});
