import { useState, useEffect } from 'react';
import { useSetCurrentUser } from './ApiProvider';

const ACCOUNTS = [
  { id: 1, username: 'collector1', name: '张收样', role: '收样员' },
  { id: 2, username: 'engineer1', name: '李检测', role: '检测工程师' },
  { id: 3, username: 'director1', name: '王主任', role: '实验室主任' },
];

export default function LoginSelector() {
  const [selected, setSelected] = useState(null);
  const setCurrentUser = useSetCurrentUser();

  useEffect(() => {
    const user = localStorage.getItem('currentUser');
    if (user) {
      window.location.href = '/requisitions';
    }
  }, []);

  const handleLogin = (account) => {
    setSelected(account);
    setCurrentUser(account);
    window.location.href = '/requisitions';
  };

  const roleColor = {
    '收样员': '#2563eb',
    '检测工程师': '#ea580c',
    '实验室主任': '#16a34a',
  };

  return (
    <div style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      backgroundColor: '#f8fafc',
    }}>
      <div style={{
        backgroundColor: '#fff', borderRadius: '12px', padding: '40px',
        boxShadow: '0 2px 16px rgba(0,0,0,0.08)', width: '400px', textAlign: 'center',
      }}>
        <h1 style={{ fontSize: '20px', fontWeight: 700, marginBottom: '8px', color: '#1e293b' }}>
          食品检测机构
        </h1>
        <p style={{ fontSize: '14px', color: '#64748b', marginBottom: '32px' }}>
          试剂领用单管理系统
        </p>
        <p style={{ fontSize: '14px', color: '#475569', marginBottom: '16px' }}>选择登录账号</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {ACCOUNTS.map(a => (
            <button
              key={a.id}
              onClick={() => handleLogin(a)}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '14px 18px', border: '1px solid #e2e8f0', borderRadius: '8px',
                backgroundColor: '#fff', cursor: 'pointer', textAlign: 'left',
                transition: 'border-color 0.15s',
              }}
              onMouseEnter={e => e.currentTarget.style.borderColor = '#2563eb'}
              onMouseLeave={e => e.currentTarget.style.borderColor = '#e2e8f0'}
            >
              <div>
                <div style={{ fontSize: '15px', fontWeight: 600, color: '#1e293b' }}>{a.name}</div>
                <div style={{ fontSize: '12px', color: '#94a3b8' }}>{a.username}</div>
              </div>
              <span style={{
                padding: '2px 10px', borderRadius: '12px', fontSize: '12px', fontWeight: 500,
                backgroundColor: roleColor[a.role] + '18', color: roleColor[a.role],
              }}>{a.role}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
