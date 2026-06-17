import { useEffect, useState } from 'react';
import { getNotifications, markNotificationRead } from '../api';

export default function NotificationPanel({ embedded = false }) {
  const [notifications, setNotifications] = useState([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    getNotifications()
      .then((data) => setNotifications(Array.isArray(data) ? data : []))
      .catch(() => {});
  }, []);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  async function handleMarkRead(id) {
    try {
      await markNotificationRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n))
      );
    } catch {}
  }

  if (embedded) {
    if (notifications.length === 0) {
      return <p style={{ color: '#7f8c8d', fontSize: 14 }}>暂无通知</p>;
    }
    return (
      <div>
        {notifications.slice(0, 5).map((n) => (
          <div
            key={n.id}
            className={`notification-item ${n.is_read ? '' : 'unread'}`}
            onClick={() => !n.is_read && handleMarkRead(n.id)}
          >
            <div className="msg">{n.message}</div>
            <div className="time">{(n.created_at || '').slice(0, 16).replace('T', ' ')}</div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="notification-panel">
      <div className="notification-bell" onClick={() => setOpen(!open)}>
        &#x1F514;
        {unreadCount > 0 && <span className="count">{unreadCount}</span>}
      </div>
      {open && (
        <div className="notification-dropdown">
          <div className="header">通知 ({unreadCount} 条未读)</div>
          {notifications.length === 0 ? (
            <div style={{ padding: 16, color: '#7f8c8d', textAlign: 'center' }}>
              暂无通知
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`notification-item ${n.is_read ? '' : 'unread'}`}
                onClick={() => !n.is_read && handleMarkRead(n.id)}
              >
                <div className="msg">{n.message}</div>
                <div className="time">{(n.created_at || '').slice(0, 16).replace('T', ' ')}</div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
