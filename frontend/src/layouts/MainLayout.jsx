import React from 'react'
import { Layout, Menu, Avatar, Dropdown, Badge, Button, Drawer, Space } from 'antd'
import {
  UnorderedListOutlined,
  BellOutlined,
  BarChartOutlined,
  ExportOutlined,
  UserOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
} from '@ant-design/icons'
import { useNavigate, useLocation, Outlet } from 'react-router-dom'
import { getUser, removeToken, getToken } from '../utils/auth.js'
import { ROLE_MAP, API_PATHS } from '../utils/constants.js'
import { getMe } from '../api/index.js'
import StatisticsPanel from '../components/StatisticsPanel.jsx'
import NotificationPanel from '../components/NotificationPanel.jsx'

const { Header, Sider, Content } = Layout

function MainLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const [collapsed, setCollapsed] = React.useState(false)
  const [statisticsVisible, setStatisticsVisible] = React.useState(false)
  const [notificationVisible, setNotificationVisible] = React.useState(false)
  const [unreadCount, setUnreadCount] = React.useState(0)
  const [user, setUserState] = React.useState(getUser())

  React.useEffect(() => {
    const fetchUser = async () => {
      try {
        if (getToken()) {
          const res = await getMe()
          if (res) {
            setUserState(res)
          }
        }
      } catch (e) {
      }
    }
    fetchUser()
  }, [])

  const handleExport = () => {
    window.open(`/api${API_PATHS.actions.exportDownload}`, '_blank')
  }

  const menuItems = [
    {
      key: '/tasks',
      icon: <UnorderedListOutlined />,
      label: '任务办理',
    },
    {
      key: 'statistics',
      icon: <BarChartOutlined />,
      label: '统计',
    },
    {
      key: 'notification',
      icon: (
        <Badge count={unreadCount} size="small">
          <BellOutlined />
        </Badge>
      ),
      label: '通知',
    },
    {
      key: 'export',
      icon: <ExportOutlined />,
      label: '导出',
    },
  ]

  const handleMenuClick = ({ key }) => {
    if (key === '/tasks') {
      navigate(key)
    } else if (key === 'statistics') {
      setStatisticsVisible(true)
    } else if (key === 'notification') {
      setNotificationVisible(true)
    } else if (key === 'export') {
      handleExport()
    }
  }

  const handleLogout = () => {
    removeToken()
    navigate('/login')
  }

  const roleLabel = user?.role ? ROLE_MAP[user.role]?.label || user.role : ''
  const displayName = user?.name || user?.username || '用户'

  const userMenu = [
    {
      key: 'profile',
      icon: <UserOutlined />,
      label: displayName,
      disabled: true,
    },
    {
      key: 'role',
      label: `角色：${roleLabel || '未知'}`,
      disabled: true,
    },
    { type: 'divider' },
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      label: '退出登录',
      onClick: handleLogout,
    },
  ]

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider
        trigger={null}
        collapsible
        collapsed={collapsed}
        width={220}
        theme="dark"
      >
        <div className="logo">
          <span className="logo-text">{collapsed ? '水产' : '水产养殖基地系统'}</span>
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[location.pathname]}
          items={menuItems}
          onClick={handleMenuClick}
        />
      </Sider>
      <Layout>
        <Header className="layout-header">
          <Button
            type="text"
            icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
            onClick={() => setCollapsed(!collapsed)}
            className="collapse-btn"
          />
          <div className="header-right">
            <Space size={16}>
              <Badge count={unreadCount} size="small">
                <Button
                  type="text"
                  icon={<BellOutlined />}
                  onClick={() => setNotificationVisible(true)}
                />
              </Badge>
              <Dropdown menu={{ items: userMenu }} placement="bottomRight">
                <Space className="user-info">
                  <Avatar icon={<UserOutlined />} />
                  <span className="username">{displayName}</span>
                  {roleLabel && <span className="user-role">{roleLabel}</span>}
                </Space>
              </Dropdown>
            </Space>
          </div>
        </Header>
        <Content className="layout-content">
          <Outlet />
        </Content>
      </Layout>

      <Drawer
        title="统计面板"
        placement="right"
        width={520}
        onClose={() => setStatisticsVisible(false)}
        open={statisticsVisible}
      >
        <StatisticsPanel />
      </Drawer>

      <Drawer
        title="通知列表"
        placement="right"
        width={480}
        onClose={() => setNotificationVisible(false)}
        open={notificationVisible}
      >
        <NotificationPanel onUnreadChange={setUnreadCount} />
      </Drawer>
    </Layout>
  )
}

export default MainLayout
