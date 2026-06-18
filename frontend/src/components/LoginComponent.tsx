import { useState } from 'react';
import { login, setStoredUser, clearStoredUser, getStoredUser, roleLabelMap, type UserInfo } from '../lib/api';

export default function LoginComponent() {
  const [currentUser, setCurrentUser] = useState<UserInfo | null>(getStoredUser());
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await login(username, password);
      setStoredUser(res.user);
      setCurrentUser(res.user);
      setUsername('');
      setPassword('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '登录失败');
    } finally {
      setLoading(false);
    }
  }

  function handleLogout() {
    clearStoredUser();
    setCurrentUser(null);
  }

  async function handleQuickLogin(user: string, pass: string) {
    setUsername(user);
    setPassword(pass);
    try {
      const res = await login(user, pass);
      setStoredUser(res.user);
      setCurrentUser(res.user);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '登录失败');
    }
  }

  if (currentUser) {
    return (
      <div className="card" style={{ marginBottom: '20px' }}>
        <div className="card-body" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '36px', height: '36px', borderRadius: '50%',
              background: 'var(--color-primary-light)', color: 'var(--color-primary)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '16px', fontWeight: 700,
            }}>
              {currentUser.display_name[0]}
            </div>
            <div>
              <div style={{ fontWeight: 600, fontSize: '14px' }}>{currentUser.display_name}</div>
              <div style={{ fontSize: '12px', color: 'var(--color-gray-500)' }}>
                {roleLabelMap[currentUser.role] || currentUser.role}
              </div>
            </div>
          </div>
          <button className="btn btn-outline btn-sm" onClick={handleLogout}>退出登录</button>
        </div>
      </div>
    );
  }

  return (
    <div className="card" style={{ marginBottom: '20px' }}>
      <div className="card-header">用户登录</div>
      <div className="card-body">
        <form id="login-form" onSubmit={handleLogin} style={{ display: 'flex', gap: '12px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div style={{ minWidth: '140px' }}>
            <label className="form-label">用户名</label>
            <input className="form-input" type="text" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="用户名" />
          </div>
          <div style={{ minWidth: '140px' }}>
            <label className="form-label">密码</label>
            <input className="form-input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="密码" />
          </div>
          <button className="btn btn-primary" type="submit" disabled={loading}>
            {loading ? '登录中...' : '登录'}
          </button>
        </form>
        {error && <div style={{ color: 'var(--color-danger)', fontSize: '13px', marginTop: '8px' }}>{error}</div>}
        <div style={{ marginTop: '12px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '12px', color: 'var(--color-gray-400)', lineHeight: '28px' }}>快速登录：</span>
          <button className="btn btn-outline btn-sm" onClick={() => handleQuickLogin('registrar1', 'password1')}>仲裁登记员</button>
          <button className="btn btn-outline btn-sm" onClick={() => handleQuickLogin('supervisor1', 'password2')}>仲裁审核主管</button>
          <button className="btn btn-outline btn-sm" onClick={() => handleQuickLogin('reviewer1', 'password3')}>B2B复核负责人</button>
        </div>
      </div>
    </div>
  );
}
