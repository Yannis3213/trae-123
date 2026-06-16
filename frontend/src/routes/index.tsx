import { createRoute } from '@tanstack/react-router';
import { Route as rootRoute } from './__root';
import { useState } from 'react';
import { useAuth } from '../lib/auth';
import { useRouter } from '@tanstack/react-router';
import { roleLabelMap } from '../types';

export const Route = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: LoginPage,
});

const demoAccounts = [
  { username: 'optometrist1', password: '123456', role: 'optometrist', name: '张验光师' },
  { username: 'doctor1', password: '123456', role: 'doctor', name: '李医生' },
  { username: 'supervisor1', password: '123456', role: 'supervisor', name: '王主管' },
];

function LoginPage() {
  const { login, user } = useAuth();
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (user) {
    router.navigate({ to: '/dashboard' });
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(username, password);
      router.navigate({ to: '/dashboard' });
    } catch (err: any) {
      setError(err.message || '登录失败');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (account: typeof demoAccounts[0]) => {
    setError('');
    setLoading(true);
    try {
      await login(account.username, account.password);
      router.navigate({ to: '/dashboard' });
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
            />
          </div>
          <div className="form-group">
            <label>密码</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? '登录中...' : '登录'}
          </button>
        </form>

        <div className="demo-accounts">
          <h4>演示账号（点击快速登录）</h4>
          {demoAccounts.map((acc) => (
            <div
              key={acc.username}
              className="demo-account-item"
              onClick={() => handleDemoLogin(acc)}
            >
              <span className="role">{roleLabelMap[acc.role]}</span>
              {acc.name} ({acc.username})
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
