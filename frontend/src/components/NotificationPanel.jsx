import { useState, useEffect, useRef } from 'react'
import { listNotifications, markNotificationRead } from '../api/client'
import './NotificationPanel.css'

export default function NotificationPanel() {
  const [notifications, setNotifications] = useState([])
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  function fetchNotifications() {
    listNotifications()
      .then((data) => setNotifications(data || []))
      .catch(() => {})
  }

  useEffect(() => {
    fetchNotifications()
    const timer = setInterval(fetchNotifications, 30000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    function handleClickOutside(e) {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const unreadCount = notifications.filter((n) => !n.is_read).length

  async function handleMarkRead(id) {
    try {
      await markNotificationRead(id)
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
      )
    } catch (err) {}
  }

  return (
    <div className="notification-panel" ref={ref}>
      <button className="notification-btn" onClick={() => setOpen(!open)}>
        🔔
        {unreadCount > 0 && <span className="notification-count">{unreadCount}</span>}
      </button>
      {open && (
        <div className="notification-dropdown">
          <h4>通知</h4>
          {notifications.length === 0 ? (
            <div className="notification-empty">暂无通知</div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`notification-item${n.is_read ? '' : ' unread'}`}
                onClick={() => !n.is_read && handleMarkRead(n.id)}
              >
                <div className="notif-title">{n.title || n.message}</div>
                <div className="notif-time">{n.created_at}</div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}
