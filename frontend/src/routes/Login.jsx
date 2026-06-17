import { createSignal } from 'solid-js';
import { useNavigate } from '../router.jsx';
import { api } from '../lib/api.js';
import { loginStore } from '../lib/store.js';

const Login = () => {
  const nav = useNavigate();
  const [username, setUsername] = createSignal('operator01');
  const [password, setPassword] = createSignal('123456');
  const [err, setErr] = createSignal('');
  const [loading, setLoading] = createSignal(false);

  const demoAccounts = [
    { user: 'register01', name: '投放计划登记员' },
    { user: 'operator01', name: '运营专员' },
    { user: 'shop01', name: '店铺负责人' },
    { user: 'warehouse01', name: '仓配主管' },
    { user: 'admin', name: '系统管理员' }
  ];

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    setLoading(true);
    try {
      const data = await api.login({ username: username(), password: password() });
      loginStore(data);
      nav('/dashboard');
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div class="login-page">
      <div class="login-card">
        <h2>跨境电商投放计划单系统</h2>
        <form onSubmit={submit}>
          <div class="form-item">
            <label>用户名</label>
            <input value={username()} onInput={(e) => setUsername(e.target.value)} placeholder="请输入用户名" />
          </div>
          <div class="form-item">
            <label>密码</label>
            <input type="password" value={password()} onInput={(e) => setPassword(e.target.value)} placeholder="请输入密码" />
          </div>
          {err() && <div style="color:#f56c6c;margin-bottom:12px;">{err()}</div>}
          <button class="btn" style="width:100%;justify-content:center;" disabled={loading()}>
            {loading() ? '登录中...' : '登录'}
          </button>
        </form>
        <div style="margin-top:24px;padding-top:16px;border-top:1px solid #ebeef5;">
          <div style="color:#909399;font-size:12px;margin-bottom:8px;">演示账号（密码均为 123456）：</div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            {demoAccounts.map(a => (
              <span
                style="padding:4px 8px;background:#f5f7fa;border-radius:3px;cursor:pointer;font-size:12px;color:#409eff;"
                onClick={() => { setUsername(a.user); setPassword('123456'); }}
              >
                {a.name}：{a.user}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
