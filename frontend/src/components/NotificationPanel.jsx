import React from 'react'
import { List, Tag, Badge, Empty, Button, Space, Spin } from 'antd'
import {
  ExclamationCircleOutlined,
  CheckCircleOutlined,
  InfoCircleOutlined,
  WarningOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { getNotifications, markNotificationRead } from '../api/index.js'

const typeConfig = {
  warning: {
    color: 'gold',
    icon: <WarningOutlined style={{ color: '#faad14' }} />,
    label: '提醒',
  },
  error: {
    color: 'red',
    icon: <ExclamationCircleOutlined style={{ color: '#ff4d4f' }} />,
    label: '错误',
  },
  success: {
    color: 'green',
    icon: <CheckCircleOutlined style={{ color: '#52c41a' }} />,
    label: '成功',
  },
  info: {
    color: 'blue',
    icon: <InfoCircleOutlined style={{ color: '#1890ff' }} />,
    label: '通知',
  },
}

function NotificationPanel({ onUnreadChange }) {
  const [loading, setLoading] = React.useState(false)
  const [notifications, setNotifications] = React.useState([])

  const fetchData = React.useCallback(async () => {
    setLoading(true)
    try {
      const res = await getNotifications({ only_unread: false })
      const list = Array.isArray(res) ? res : (res?.items || res?.list || [])
      setNotifications(list)
      const unread = list.filter((n) => !n.is_read && !n.read).length
      if (onUnreadChange) {
        onUnreadChange(unread)
      }
    } catch (e) {
    } finally {
      setLoading(false)
    }
  }, [onUnreadChange])

  React.useEffect(() => {
    fetchData()
  }, [fetchData])

  const handleMarkRead = async (id) => {
    try {
      await markNotificationRead(id)
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true, read: true } : n))
      )
      const list = notifications.map((n) => (n.id === id ? { ...n, is_read: true, read: true } : n))
      const unread = list.filter((n) => !n.is_read && !n.read).length
      if (onUnreadChange) {
        onUnreadChange(unread)
      }
    } catch (e) {
    }
  }

  const handleMarkAllRead = async () => {
    try {
      const unreadItems = notifications.filter((n) => !n.is_read && !n.read)
      for (const item of unreadItems) {
        await markNotificationRead(item.id)
      }
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, is_read: true, read: true }))
      )
      if (onUnreadChange) {
        onUnreadChange(0)
      }
    } catch (e) {
    }
  }

  const unreadCount = notifications.filter((n) => !n.is_read && !n.read).length

  if (loading) {
    return (
      <div className="spin-container">
        <Spin />
      </div>
    )
  }

  return (
    <div className="notification-panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <span>
          共 <Badge count={notifications.length} showZero /> 条，
          未读 <Badge count={unreadCount} /> 条
        </span>
        <Space>
          <Button size="small" type="link" onClick={handleMarkAllRead} disabled={unreadCount === 0}>
            全部标为已读
          </Button>
          <Button size="small" type="link" onClick={fetchData}>
            刷新
          </Button>
        </Space>
      </div>
      {notifications.length > 0 ? (
        <List
          itemLayout="horizontal"
          dataSource={notifications}
          renderItem={(item) => {
            const isRead = item.is_read || item.read
            const itemType = item.type || 'info'
            const conf = typeConfig[itemType] || typeConfig.info
            const timeStr = item.created_at ? dayjs(item.created_at).format('YYYY-MM-DD HH:mm') : (item.time || '')
            return (
              <List.Item
                key={item.id}
                className={!isRead ? 'unread-item' : ''}
                actions={!isRead ? [
                  <Button type="link" size="small" onClick={() => handleMarkRead(item.id)}>
                    标为已读
                  </Button>
                ] : null}
              >
                <List.Item.Meta
                  avatar={conf.icon}
                  title={
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>
                        {!isRead && <Badge status="processing" style={{ marginRight: 6 }} />}
                        <strong>{item.title}</strong>
                        <Tag color={conf.color} style={{ marginLeft: 8 }}>{conf.label}</Tag>
                      </span>
                      <span style={{ color: '#999', fontWeight: 'normal', fontSize: 12 }}>
                        {timeStr}
                      </span>
                    </div>
                  }
                  description={item.content || item.message}
                />
              </List.Item>
            )
          }}
        />
      ) : (
        <Empty description="暂无通知" />
      )}
    </div>
  )
}

export default NotificationPanel
