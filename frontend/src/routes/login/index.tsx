import { component$, useSignal } from '@builder.io/qwik';
import { useNavigate } from '@builder.io/qwik-city';
import type { DocumentHead } from '@builder.io/qwik-city';
import { api, setToken, setUser } from '../../utils/api';

export default component$(() => {
  const navigate = useNavigate();
  const username = useSignal('');
  const password = useSignal('');
  const error = useSignal('');
  const loading = useSignal(false);

  return (
    <div class="login-page">
      <div class="login-card">
        <h1>🔥 燃气开户系统</h1>
        <p class="login-subtitle">月底集中处理开户申请系统</p>
        {error.value && <div class="alert alert-error">{error.value}</div>}
        <div class="form-group">
          <label>用户名</label>
          <input
            type="text"
            class="form-control"
            placeholder="请输入用户名"
            value={username.value}
            onInput$={(e) => (username.value = (e.target as HTMLInputElement).value)}
            onKeyDown$={(e) => {
              if (e.key === 'Enter') {
                const btn = document.getElementById('login-btn') as HTMLButtonElement;
                btn?.click();
              }
            }}
          />
        </div>
        <div class="form-group">
          <label>密码</label>
          <input
            type="password"
            class="form-control"
            placeholder="请输入密码"
            value={password.value}
            onInput$={(e) => (password.value = (e.target as HTMLInputElement).value)}
            onKeyDown$={(e) => {
              if (e.key === 'Enter') {
                const btn = document.getElementById('login-btn') as HTMLButtonElement;
                btn?.click();
              }
            }}
          />
        </div>
        <button
          id="login-btn"
          class="btn btn-primary"
          style="width: 100%; margin-top: 8px;"
          disabled={loading.value}
          onClick$={async () => {
            if (!username.value || !password.value) {
              error.value = '请输入用户名和密码';
              return;
            }
            loading.value = true;
            error.value = '';
            try {
              const data = await api.login(username.value, password.value);
              setToken(data.token);
              setUser(data.user);
              navigate('/');
            } catch (e: any) {
              error.value = e.message || '登录失败';
            } finally {
              loading.value = false;
            }
          }}
        >
          {loading.value ? '登录中...' : '登 录'}
        </button>
        <div style="margin-top: 24px; font-size: 12px; color: #9aa0a6; text-align: center;">
          <p>演示账号：cs01 / sp01 / om01，密码：123456</p>
        </div>
      </div>
    </div>
  );
});

export const head: DocumentHead = {
  title: '登录 - 燃气开户系统',
};
