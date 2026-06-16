import { createSignal, createEffect, Show } from 'solid-js';
import { useNavigate } from '@solidjs/router';
import { api } from '../api';

export default function Notifications() {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState('all');

  createEffect(() => {
    loadNotifications();
  });

  const loadNotifications = async () => {
    setLoading(true);
    try {
      const data = await api.getNotifications(filter() === 'unread' ? 'unread' : '');
      setNotifications(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleMarkRead = async (id) => {
    try {
      await api.markNotificationRead(id);
      loadNotifications();
    } catch (e) {
      console.error(e);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.markAllNotificationsRead();
      loadNotifications();
    } catch (e) {
      console.error(e);
    }
  };

  const handleClick = (notification) => {
    if (!notification.is_read) {
      handleMarkRead(notification.id);
    }
    if (notification.order_id) {
      navigate(`/orders/${notification.order_id}`);
    }
  };

  return (
    <div>
      <div class="card">
        <div class="flex justify-between items-center mb-16">
          <h2 class="card-title" style={{ marginBottom: 0, paddingBottom: 0, borderBottom: 'none' }}>
            通知中心
          </h2>
          <div class="flex gap-8">
            <button
              class={`btn btn-sm ${filter() === 'all' ? 'btn-primary' : 'btn-default'}`}
              onClick={() => { setFilter('all'); loadNotifications(); }}
            >
              全部
            </button>
            <button
              class={`btn btn-sm ${filter() === 'unread' ? 'btn-primary' : 'btn-default'}`}
              onClick={() => { setFilter('unread'); loadNotifications(); }}
            >
              未读
            </button>
            <button class="btn btn-default btn-sm" onClick={handleMarkAllRead}>
              全部已读
            </button>
          </div>
        </div>

        <Show when={loading()}>
          <div style={{ textAlign: 'center', padding: '40px', color: '#999' }}>加载中...</div>
        </Show>

        <Show when={!loading()}>
          {notifications().length > 0 ? (
            notifications().map(notification => (
              <div
                class={`notification-item ${!notification.is_read ? 'unread' : ''}`}
                onClick={() => handleClick(notification)}
              >
                <div class="notification-title">
                  {!notification.is_read && (
                    <span style={{
                      display: 'inline-block',
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      background: '#ff4d4f',
                      marginRight: '8px',
                    }}></span>
                  )}
                  {notification.title}
                </div>
                <div class="notification-content">{notification.content}</div>
                <div class="notification-time">
                  {new Date(notification.created_at).toLocaleString('zh-CN')}
                </div>
              </div>
            ))
          ) : (
            <div style={{ textAlign: 'center', color: '#999', padding: '60px' }}>
              暂无通知
            </div>
          )}
        </Show>
      </div>
    </div>
  );
}

function useState(initial) {
  const [s, setS] = createSignal(initial);
  return [s, setS];
}
