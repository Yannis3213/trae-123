import { useState } from 'react';
import { login } from '../lib/api';

export default function LoginForm() {
  const [username, setUsername] = useState('registrar');
  const [password, setPassword] = useState('123456');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(username, password);
      window.location.href = '/';
    } catch (err: any) {
      setError(err.message || '登录失败');
    } finally {
      setLoading(false);
    }
  };

  const demoAccounts = [
    { user: 'registrar', name: '投诉处理登记员', desc: '负责签收、补正、批量导入' },
    { user: 'auditor', name: '投诉处理审核主管', desc: '负责办理补救措施、退回补正' },
    { user: 'reviewer', name: '酒店集团复核负责人', desc: '负责经理复盘、归档' },
  ];

  return (
    <div className="login-wrap">
      <div className="login-card">
        <h2>酒店集团投诉处理系统</h2>
        <p className="desc">批量导入后校验投诉处理单 · 责任链协同办理</p>

        <form onSubmit={onSubmit}>
          <div className="form-group">
            <label>用户名</label>
            <input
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
          {error && <div className="alert alert-error">{error}</div>}
          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', padding: '10px' }}
            disabled={loading}
          >
            {loading ? '登录中...' : '登 录'}
          </button>
        </form>

        <div className="demo-accounts">
          <h4>演示账号（密码均为 123456）</h4>
          {demoAccounts.map((d) => (
            <p key={d.user}>
              <strong>{d.user}</strong> - {d.name}（{d.desc}）
            </p>
          ))}
        </div>
      </div>
    </div>
  );
}
