import { useEffect } from 'react';
import { useAppStore } from '../lib/store';
import { api } from '../lib/api';
import { ROLE_LABEL } from '../types';

const NAV = [
  { href: '/dashboard', label: '工作台', key: 'dashboard' },
  { href: '/orders', label: '修订单列表', key: 'orders' },
  { href: '/queue', label: '月底队列', key: 'queue' },
  { href: '/audit', label: '审计轨迹', key: 'audit' },
];

export default function HeaderIsland({ current = '' }: { current?: string }) {
  const user = useAppStore(s => s.user);
  const setUser = useAppStore(s => s.setUser);
  const showToast = useAppStore(s => s.showToast);
  const bumpTick = useAppStore(s => s.bumpTick);

  useEffect(() => {
    if (!user) {
      api.me().then(u => setUser(u)).catch(() => {
        if (!['/'].includes(window.location.pathname)) {
          showToast('error', '登录已过期，请重新登录');
          setTimeout(() => { window.location.href = '/'; }, 600);
        }
      });
    }
  }, []);

  const logout = async () => {
    await api.logout();
    setUser(null);
    showToast('info', '已安全登出');
    setTimeout(() => { window.location.href = '/'; }, 300);
  };

  const refresh = () => {
    bumpTick();
    showToast('info', '已刷新列表/详情/统计口径');
  };

  return (
    <header className="header">
      <div className="header-inner">
        <div className="brand">
          <div className="logo">📞</div>
          <div>
            <div>客服呼叫中心</div>
            <div style={{ fontSize: 10, opacity: 0.8 }}>月底集中处理知识修订单</div>
          </div>
        </div>

        <nav>
          {NAV.map(n => (
            <a key={n.key} href={n.href} className={current === n.key ? 'active' : ''}>{n.label}</a>
          ))}
          <a onClick={refresh} style={{ cursor: 'pointer' }} title="刷新同口径数据">🔄 刷新</a>
        </nav>

        {user ? (
          <div className="user-box">
            <span className="role-tag">{ROLE_LABEL[user.role]}</span>
            <span>{user.displayName}</span>
            <button style={{ padding: '4px 12px', fontSize: 12, background: 'rgba(255,255,255,0.15)', border: '1px solid rgba(255,255,255,0.3)', color: '#fff' }} onClick={logout}>退出</button>
          </div>
        ) : (
          <div className="user-box">
            <a href="/" style={{ color: '#fff' }}>请登录</a>
          </div>
        )}
      </div>
    </header>
  );
}
