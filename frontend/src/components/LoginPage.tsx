import React, { useState } from 'react';
import { request, saveAuth, ROLE_LABELS } from '../utils/api';

interface LoginPageProps {
  onLoginSuccess: () => void;
}

const DEMO_ACCOUNTS = [
  { role: 'dept_secretary', username: 'dept_secretary_01', password: '123456', name: '张秘书（心内科）' },
  { role: 'dept_secretary', username: 'dept_secretary_02', password: '123456', name: '李秘书（神经内科）' },
  { role: 'qc_doctor', username: 'qc_doctor_01', password: '123456', name: '王质控（医务部）' },
  { role: 'qc_doctor', username: 'qc_doctor_02', password: '123456', name: '赵质控（医务部）' },
  { role: 'medical_director', username: 'director_01', password: '123456', name: '孙主任（医务部主任）' }
];

export default function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || !password) {
      setError('请输入用户名和密码');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await request<any>('/api/auth/login', {
        method: 'POST',
        body: { username, password }
      });
      saveAuth(data.token, data.user);
      onLoginSuccess();
    } catch (err: any) {
      setError(err.message || '登录失败');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLogin = (acc: typeof DEMO_ACCOUNTS[0]) => {
    setUsername(acc.username);
    setPassword(acc.password);
  };

  const groupedAccounts = DEMO_ACCOUNTS.reduce((acc, curr) => {
    if (!acc[curr.role]) acc[curr.role] = [];
    acc[curr.role].push(curr);
    return acc;
  }, {} as Record<string, typeof DEMO_ACCOUNTS>);

  return (
    <div style={styles.container}>
      <div style={styles.loginCard}>
        <div style={styles.header}>
          <div style={styles.logoIcon}>🏥</div>
          <h1 style={styles.title}>三甲医院医务部</h1>
          <p style={styles.subtitle}>历史记录追溯会诊申请单系统</p>
        </div>

        <form onSubmit={handleSubmit} style={styles.form}>
          <div style={styles.inputGroup}>
            <label style={styles.label}>用户名</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="请输入用户名"
              style={styles.input}
              autoComplete="username"
            />
          </div>

          <div style={styles.inputGroup}>
            <label style={styles.label}>密码</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
              style={styles.input}
              autoComplete="current-password"
            />
          </div>

          {error && <div style={styles.error}>{error}</div>}

          <button type="submit" disabled={loading} style={styles.submitBtn}>
            {loading ? '登录中...' : '登 录'}
          </button>
        </form>

        <div style={styles.quickLogin}>
          <div style={styles.quickTitle}>演示账号快捷登录（点击即可填入）</div>
          {Object.keys(groupedAccounts).map(role => (
            <div key={role} style={styles.roleGroup}>
              <div style={styles.roleLabel}>{ROLE_LABELS[role]}</div>
              <div style={styles.accountList}>
                {groupedAccounts[role].map(acc => (
                  <button
                    key={acc.username}
                    type="button"
                    onClick={() => handleQuickLogin(acc)}
                    style={{
                      ...styles.accountBtn,
                      background: username === acc.username ? '#0066cc' : '#fff',
                      color: username === acc.username ? '#fff' : '#333'
                    }}
                  >
                    {acc.name}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'linear-gradient(135deg, #1e3c72 0%, #2a5298 100%)',
    padding: '20px'
  },
  loginCard: {
    background: '#fff',
    borderRadius: '12px',
    padding: '40px',
    width: '100%',
    maxWidth: '480px',
    boxShadow: '0 20px 60px rgba(0,0,0,0.3)'
  },
  header: {
    textAlign: 'center',
    marginBottom: '32px'
  },
  logoIcon: {
    fontSize: '56px',
    marginBottom: '8px'
  },
  title: {
    fontSize: '22px',
    fontWeight: 600,
    color: '#1a1a1a',
    marginBottom: '6px'
  },
  subtitle: {
    fontSize: '14px',
    color: '#666'
  },
  form: {
    marginBottom: '24px'
  },
  inputGroup: {
    marginBottom: '18px'
  },
  label: {
    display: 'block',
    fontSize: '13px',
    color: '#555',
    marginBottom: '6px',
    fontWeight: 500
  },
  input: {
    width: '100%',
    padding: '12px 14px',
    border: '1px solid #dcdfe6',
    borderRadius: '8px',
    fontSize: '14px',
    outline: 'none',
    transition: 'border-color 0.2s'
  },
  error: {
    padding: '10px 12px',
    background: '#fef0f0',
    color: '#f56c6c',
    borderRadius: '6px',
    fontSize: '13px',
    marginBottom: '16px'
  },
  submitBtn: {
    width: '100%',
    padding: '13px',
    background: 'linear-gradient(90deg, #0066cc 0%, #0052a3 100%)',
    color: '#fff',
    border: 'none',
    borderRadius: '8px',
    fontSize: '15px',
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'opacity 0.2s'
  },
  quickLogin: {
    borderTop: '1px solid #f0f0f0',
    paddingTop: '20px'
  },
  quickTitle: {
    fontSize: '13px',
    color: '#999',
    marginBottom: '14px'
  },
  roleGroup: {
    marginBottom: '12px'
  },
  roleLabel: {
    fontSize: '12px',
    color: '#666',
    marginBottom: '6px',
    fontWeight: 500
  },
  accountList: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '8px'
  },
  accountBtn: {
    padding: '6px 12px',
    border: '1px solid #dcdfe6',
    borderRadius: '6px',
    fontSize: '12px',
    cursor: 'pointer',
    transition: 'all 0.2s'
  }
};
