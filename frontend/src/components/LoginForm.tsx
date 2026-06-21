import { useState, useEffect } from 'react';
import { useAuth, getStoredUser } from './AuthContext';
import { ROLE_LABELS } from '../lib/api';

export function LoginForm() {
  const { login, loading } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const saved = getStoredUser();
    if (saved && typeof window !== 'undefined') {
      window.location.href = '/';
    }
  }, []);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await login(username, password);
      window.location.href = '/';
    } catch (err: any) {
      setError(err.message || '登录失败');
    }
  };

  const demoAccounts = [
    { u: 'registrar01', p: '123456', r: '处方登记员' },
    { u: 'auditor01', p: '123456', r: '处方审核主管' },
    { u: 'reviewer01', p: '123456', r: '连锁药房复核负责人' },
    { u: 'manager01', p: '123456', r: '区域经理' },
    { u: 'clerk01', p: '123456', r: '门店店员' },
    { u: 'pharmacist01', p: '123456', r: '执业药师' },
  ];

  return (
    <div style={styles.wrapper}>
      <div style={styles.card}>
        <div style={styles.header}>
          <div style={styles.logo}>💊</div>
          <h1 style={styles.title}>连锁药房-历史记录追溯处方订单系统</h1>
          <p style={styles.subtitle}>Pharmacy Prescription Tracing System</p>
        </div>

        <form onSubmit={onSubmit} style={styles.form}>
          <div style={styles.field}>
            <label style={styles.label}>用户名</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              style={styles.input}
              placeholder="请输入用户名"
              required
            />
          </div>
          <div style={styles.field}>
            <label style={styles.label}>密码</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={styles.input}
              placeholder="请输入密码"
              required
            />
          </div>
          {error && <div style={styles.error}>{error}</div>}
          <button type="submit" disabled={loading} style={styles.button}>
            {loading ? '登录中...' : '登 录'}
          </button>
        </form>

        <div style={styles.demoBox}>
          <div style={styles.demoTitle}>演示账号（点击填入）</div>
          <div style={styles.demoGrid}>
            {demoAccounts.map((d) => (
              <button
                key={d.u}
                type="button"
                onClick={() => {
                  setUsername(d.u);
                  setPassword(d.p);
                }}
                style={styles.demoBtn}
              >
                <div style={{ fontWeight: 600 }}>{d.r}</div>
                <div style={{ fontSize: 12, opacity: 0.8 }}>{d.u}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  wrapper: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'linear-gradient(135deg, #1e3a8a 0%, #3b82f6 50%, #06b6d4 100%)',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    background: '#fff',
    borderRadius: 16,
    boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
    padding: 36,
  },
  header: { textAlign: 'center', marginBottom: 28 },
  logo: { fontSize: 48, marginBottom: 8 },
  title: { fontSize: 20, fontWeight: 700, color: '#0f172a', margin: 0 },
  subtitle: { fontSize: 12, color: '#64748b', marginTop: 4, letterSpacing: 1 },
  form: { display: 'flex', flexDirection: 'column', gap: 16 },
  field: { display: 'flex', flexDirection: 'column', gap: 6 },
  label: { fontSize: 13, fontWeight: 600, color: '#334155' },
  input: {
    padding: '12px 14px',
    borderRadius: 8,
    border: '1px solid #cbd5e1',
    fontSize: 14,
    outline: 'none',
    transition: 'border-color 0.2s',
  },
  button: {
    marginTop: 8,
    padding: '13px',
    borderRadius: 8,
    border: 'none',
    background: 'linear-gradient(90deg, #2563eb, #0ea5e9)',
    color: '#fff',
    fontSize: 15,
    fontWeight: 600,
    cursor: 'pointer',
    letterSpacing: 2,
  },
  error: { background: '#fef2f2', color: '#dc2626', padding: '10px 12px', borderRadius: 8, fontSize: 13 },
  demoBox: { marginTop: 24, padding: 16, background: '#f8fafc', borderRadius: 10 },
  demoTitle: { fontSize: 13, fontWeight: 600, color: '#475569', marginBottom: 10 },
  demoGrid: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 },
  demoBtn: {
    padding: '10px 6px',
    borderRadius: 8,
    border: '1px solid #e2e8f0',
    background: '#fff',
    cursor: 'pointer',
    fontSize: 12,
    color: '#334155',
    textAlign: 'center',
  },
};
export default LoginForm;
