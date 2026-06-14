import { component$, useSignal, $ } from '@builder.io/qwik';
import { useNavigate } from '@builder.io/qwik-city';
import { authApi } from '~/services/api';
import type { LoginRequest } from '~/types';

export default component$(() => {
  const nav = useNavigate();
  const username = useSignal('warehouse_keeper');
  const password = useSignal('123456');
  const error = useSignal('');
  const loading = useSignal(false);

  const handleLogin = $(async () => {
    error.value = '';
    loading.value = true;

    try {
      const data: LoginRequest = {
        username: username.value,
        password: password.value,
      };
      const response = await authApi.login(data);
      authApi.setToken(response.access_token);
      authApi.setUser(response.user);
      nav('/');
    } catch (e: any) {
      error.value = e.message || '登录失败，请检查用户名和密码';
    } finally {
      loading.value = false;
    }
  });

  const demoAccounts = [
    { username: 'warehouse_keeper', name: '张仓管', role: '仓管员' },
    { username: 'temp_supervisor', name: '李主管', role: '温控主管' },
    { username: 'warehouse_manager', name: '王经理', role: '仓储经理' },
  ];

  const switchAccount = $((uname: string) => {
    username.value = uname;
    password.value = '123456';
  });

  return (
    <div class="login-container">
      <div class="login-card">
        <h1>❄️ 冷链物流仓系统</h1>
        <div class="subtitle">月底集中处理冷链出库单</div>

        {error.value && (
          <div class="alert alert-error">
            {error.value}
          </div>
        )}

        <div class="form-group">
          <label class="form-label">用户名</label>
          <input
            class="form-input"
            type="text"
            value={username.value}
            onInput$={(e) => (username.value = (e.target as HTMLInputElement).value)}
            placeholder="请输入用户名"
          />
        </div>

        <div class="form-group">
          <label class="form-label">密码</label>
          <input
            class="form-input"
            type="password"
            value={password.value}
            onInput$={(e) => (password.value = (e.target as HTMLInputElement).value)}
            placeholder="请输入密码"
            onKeyUp$={(e) => {
              if (e.key === 'Enter') {
                handleLogin();
              }
            }}
          />
        </div>

        <button
          class="btn btn-primary btn-lg"
          style={{ width: '100%', marginTop: '8px' }}
          disabled={loading.value}
          onClick$={handleLogin}
        >
          {loading.value ? '登录中...' : '登 录'}
        </button>

        <div style={{ marginTop: '24px' }}>
          <div style={{ fontSize: '13px', color: '#8c8c8c', marginBottom: '12px' }}>
            演示账号（密码均为 123456）：
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {demoAccounts.map((acc) => (
              <button
                key={acc.username}
                class="btn btn-default btn-sm"
                onClick$={() => switchAccount(acc.username)}
                style={{ justifyContent: 'space-between' }}
              >
                <span>{acc.name}</span>
                <span class="tag tag-info">{acc.role}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
});
