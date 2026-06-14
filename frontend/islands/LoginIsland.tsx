import { useState } from 'preact/hooks';
import { apiFetch, setToken, setUser, User } from '../utils/api.ts';

export default function LoginIsland() {
  const [username, setUsername] = useState('kefu');
  const [password, setPassword] = useState('123456');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: Event) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ token: string; user: User }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      if (res.code === 0) {
        setToken(res.data.token);
        setUser(res.data.user);
        window.location.href = '/approvals';
      } else {
        setError(res.message || '登录失败');
      }
    } catch (e: any) {
      setError(e.message || '网络错误');
    } finally {
      setLoading(false);
    }
  };

  const quickLogin = async (u: string, p: string) => {
    setUsername(u);
    setPassword(p);
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ token: string; user: User }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: u, password: p })
      });
      if (res.code === 0) {
        setToken(res.data.token);
        setUser(res.data.user);
        window.location.href = '/approvals';
      } else {
        setError(res.message || '登录失败');
      }
    } catch (e: any) {
      setError(e.message || '网络错误');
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
      background: 'linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%)',
      padding: 20
    }}>
      <div style={{
        background: '#fff',
        borderRadius: 16,
        padding: 40,
        width: '100%',
        maxWidth: 440,
        boxShadow: '0 20px 60px rgba(0,0,0,0.2)'
      }}>
        <div style={{ textAlign: 'center', marginBottom: 30 }}>
          <div style={{ fontSize: 32, marginBottom: 8 }}>🏢</div>
          <h1 style={{ fontSize: 22, color: '#1e293b', margin: 0 }}>物业服务中心</h1>
          <p style={{ color: '#64748b', fontSize: 14, marginTop: 6 }}>月底集中处理装修审批单系统</p>
        </div>

        <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <label style={{ display: 'block', fontSize: 13, color: '#475569', marginBottom: 6 }}>账号</label>
            <input
              value={username}
              onInput={(e: any) => setUsername(e.target.value)}
              style={inputStyle}
              placeholder="请输入账号"
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 13, color: '#475569', marginBottom: 6 }}>密码</label>
            <input
              type="password"
              value={password}
              onInput={(e: any) => setPassword(e.target.value)}
              style={inputStyle}
              placeholder="请输入密码"
            />
          </div>

          {error && (
            <div style={{
              padding: '10px 12px',
              background: '#fef2f2',
              color: '#dc2626',
              borderRadius: 8,
              fontSize: 13,
              border: '1px solid #fecaca'
            }}>{error}</div>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              ...inputStyle as any,
              background: loading ? '#93c5fd' : '#3b82f6',
              color: '#fff',
              fontWeight: 600,
              cursor: loading ? 'not-allowed' : 'pointer',
              border: 'none',
              marginTop: 4
            }}
          >
            {loading ? '登录中...' : '登 录'}
          </button>
        </form>

        <div style={{ marginTop: 28, paddingTop: 20, borderTop: '1px solid #e2e8f0' }}>
          <p style={{ fontSize: 12, color: '#64748b', margin: '0 0 12px 0' }}>快速登录演示账号（点击即登录）：</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {[
              { u: 'kefu', name: '张管家', role: '客服管家（登记/补正）', color: '#10b981' },
              { u: 'weixiu', name: '李主管', role: '维修主管（审核办理）', color: '#3b82f6' },
              { u: 'xiangmu', name: '王经理', role: '项目经理（复核归档）', color: '#8b5cf6' },
            ].map(item => (
              <button
                key={item.u}
                onClick={() => quickLogin(item.u, '123456')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 14px',
                  borderRadius: 8,
                  border: `1px solid ${item.color}33`,
                  background: `${item.color}0d`,
                  cursor: 'pointer',
                  textAlign: 'left'
                }}
              >
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: item.color }}></span>
                <span style={{ fontWeight: 600, color: item.color, fontSize: 13 }}>{item.name}</span>
                <span style={{ color: '#64748b', fontSize: 12 }}>· {item.role}</span>
                <span style={{ marginLeft: 'auto', fontSize: 11, color: '#94a3b8' }}>{item.u}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

const inputStyle = {
  width: '100%',
  padding: '12px 14px',
  borderRadius: 8,
  border: '1px solid #cbd5e1',
  fontSize: 14,
  outline: 'none',
  boxSizing: 'border-box' as const,
};
