import React, { useState } from 'react';
import { api, saveAuth, ROLE } from '../lib/api';

const DEMO_ACCOUNTS = [
  { username: 'dengji', name: '张登记', role: '尾货处理登记员', desc: '发起补正入口' },
  { username: 'shenhe', name: '李审核', role: '尾货处理审核主管', desc: '过程核验入口' },
  { username: 'fuhe', name: '王复核', role: '服装加工厂复核负责人', desc: '复核归档入口' },
];

export default function LoginIsland() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>('');

  const doLogin = async (u: string, p: string) => {
    setError('');
    setLoading(true);
    try {
      const res = await api('/api/auth/login', { body: { username: u, password: p }, noAuth: true });
      saveAuth(res.access_token, res.user);
      location.href = '/orders/';
    } catch (err: any) {
      setError(err.message || '登录失败');
    } finally {
      setLoading(false);
    }
  };

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!username || !password) { setError('请输入账号和密码'); return; }
    await doLogin(username, password);
  };

  const pick = (u: string) => doLogin(u, '123456');

  return (
    <form onSubmit={submit}>
      <div style={{ textAlign: 'center', marginBottom: 18 }}>
        <div style={{ width: 56, height: 56, margin: '0 auto 10px', borderRadius: 14, background: 'linear-gradient(135deg,#2563eb,#0ea5e9)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, fontWeight: 700 }}>服</div>
      </div>
      <div className="login-title">服装加工厂尾货处理单系统</div>
      <div className="login-sub">批量导入后校验 · 复盘线索 · 异常补正</div>

      {error && <div className="alert alert-danger" style={{ marginTop: 0 }}>{error}</div>}

      <div className="form-item mb-4">
        <label className="label">账号</label>
        <input className="input" value={username} onChange={e => setUsername(e.target.value)} placeholder="请输入账号" autoComplete="username" />
      </div>
      <div className="form-item mb-4">
        <label className="label">密码</label>
        <input className="input" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="请输入密码" autoComplete="current-password" />
      </div>
      <button className="btn btn-primary w-full" style={{ padding: '10px 16px', fontSize: 15 }} disabled={loading}>
        {loading ? '登录中...' : '登 录'}
      </button>

      <div className="divider-row">演示账号（点击一键登录）</div>
      {DEMO_ACCOUNTS.map((a, i) => (
        <div key={a.username} className="chip-account" onClick={() => pick(a.username)}>
          <span style={{ color: '#111827' }}>
            <b>{a.username}</b> / 123456 · {a.name}
          </span>
          <span className="text-muted">{a.role}</span>
        </div>
      ))}
    </form>
  );
}
