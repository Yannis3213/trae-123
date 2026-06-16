import React, { useState } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useAuth } from '../lib/auth';

export const Route = createFileRoute('/')({
  component: IndexPage,
});

function IndexPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const demoAccounts = [
    { username: 'optometrist1', name: '张验光师', role: '验光师' },
    { username: 'doctor1', name: '李医生', role: '眼科医生' },
    { username: 'supervisor1', name: '王主管', role: '运营主管' },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(username, password);
      navigate({ to: '/dashboard' });
    } catch (err: any) {
      setError(err.message || '登录失败');
    } finally {
      setLoading(false);
    }
  };

  const quickLogin = async (uname: string) => {
    setError('');
    setLoading(true);
    try {
      await login(uname, '123456');
      navigate({ to: '/dashboard' });
    } catch (err: any) {
      setError(err.message || '登录失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <h2>眼科诊所</h2>
        <p className="subtitle">批量导入后校验耗材申领单系统</p>

        {error && <div className="login-error">{error}</div>}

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
          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%' }}
            disabled={loading}
          >
            {loading ? '登录中...' : '登 录'}
          </button>
        </form>

        <div className="demo-accounts">
          <h4>演示账号（点击快速登录）</h4>
          {demoAccounts.map((acc) => (
            <div
              key={acc.username}
              className="demo-account-item"
              onClick={() => quickLogin(acc.username)}
            >
              <span className="role">{acc.role}</span>
              {acc.name}（{acc.username}）
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
