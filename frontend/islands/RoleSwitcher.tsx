import { useState } from 'preact/hooks';
import { getUser, setToken, setUser, clearToken, apiFetch, User } from '../utils/api.ts';

export default function RoleSwitcher() {
  const user = getUser();
  const [show, setShow] = useState(false);

  const switchRole = async (u: string, p: string) => {
    const res = await apiFetch<{ token: string; user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: u, password: p })
    });
    if (res.code === 0) {
      setToken(res.data.token);
      setUser(res.data.user);
      window.location.reload();
    } else {
      alert(res.message);
    }
  };

  if (!user) return null;

  return (
    <div style={{ position: 'relative' }}>
      <button
        onClick={() => setShow(!show)}
        style={{
          padding: '6px 12px', borderRadius: 6, border: '1px solid #e2e8f0',
          background: '#fff', cursor: 'pointer', fontSize: 12, color: '#3b82f6'
        }}
      >
        🔄 切换角色
      </button>
      {show && (
        <div style={{
          position: 'absolute', right: 0, top: '100%', marginTop: 6,
          background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8,
          boxShadow: '0 4px 12px rgba(0,0,0,0.1)', padding: 8, zIndex: 100, minWidth: 200
        }}>
          {[
            { u: 'kefu', n: '张管家', r: '客服管家' },
            { u: 'weixiu', n: '李主管', r: '维修主管' },
            { u: 'xiangmu', n: '王经理', r: '项目经理' }
          ].map(item => (
            <button
              key={item.u}
              onClick={() => switchRole(item.u, '123456')}
              style={{
                display: 'block', width: '100%', padding: '8px 10px',
                textAlign: 'left', border: 'none', background: user.username === item.u ? '#eff6ff' : 'transparent',
                cursor: 'pointer', borderRadius: 4, fontSize: 12, color: '#0f172a'
              }}
            >
              <div style={{ fontWeight: 500 }}>{item.n} <span style={{ color: '#94a3b8', fontSize: 11 }}>({item.u})</span></div>
              <div style={{ color: '#64748b', fontSize: 11 }}>{item.r}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
