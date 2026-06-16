import { createSignal, createEffect } from 'solid-js';
import { useNavigate } from '@solidjs/router';
import { api, roleMap } from '../api';

export default function Header() {
  const navigate = useNavigate();
  const [user, setUser] = createSignal(null);
  const [unreadCount, setUnreadCount] = createSignal(0);

  createEffect(() => {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      setUser(JSON.parse(userStr));
      loadUnreadCount();
    }
  });

  const loadUnreadCount = async () => {
    try {
      const data = await api.getUnreadCount();
      setUnreadCount(data.count || 0);
    } catch (e) {
      console.error(e);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate('/login');
  };

  return (
    <div class="header">
      <div class="header-left">
        批量导入后校验理疗服务单
      </div>
      <div class="header-right">
        <div
          style={{ cursor: 'pointer', position: 'relative' }}
          onClick={() => navigate('/notifications')}
        >
          🔔 通知
          {unreadCount() > 0 && <span class="badge">{unreadCount() > 99 ? '99+' : unreadCount()}</span>}
        </div>
        <div class="user-info">
          <div class="user-avatar">
            {user() ? user().real_name?.charAt(0) : '?'}
          </div>
          <span>{user() ? user().real_name : ''}</span>
          <span class="text-muted text-sm">
            ({user() ? roleMap[user().role] || user().role : ''})
          </span>
        </div>
        <button class="logout-btn" onClick={handleLogout}>退出登录</button>
      </div>
    </div>
  );
}
