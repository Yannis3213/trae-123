import { component$, useStore } from '@builder.io/qwik';
import { useNavigate } from '@builder.io/qwik-city';
import { api, demoAccounts, roleLabels } from '~/lib/api';

export default component$(() => {
  const nav = useNavigate();
  const store = useStore({
    username: '',
    password: '',
    loading: false,
    error: '',
  });

  const handleLogin = async () => {
    if (!store.username || !store.password) {
      store.error = '请输入用户名和密码';
      return;
    }

    store.loading = true;
    store.error = '';

    try {
      const res = await api.auth.login({
        username: store.username,
        password: store.password,
      });

      if (res.code === 0 && res.data) {
        api.auth.setToken(res.data.token);
        api.auth.setCurrentUser(res.data.user);
        nav('/');
      } else {
        store.error = res.message || '登录失败';
      }
    } catch (e) {
      store.error = '网络错误，请稍后重试';
    } finally {
      store.loading = false;
    }
  };

  const handleDemoAccount = (account: typeof demoAccounts[0]) => {
    store.username = account.username;
    store.password = account.password;
  };

  return (
    <div class="login-container">
      <div class="login-card">
        <h1 class="login-title">眼科诊所随访任务系统</h1>
        <p class="login-subtitle">月底集中处理随访任务管理平台</p>

        {store.error && <div class="alert alert-danger">{store.error}</div>}

        <div class="form-group">
          <label>用户名</label>
          <input
            type="text"
            value={store.username}
            onInput$={(e) => (store.username = (e.target as HTMLInputElement).value)}
            placeholder="请输入用户名"
          />
        </div>

        <div class="form-group">
          <label>密码</label>
          <input
            type="password"
            value={store.password}
            onInput$={(e) => (store.password = (e.target as HTMLInputElement).value)}
            placeholder="请输入密码"
            onKeyUp$={(e) => {
              if (e.key === 'Enter') {
                handleLogin();
              }
            }}
          />
        </div>

        <button
          class="btn btn-primary"
          style={{ width: '100%' }}
          onClick$={handleLogin}
          disabled={store.loading}
        >
          {store.loading ? '登录中...' : '登 录'}
        </button>

        <div class="demo-accounts">
          <p class="text-sm text-gray-500 mb-4">演示账号（点击快速填充）：</p>
          {demoAccounts.map((account) => (
            <div
              key={account.username}
              class="demo-account"
              onClick$={() => handleDemoAccount(account)}
            >
              <div class="demo-account-info">
                <div class="demo-account-name">{account.real_name}</div>
                <div class="demo-account-role">
                  {roleLabels[account.role]} · {account.description}
                </div>
              </div>
              <span class="badge" style={{ background: '#e0e7ff', color: '#4338ca' }}>
                {account.username}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
});
