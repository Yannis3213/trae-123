import { useState } from 'react';
import { useAuthStore } from '../stores/auth';

export default function LoginIsland() {
  const [username, setUsername] = useState('clerk01');
  const [password, setPassword] = useState('123456');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const login = useAuthStore(s => s.login);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await login(username, password);
      window.location.href = '/orders';
    } catch (err: any) {
      setError(err.message || '登录失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'linear-gradient(135deg, #1e3c72 0%, #2a5298 100%)',
    }}>
      <div style={{
        background: '#fff',
        borderRadius: 12,
        padding: 40,
        width: 400,
        boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
      }}>
        <h1 style={{ fontSize: 20, fontWeight: 600, textAlign: 'center', marginBottom: 8 }}>
          消防救援站
        </h1>
        <p style={{ fontSize: 14, color: '#909399', textAlign: 'center', marginBottom: 32 }}>
          批量导入后校验器材巡检单系统
        </p>
        {error && <div className="alert alert-error">{error}</div>}
        <form onSubmit={handleSubmit}>
          <div className="form-row">
            <label className="form-label">用户名</label>
            <input
              className="input"
              value={username}
              onChange={e => setUsername(e.target.value)}
              placeholder="请输入用户名"
            />
          </div>
          <div className="form-row">
            <label className="form-label">密码</label>
            <input
              className="input"
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="请输入密码"
            />
          </div>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={loading}
            style={{ width: '100%', padding: '12px', fontSize: 15 }}
          >
            {loading ? '登录中...' : '登录'}
          </button>
        </form>
        <div style={{ marginTop: 24, fontSize: 12, color: '#909399' }}>
          <p style={{ fontWeight: 500, marginBottom: 8 }}>演示账号：</p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
            <span>消防文员</span><span>clerk01 / 123456</span>
            <span>防火监督员</span><span>supervisor01 / 123456</span>
            <span>站点负责人</span><span>chief01 / 123456</span>
          </div>
        </div>
      </div>
    </div>
  );
}
