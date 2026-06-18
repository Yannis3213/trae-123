import { createSignal, Show } from 'solid-js';
import { useNavigate } from '../router.jsx';
import { useAuthStore, showToast } from '../store/auth.jsx';

export default function Login() {
  const navigate = useNavigate();
  const { doLogin } = useAuthStore();
  const [username, setUsername] = createSignal('');
  const [password, setPassword] = createSignal('');
  const [loading, setLoading] = createSignal(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!username() || !password()) {
      showToast('请输入账号和密码', 'warning');
      return;
    }
    try {
      setLoading(true);
      await doLogin(username().trim(), password());
      showToast('登录成功', 'success');
      navigate('/dashboard');
    } catch (err) {
      showToast(err.message || '登录失败', 'error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div class="login-page">
      <div class="login-card">
        <h2 class="login-title">酒店集团 - 月底集中处理会议订单</h2>
        <p class="login-subtitle">会议订单责任链管理系统</p>
        <form class="login-form" onSubmit={handleSubmit}>
          <div class="form-item">
            <label>账号</label>
            <input
              type="text"
              placeholder="请输入账号"
              value={username()}
              onInput={e => setUsername(e.target.value)}
              autocomplete="username"
            />
          </div>
          <div class="form-item">
            <label>密码</label>
            <input
              type="password"
              placeholder="请输入密码"
              value={password()}
              onInput={e => setPassword(e.target.value)}
              autocomplete="current-password"
            />
          </div>
          <button
            type="submit"
            class="primary login-button"
            disabled={loading()}
          >
            {loading() ? '登录中...' : '登录'}
          </button>
        </form>
        <div class="login-hint">
          <strong>演示账号（密码均为 123456）：</strong>
          · 前厅接待：reception / reception2<br />
          · 客房主管：housemaster / housemaster2<br />
          · 值班经理：dutymanager
        </div>
      </div>
    </div>
  );
}
