import { useState } from 'preact/hooks';
import { api } from '../api.js';

export default function Login({ onLogin, showToast }) {
  const [username, setUsername] = useState('zs001');
  const [password, setPassword] = useState('123456');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!username || !password) {
      showToast('请输入账号和密码', 'warning');
      return;
    }
    setLoading(true);
    try {
      const user = await api.login(username, password);
      showToast(`欢迎回来，${user.realName}`, 'success');
      onLogin(user);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div class="login-page">
      <div class="login-card">
        <div class="login-title">职业技能学校</div>
        <div class="login-subtitle">月底集中处理证书申请单系统</div>
        <form class="login-form" onSubmit={handleSubmit}>
          <div class="form-group">
            <label class="required">账号</label>
            <input
              type="text"
              value={username}
              onInput={(e) => setUsername(e.target.value)}
              placeholder="请输入账号"
            />
          </div>
          <div class="form-group">
            <label class="required">密码</label>
            <input
              type="password"
              value={password}
              onInput={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
              onKeyPress={(e) => e.key === 'Enter' && handleSubmit(e)}
            />
          </div>
          <button type="submit" class="btn btn-primary" disabled={loading}>
            {loading ? '登录中...' : '登 录'}
          </button>
        </form>
        <div class="demo-accounts">
          <h4>🎯 演示账号</h4>
          <ul>
            <li>招生顾问：<code>zs001</code> / <code>123456</code>（张招生）</li>
            <li>教务主管：<code>jw001</code> / <code>123456</code>（李教务）</li>
            <li>校务负责人：<code>xw001</code> / <code>123456</code>（王校务）</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
