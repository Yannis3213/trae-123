import { component$, useContext, useSignal, $, useTask$ } from '@builder.io/qwik';
import type { DocumentHead } from '@builder.io/qwik-city';
import { useNavigate } from '@builder.io/qwik-city';
import { AppContext } from './layout';

export default component$(() => {
  const app = useContext(AppContext);
  const nav = useNavigate();
  const username = useSignal('registrar');
  const password = useSignal('123456');
  const loading = useSignal(false);
  const error = useSignal('');

  useTask$(() => {
    if (app.user && app.token) {
      nav('/orders');
    }
  });

  const handleLogin = $(async () => {
    if (!username.value || !password.value) {
      error.value = '请输入用户名和密码';
      return;
    }
    loading.value = true;
    error.value = '';
    try {
      const r = await app.login(username.value, password.value);
      if (r.code === 0) {
        app.showToast('登录成功，欢迎使用', 'success');
        nav('/orders');
      } else {
        error.value = r.message || '登录失败';
      }
    } catch (e: any) {
      error.value = e?.message || '网络错误';
    } finally {
      loading.value = false;
    }
  });

  const quickLogin = $((u: string, p: string = '123456') => {
    username.value = u;
    password.value = p;
    setTimeout(() => handleLogin(), 50);
  });

  return (
    <div class="login-page">
      <div class="login-box">
        <h1>🧪 高校实验室</h1>
        <p class="subtitle">月底集中处理仪器借用单系统</p>

        <div class="field">
          <label>用户名</label>
          <input
            type="text"
            bind:value={username}
            placeholder="请输入用户名"
            onKeyDown$={(e: KeyboardEvent) => e.key === 'Enter' && handleLogin()}
          />
        </div>
        <div class="field">
          <label>密码</label>
          <input
            type="password"
            bind:value={password}
            placeholder="请输入密码"
            onKeyDown$={(e: KeyboardEvent) => e.key === 'Enter' && handleLogin()}
          />
        </div>

        {error.value && (
          <div style={{ color: '#dc2626', marginBottom: '12px', fontSize: '13px' }}>
            ⚠️ {error.value}
          </div>
        )}

        <button
          class="primary lg"
          style={{ width: '100%' }}
          disabled={loading.value}
          onClick$={handleLogin}
        >
          {loading.value ? '登录中...' : '登 录'}
        </button>

        <div class="accounts">
          <strong>🎯 演示账号快速登录（密码均为 123456）：</strong>
          <div>
            <button class="sm" onClick$={() => quickLogin('registrar')}>
              📝 仪器借用登记员 (registrar)
            </button>
          </div>
          <div>
            <button class="sm" onClick$={() => quickLogin('auditor')}>
              🔍 仪器借用审核主管 (auditor)
            </button>
          </div>
          <div>
            <button class="sm" onClick$={() => quickLogin('reviewer')}>
              ✅ 高校实验室复核负责人 (reviewer)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});

export const head: DocumentHead = {
  title: '登录 - 高校实验室-月底集中处理仪器借用单系统',
  meta: [
    {
      name: 'description',
      content: '高校实验室月底集中处理仪器借用单系统登录',
    },
  ],
};
