import { h } from 'preact';
import { useState } from 'preact/hooks';
import { auth } from '../api';

const styles = {
  container: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'linear-gradient(135deg, #1a365d 0%, #2a4a7f 100%)',
  },
  card: {
    background: '#fff',
    borderRadius: 12,
    padding: '40px 36px',
    width: 400,
    boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
  },
  title: {
    fontSize: 22,
    fontWeight: 700,
    color: '#1a365d',
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 13,
    color: '#718096',
    textAlign: 'center',
    marginBottom: 32,
  },
  field: { marginBottom: 20 },
  label: { display: 'block', fontSize: 13, fontWeight: 600, color: '#4a5568', marginBottom: 6 },
  input: {
    width: '100%',
    padding: '10px 14px',
    fontSize: 14,
    border: '1px solid #e2e8f0',
    borderRadius: 8,
    outline: 'none',
    boxSizing: 'border-box',
  },
  button: {
    width: '100%',
    padding: '12px 0',
    fontSize: 15,
    fontWeight: 600,
    color: '#fff',
    background: '#1a365d',
    border: 'none',
    borderRadius: 8,
    cursor: 'pointer',
    marginTop: 8,
  },
  error: { color: '#e53e3e', fontSize: 13, textAlign: 'center', marginBottom: 12 },
  hints: {
    marginTop: 28,
    padding: '14px 16px',
    background: '#f7fafc',
    borderRadius: 8,
    border: '1px solid #e2e8f0',
  },
  hintsTitle: { fontSize: 12, fontWeight: 600, color: '#718096', marginBottom: 8 },
  hintItem: { fontSize: 12, color: '#a0aec0', lineHeight: 1.8 },
};

export default function Login({ onLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await auth.login(username, password);
      onLogin(res.user);
    } catch (err) {
      setError(err.message || '登录失败，请检查用户名和密码');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <div style={styles.title}>街道办事处-批量导入后校验志愿服务单</div>
        <div style={styles.subtitle}>用户登录</div>
        {error && <div style={styles.error}>{error}</div>}
        <form onSubmit={handleSubmit}>
          <div style={styles.field}>
            <label style={styles.label}>用户名</label>
            <input style={styles.input} type="text" value={username} onInput={(e) => setUsername(e.target.value)} placeholder="请输入用户名" autoFocus />
          </div>
          <div style={styles.field}>
            <label style={styles.label}>密码</label>
            <input style={styles.input} type="password" value={password} onInput={(e) => setPassword(e.target.value)} placeholder="请输入密码" />
          </div>
          <button style={styles.button} type="submit" disabled={loading}>
            {loading ? '登录中...' : '登 录'}
          </button>
        </form>
        <div style={styles.hints}>
          <div style={styles.hintsTitle}>演示账号（密码均为 123456）</div>
          <div style={styles.hintItem}>社区专干：community1</div>
          <div style={styles.hintItem}>社区专干：community2</div>
          <div style={styles.hintItem}>街道科员：street1</div>
          <div style={styles.hintItem}>分管领导：leader1</div>
        </div>
      </div>
    </div>
  );
}
