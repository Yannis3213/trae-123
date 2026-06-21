import { useState } from 'react';
import type { User } from './utils.tsx';
import { useAuth, authHeaders } from './utils.tsx';

export default function Header({ active }: { active: string }) {
  const { user, logout, setUser, login } = useAuth();
  const [users, setUsers] = useState<Array<{ id: string; name: string; role: string; roleLabel: string; store_id: string | null }>>([]);
  const [showSwitch, setShowSwitch] = useState(false);

  const navs = [
    { key: 'home', label: '首页队列', href: '/' },
    { key: 'workbench', label: '补货申请工作台', href: '/workbench' },
    { key: 'stores', label: '门店补货', href: '/stores' },
    { key: 'deliveries', label: '配送确认', href: '/deliveries' },
    { key: 'stockouts', label: '缺货跟踪', href: '/stockouts' },
  ];

  const openSwitch = async () => {
    if (users.length === 0 && user) {
      const r = await fetch('/api/users', { headers: authHeaders(user) });
      const list = await r.json();
      setUsers(list);
    }
    setShowSwitch(true);
  };

  const switchTo = async (u: any) => {
    try {
      const r = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: u.username, password: '123456' }),
      });
      const data = await r.json();
      if (r.ok) {
        localStorage.setItem('replenishment_user', JSON.stringify(data));
        setUser(data);
        setShowSwitch(false);
        window.location.reload();
      }
    } catch {}
  };

  if (!user) return null;

  return (
    <div className="header">
      <div style={{ display: 'flex', alignItems: 'center', gap: 32 }}>
        <h1>🏪 便利店连锁·补货申请追溯系统</h1>
        <nav className="nav">
          {navs.map((n) => (
            <a key={n.key} href={n.href} className={active === n.key ? 'active' : ''}>{n.label}</a>
          ))}
        </nav>
      </div>
      <div className="user-info">
        <span>👤 {user.name}</span>
        <span className="role-tag">{user.roleLabel}</span>
        <button className="btn btn-sm" style={{ background: 'rgba(255,255,255,.15)', color: '#fff', border: 'none' }} onClick={openSwitch}>
          🔄 角色切换
        </button>
        <button className="btn btn-sm" style={{ background: 'rgba(255,255,255,.15)', color: '#fff', border: 'none' }} onClick={logout}>
          退出
        </button>
      </div>

      {showSwitch && (
        <div className="modal-mask" onClick={() => setShowSwitch(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>切换演示角色</h3>
            <p style={{ fontSize: 13, color: '#8c8c8c', marginBottom: 14 }}>用于模拟不同岗位查看系统效果（演示环境自动使用密码 123456）</p>
            <table>
              <thead>
                <tr>
                  <th>姓名</th>
                  <th>角色</th>
                  <th>所属门店</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>{u.name}</td>
                    <td><span className={`tag ${u.role === 'reviewer' ? 'tag-revisit' : u.role === 'supervisor' ? 'tag-handling' : u.role === 'registrar' ? 'tag-pending' : 'tag-archived'}`}>{u.roleLabel}</span></td>
                    <td>{u.store_id || '-总部'}</td>
                    <td>
                      <button className="btn btn-primary btn-sm" onClick={() => switchTo(u)}>切换</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="modal-actions">
              <button className="btn" onClick={() => setShowSwitch(false)}>关闭</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
