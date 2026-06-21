import { useState } from 'react';
import { useAuth } from './utils.tsx';

export default function Login() {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setLoading(true);
    try {
      await login(username, password);
      window.location.reload();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-box">
        <h2>便利店连锁</h2>
        <div className="sub">历史记录追溯·补货申请系统</div>
        <form onSubmit={submit}>
          <div className="form-row">
            <label>账号</label>
            <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="请输入账号" autoFocus />
          </div>
          <div className="form-row">
            <label>密码</label>
            <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="请输入密码" />
          </div>
          {err && <div className="error-box">{err}</div>}
          <button className="btn btn-primary" style={{ width: '100%', padding: '10px' }} disabled={loading}>
            {loading ? '登录中...' : '登 录'}
          </button>
        </form>
        <div className="login-tip">
          <strong>演示账号：</strong><br />
          补货登记员：registrar01 / 123456<br />
          补货审核主管：supervisor01 / 123456<br />
          连锁复核负责人：reviewer01 / 123456<br />
          营运督导：ops_supervisor / 123456<br />
          门店店长：store_manager / 123456
        </div>
      </div>
    </div>
  );
}
