import { createSignal } from 'solid-js';
import { useApp } from './store';
import { api } from './api';

export default function LoginPage(props) {
  const store = useApp();
  const [username, setUsername] = createSignal('');
  const [password, setPassword] = createSignal('');
  const [error, setError] = createSignal('');

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    const result = await api.login(username(), password());
    if (result.err) {
      setError(result.err);
      props.showToast(result.err, 'error');
    } else {
      store.setUser(result.ok.user);
    }
  };

  return (
    <div class="login-container">
      <div class="login-card">
        <h2>巡检整改单系统</h2>
        <p>餐饮连锁总部 · 月底集中处理</p>
        <form onSubmit={handleLogin}>
          {error() && <div class="login-error">{error()}</div>}
          <div>
            <label>用户名</label>
            <input
              type="text"
              value={username()}
              onInput={(e) => setUsername(e.target.value)}
              placeholder="请输入用户名"
            />
          </div>
          <div>
            <label>密码</label>
            <input
              type="password"
              value={password()}
              onInput={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
            />
          </div>
          <button type="submit" class="btn btn-primary">登录</button>
        </form>
        <div style="margin-top:20px;font-size:12px;color:var(--text-secondary)">
          <p><strong>演示账号：</strong></p>
          <p>门店店长：store_manager / 123456</p>
          <p>门店店长2：store_manager2 / 123456</p>
          <p>品控专员：qc_specialist / 123456</p>
          <p>营运经理：ops_manager / 123456</p>
        </div>
      </div>
    </div>
  );
}
