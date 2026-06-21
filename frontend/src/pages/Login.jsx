import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await login(username, password);
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.error || '登录失败');
    } finally {
      setLoading(false);
    }
  };

  const demoAccounts = [
    { username: 'jiaowu01', role: '教务老师', name: '王教务' },
    { username: 'banzhuren01', role: '班主任', name: '李班主任' },
    { username: 'xiaozhang01', role: '校区校长', name: '张校长' },
  ];

  const quickLogin = (account) => {
    setUsername(account.username);
    setPassword('123456');
  };

  return (
    <div className="login-container">
      <div className="login-box">
        <h2>K12培训机构</h2>
        <p className="subtitle">历史记录追溯课程服务单系统</p>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>用户名</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="请输入用户名"
              required
            />
          </div>
          <div className="form-group">
            <label>密码</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
              required
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? '登录中...' : '登 录'}
          </button>
        </form>

        <div className="login-demo">
          <p><strong>演示账号（密码均为 123456）：</strong></p>
          <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
            {demoAccounts.map(account => (
              <button
                key={account.username}
                type="button"
                className="link-btn"
                onClick={() => quickLogin(account)}
                style={{ textAlign: 'left' }}
              >
                {account.role} - {account.name}（{account.username}）
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default Login;
