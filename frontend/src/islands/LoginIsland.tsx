import { useState } from 'react';
import { api, store } from '../lib/api';
import { useAppStore } from '../lib/store';
import { ROLE_LABEL } from '../types';

const DEMO_ACCOUNTS = [
  { role: '客服坐席', username: 'agent_zhang', password: '123456' },
  { role: '客服坐席', username: 'agent_wang', password: '123456' },
  { role: '质检主管', username: 'qc_liu', password: '123456' },
  { role: '质检主管', username: 'qc_chen', password: '123456' },
  { role: '客服经理', username: 'manager_zhao', password: '123456' },
  { role: '管理员', username: 'admin_li', password: '123456' },
];

export default function LoginIsland() {
  const [username, setUsername] = useState('agent_zhang');
  const [password, setPassword] = useState('123456');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const showToast = useAppStore(s => s.showToast);
  const setUser = useAppStore(s => s.setUser);

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!username || !password) return setError('请输入账号密码');
    setLoading(true);
    setError('');
    try {
      const r = await api.login(username, password);
      setUser(r.user);
      showToast('success', `欢迎回来，${r.user.displayName}（${ROLE_LABEL[r.user.role]}）`);
      setTimeout(() => { window.location.href = '/dashboard'; }, 400);
    } catch (err: any) {
      setError(err.message || '登录失败');
      showToast('error', err.message || '登录失败');
    } finally {
      setLoading(false);
    }
  };

  const useAccount = (u: string, p: string) => {
    setUsername(u);
    setPassword(p);
    setTimeout(() => submit(), 0);
  };

  return (
    <div className="login-wrap">
      <div className="login-box">
        <div style={{ marginBottom: 20 }}>
          <div style={{ fontSize: 28, marginBottom: 4 }}>📞</div>
          <h1>客服呼叫中心</h1>
          <div className="sub">月底集中处理知识修订单系统 · 三段流程：登记 → 核验 → 归档</div>
        </div>

        <form onSubmit={submit}>
          <label>账号</label>
          <input value={username} onChange={e => setUsername(e.target.value)} placeholder="用户名" />
          <label>密码</label>
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="6位以上密码" />
          {error && <div style={{ color: '#991b1b', fontSize: 12, marginTop: 10, padding: '8px 12px', background: '#fef2f2', borderRadius: 6 }}>{error}</div>}
          <div style={{ marginTop: 18 }}>
            <button className="primary block" type="submit" disabled={loading}>{loading ? '登录中…' : '登录'}</button>
          </div>
        </form>

        <div className="account-list">
          <h4>🎯 演示账号（点击一键登录）</h4>
          <ul>
            {DEMO_ACCOUNTS.map(a => (
              <li key={a.username} style={{ cursor: 'pointer' }} onClick={() => useAccount(a.username, a.password)}>
                <span className="tag" style={{ marginRight: 8 }}>{a.role}</span>
                <code>{a.username}</code> / <code>{a.password}</code>
              </li>
            ))}
          </ul>
        </div>

        <div className="banner warn" style={{ marginTop: 16, fontSize: 12 }}>
          <div>
            <strong>异常入口说明：</strong><br />
            • <a href="/exceptions/missing-evidence" target="_blank">缺证据演示</a>
            • <a href="/exceptions/role-violation" target="_blank">越权演示</a>
            • <a href="/exceptions/old-version" target="_blank">旧版本冲突</a>
            • <a href="/exceptions/status-conflict" target="_blank">状态冲突</a>
          </div>
        </div>
      </div>
    </div>
  );
}
