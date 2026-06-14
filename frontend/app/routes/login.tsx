import { useState } from 'react';
import { createFileRoute, useNavigate, useLocation } from '@tanstack/react-router';
import { useAuth } from '~/auth';

const DEMO_ACCOUNTS = [
  { role: '客服坐席', username: 'kefu01', password: '123456', realName: '张客服' },
  { role: '客服坐席', username: 'kefu02', password: '123456', realName: '李坐席' },
  { role: '安检主管', username: 'anjian01', password: '123456', realName: '王主管' },
  { role: '安检主管', username: 'anjian02', password: '123456', realName: '赵安检' },
  { role: '运营负责人', username: 'yunying01', password: '123456', realName: '陈运营' },
];

function LoginPageInner() {
  const [username, setUsername] = useState('kefu01');
  const [password, setPassword] = useState('123456');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const err = await login(username.trim(), password.trim());
    setLoading(false);
    if (err) {
      setError(err);
      return;
    }
    const from = (location as any).state?.from || '/';
    navigate({ to: from, replace: true });
  };

  const quickLogin = (u: string, p: string) => {
    setUsername(u);
    setPassword(p);
  };

  return (
    <div className="login-wrap">
      <div className="login-card">
        <h2 className="login-title">燃气服务公司</h2>
        <div className="login-sub">批量导入后校验换表申请系统 - 工作台</div>
        {error && <div className="login-error">{error}</div>}
        <form onSubmit={onSubmit}>
          <div className="login-field">
            <label>账号</label>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="请输入账号"
              autoFocus
            />
          </div>
          <div className="login-field">
            <label>密码</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
            />
          </div>
          <button type="submit" className="login-btn" disabled={loading}>
            {loading ? '登录中...' : '登 录'}
          </button>
        </form>
        <div className="accounts-hint">
          <b>演示账号（密码均为 123456）：</b>
          {DEMO_ACCOUNTS.map((a) => (
            <div
              key={a.username}
              className="account-line"
              onClick={() => quickLogin(a.username, a.password)}
              style={{ cursor: 'pointer' }}
            >
              <span>
                {a.role} · {a.realName}
              </span>
              <span style={{ color: '#2563eb' }}>{a.username}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export const Route = createFileRoute('/login')({
  component: LoginPageInner,
});
