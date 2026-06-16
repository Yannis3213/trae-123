import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { showToast } from '../components/Toast';
import Toast from '../components/Toast';

const DEMO_ACCOUNTS = [
  { username: 'registrar1', name: '张登记', role: '看车预约登记员', password: '123456' },
  { username: 'auditor1', name: '李审核', role: '看车预约审核主管', password: '123456' },
  { username: 'reviewer1', name: '王复核', role: '二手车交易平台复核负责人', password: '123456' },
  { username: 'consultant1', name: '陈顾问', role: '车源顾问', password: '123456' },
  { username: 'appraiser1', name: '刘评估', role: '评估师', password: '123456' },
  { username: 'manager1', name: '赵经理', role: '门店经理', password: '123456' },
];

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!username || !password) {
      showToast('请输入用户名和密码', 'warning');
      return;
    }
    setLoading(true);
    try {
      await login(username, password);
      showToast('登录成功', 'success');
    } catch (e) {
      showToast(e.response?.data?.error || '登录失败', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLogin = async (uname) => {
    setLoading(true);
    try {
      await login(uname, '123456');
      showToast('登录成功', 'success');
    } catch (e) {
      showToast(e.response?.data?.error || '登录失败', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-card">
        <h1 className="login-title">🚗 二手车交易平台</h1>
        <p className="login-subtitle">月底集中处理看车预约单系统</p>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>用户名</label>
            <input
              type="text"
              value={username}
              onChange={e => setUsername(e.target.value)}
              placeholder="请输入用户名"
              disabled={loading}
            />
          </div>
          <div className="form-group">
            <label>密码</label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="请输入密码"
              disabled={loading}
            />
          </div>
          <button type="submit" className="primary login-btn" disabled={loading}>
            {loading ? '登录中...' : '登 录'}
          </button>
        </form>

        <div className="demo-accounts">
          <h4>演示账号（点击快速登录）</h4>
          <ul>
            {DEMO_ACCOUNTS.map(acc => (
              <li key={acc.username}>
                <button
                  className="default"
                  style={{ width: '100%', justifyContent: 'space-between', padding: '6px 12px', margin: '2px 0', fontSize: '12px' }}
                  onClick={() => handleQuickLogin(acc.username)}
                  disabled={loading}
                >
                  <span style={{ fontWeight: 500 }}>{acc.name}</span>
                  <span style={{ color: '#8c8c8c', fontSize: '11px' }}>{acc.role}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <Toast />
    </div>
  );
}
