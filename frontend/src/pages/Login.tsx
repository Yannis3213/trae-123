import { Component, createSignal, Show } from 'solid-js';
import { useNavigate } from '../router';
import { api } from '../api';
import { authStore } from '../store';

const Login: Component = () => {
  const nav = useNavigate();
  const [username, setUsername] = createSignal('reception01');
  const [password, setPassword] = createSignal('123456');
  const [error, setError] = createSignal('');
  const [loading, setLoading] = createSignal(false);

  const submit = async (e: Event) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.login({ username: username(), password: password() });
      authStore.saveAuth(res.token, res.user);
      nav('/plans');
    } catch (err: any) {
      setError(err.message || '登录失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div class="login-page">
      <div class="login-card">
        <h2>口腔连锁门诊</h2>
        <p class="sub">历史记录追溯治疗计划单系统</p>
        <div class="demo-tips">
          <strong>演示账号：</strong><br />
          前台顾问：reception01 / 123456<br />
          口腔医生：doctor01 / 123456<br />
          门店院长：director01 / 123456
        </div>
        <form onSubmit={submit}>
          <div class="form-group">
            <label>账号</label>
            <input
              value={username()}
              onInput={(e) => setUsername((e.target as HTMLInputElement).value)}
              placeholder="请输入账号"
              required
            />
          </div>
          <div class="form-group">
            <label>密码</label>
            <input
              type="password"
              value={password()}
              onInput={(e) => setPassword((e.target as HTMLInputElement).value)}
              placeholder="请输入密码"
              required
            />
          </div>
          <Show when={error()}>
            <div class="form-error">{error()}</div>
          </Show>
          <button type="submit" class="btn btn-primary" style={{ width: '100%', marginTop: 10 }} disabled={loading()}>
            {loading() ? '登录中...' : '登 录'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default Login;
