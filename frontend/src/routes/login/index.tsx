import { component$, useSignal, $, useContext } from '@builder.io/qwik';
import { AuthContextId, doLogin } from '../../utils/auth';
import { useNavigate } from '@builder.io/qwik-city';

export default component$(() => {
  const username = useSignal('');
  const password = useSignal('');
  const error = useSignal('');
  const loading = useSignal(false);
  const auth = useContext(AuthContextId);
  const nav = useNavigate();

  const handleSubmit = $(async () => {
    error.value = '';
    if (!username.value || !password.value) {
      error.value = '请输入用户名和密码';
      return;
    }
    loading.value = true;
    try {
      const res = await doLogin(username.value, password.value);
      localStorage.setItem('token', res.token);
      localStorage.setItem('user', JSON.stringify(res.user));
      auth.token.value = res.token;
      auth.user.value = res.user;
      nav('/');
    } catch (e: any) {
      error.value = e.message || '登录失败';
    } finally {
      loading.value = false;
    }
  });

  return (
    <div class="login-page">
      <div class="login-card">
        <div class="login-header">
          <h2>备件领用单系统</h2>
          <p>新能源汽车充电站管理平台</p>
        </div>
        {error.value && <div class="login-error">{error.value}</div>}
        <div class="form-group">
          <label class="form-label">用户名</label>
          <input
            class="form-input"
            type="text"
            placeholder="请输入用户名"
            value={username.value}
            onInput$={(e) => (username.value = (e.target as HTMLInputElement).value)}
            onKeyDown$={(e) => e.key === 'Enter' && handleSubmit()}
          />
        </div>
        <div class="form-group">
          <label class="form-label">密码</label>
          <input
            class="form-input"
            type="password"
            placeholder="请输入密码"
            value={password.value}
            onInput$={(e) => (password.value = (e.target as HTMLInputElement).value)}
            onKeyDown$={(e) => e.key === 'Enter' && handleSubmit()}
          />
        </div>
        <button class="login-btn" disabled={loading.value} onClick$={handleSubmit}>
          {loading.value ? '登录中...' : '登 录'}
        </button>
        <div class="login-hint">
          <strong>演示账号：</strong><br />
          张三（值班员）/ 李四（运维工程师）/ 王五（运营经理）<br />
          <strong>密码：</strong>123456
        </div>
      </div>
    </div>
  );
});
