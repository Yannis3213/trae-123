import { createSignal } from 'solid-js';
import { useNavigate } from '@solidjs/router';
import { api } from '../api';

export default function Login() {
  const navigate = useNavigate();
  const [username, setUsername] = createSignal('');
  const [password, setPassword] = createSignal('');
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal('');

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!username() || !password()) {
      setError('请输入用户名和密码');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const data = await api.login(username(), password());
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      navigate('/workbench');
    } catch (err) {
      setError(err.message || '登录失败');
    } finally {
      setLoading(false);
    }
  };

  const demoAccounts = [
    { username: 'registrar', name: '张登记（理疗服务登记员）' },
    { username: 'supervisor', name: '李主管（理疗服务审核主管）' },
    { username: 'reviewer', name: '王复核（中医馆复核负责人）' },
    { username: 'pharmacy', name: '赵药管（药房管理员）' },
  ];

  const quickLogin = (u) => {
    setUsername(u);
    setPassword('123456');
  };

  return (
    <div class="login-page">
      <div class="login-card">
        <h2 class="login-title">中医馆理疗服务系统</h2>
        <p class="login-subtitle">批量导入后校验理疗服务单</p>

        <form onSubmit={handleLogin}>
          <div class="form-group">
            <label class="form-label">用户名</label>
            <input
              type="text"
              class="form-input"
              value={username()}
              onInput={(e) => setUsername(e.target.value)}
              placeholder="请输入用户名"
            />
          </div>

          <div class="form-group">
            <label class="form-label">密码</label>
            <input
              type="password"
              class="form-input"
              value={password()}
              onInput={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
            />
          </div>

          {error() && (
            <div style={{ color: '#ff4d4f', fontSize: '13px', marginTop: '8px' }}>
              {error()}
            </div>
          )}

          <button
            type="submit"
            class="btn btn-primary login-btn"
            disabled={loading()}
          >
            {loading() ? '登录中...' : '登 录'}
          </button>
        </form>

        <div style={{ marginTop: '24px', paddingTop: '20px', borderTop: '1px solid #f0f0f0' }}>
          <p style={{ fontSize: '13px', color: '#888', marginBottom: '12px' }}>演示账号（密码：123456）：</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {demoAccounts.map(acc => (
              <button
                type="button"
                class="btn btn-default btn-sm"
                onClick={() => quickLogin(acc.username)}
                style={{ justifyContent: 'flex-start' }}
              >
                {acc.name}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
