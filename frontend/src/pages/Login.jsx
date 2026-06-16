import { createSignal, Show } from 'solid-js';
import { useNavigate } from '../lib/router.js';
import { api, setAuth, setUser } from '../lib/api.js';

export default function Login({ onLogin }) {
  const [username, setUsername] = createSignal('registrar');
  const [password, setPassword] = createSignal('123456');
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal('');
  const navigate = useNavigate();

  const demoAccounts = [
    { role: '投诉登记员', user: 'registrar', pwd: '123456', desc: '处理发起补正' },
    { role: '投诉审核主管', user: 'supervisor', pwd: '123456', desc: '处理办理' },
    { role: '生鲜超市复核负责人', user: 'reviewer', pwd: '123456', desc: '处理归档' }
  ];

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!username() || !password()) {
      setError('请输入用户名和密码');
      return;
    }
    try {
      setLoading(true);
      const res = await api.login(username(), password());
      setAuth(res.token);
      setUser(res.user);
      onLogin && onLogin(res.user);
      navigate('/');
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const fillAccount = (u, p) => {
    setUsername(u);
    setPassword(p);
  };

  return (
    <div class="login-wrapper">
      <div class="login-card">
        <div class="login-title">生鲜超市投诉工单系统</div>
        <div class="login-subtitle">批量导入后校验投诉工单管理平台</div>

        <Show when={error()}>
          <div class="alert alert-error">⚠️ {error()}</div>
        </Show>

        <form onSubmit={submit}>
          <div class="form-group">
            <label class="form-label">用户名</label>
            <input
              class="form-input"
              type="text"
              value={username()}
              onInput={e => setUsername(e.target.value)}
              placeholder="请输入用户名"
              autocomplete="username"
            />
          </div>
          <div class="form-group">
            <label class="form-label">密码</label>
            <input
              class="form-input"
              type="password"
              value={password()}
              onInput={e => setPassword(e.target.value)}
              placeholder="请输入密码"
              autocomplete="current-password"
            />
          </div>

          <button
            class="btn btn-primary btn-block"
            type="submit"
            disabled={loading()}
          >
            {loading() ? '登录中...' : '登 录'}
          </button>
        </form>

        <div class="login-tips">
          <div class="login-tips-title">🎯 演示账号（点击快速填入）</div>
          {demoAccounts.map(a => (
            <div style="display:flex; justify-content: space-between; align-items: center; padding: 4px 0; border-top: 1px dashed #bbf7d0; margin-top: 4px;">
              <div>
                <strong style="color: #065f46;">{a.role}</strong>
                <span style="margin-left: 8px; color: #166534;">{a.desc}</span>
              </div>
              <button
                class="btn btn-sm btn-primary"
                onClick={() => fillAccount(a.user, a.pwd)}
                type="button"
                style="padding: 4px 12px; font-size: 11px;"
              >
                {a.user}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
