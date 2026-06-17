import { useState } from 'react';
import { api } from '../utils/api.js';

export default function LoginForm({ onLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (!username || !password) {
      setError('请输入用户名和密码');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await api.login(username, password);
      api.setToken(res.token);
      api.setUser(res.user);
      if (onLogin) onLogin(res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const quickLogin = (u) => {
    setUsername(u);
    setPassword('demo123');
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <h1>📋 舆情处置单系统</h1>
        <p className="login-subtitle">公关传播团队 - 月底集中处理平台</p>

        {error && <div className="alert alert-danger">{error}</div>}

        <form onSubmit={submit}>
          <div className="form-group">
            <label>用户名</label>
            <input type="text" value={username} onChange={e => setUsername(e.target.value)} placeholder="请输入用户名" />
          </div>
          <div className="form-group">
            <label>密码</label>
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="请输入密码" />
          </div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%', padding: '12px', fontSize: '14px' }} disabled={loading}>
            {loading ? '登录中...' : '登 录'}
          </button>
        </form>

        <div className="demo-accounts">
          <h4>🎯 演示账号（密码：demo123）</h4>
          <ul>
            <li>
              <span>舆情处置登记员（发起/补正）</span>
              <code onClick={() => quickLogin('registrar01')} style={{cursor:'pointer'}}>registrar01</code>
            </li>
            <li>
              <span>舆情处置审核主管（办理）</span>
              <code onClick={() => quickLogin('auditor01')} style={{cursor:'pointer'}}>auditor01</code>
            </li>
            <li>
              <span>公关传播团队复核负责人</span>
              <code onClick={() => quickLogin('reviewer01')} style={{cursor:'pointer'}}>reviewer01</code>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
