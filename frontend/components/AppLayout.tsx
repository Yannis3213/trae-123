'use client';

import React, { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Dropdown, Space, Typography, Badge, Avatar } from 'antd';
import {
  UserOutlined,
  LogoutOutlined,
  FileTextOutlined,
  BellOutlined,
  SwapOutlined,
} from '@ant-design/icons';
import { useAuth } from '@/lib/auth';
import { ROLE_LABELS, Role } from '@/lib/types';

const { Text } = Typography;

export default function AppLayout({ children }: { children: ReactNode }) {
  const { user, logout, switchRole } = useAuth();
  const router = useRouter();

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  const roleItems = Object.entries(ROLE_LABELS).map(([key, label]) => ({
    key,
    label: (
      <span onClick={() => switchRole(key)}>
        {user?.role === key ? '✓ ' : ''}
        {label}
      </span>
    ),
  }));

  return (
    <div className="layout">
      <div className="layout-header">
        <Space>
          <FileTextOutlined style={{ fontSize: 24, color: '#1890ff' }} />
          <h1 className="layout-title">法务服务中心-月底集中处理合同审查单系统</h1>
        </Space>

        <div className="user-info">
          {user && (
            <>
              <Dropdown menu={{ items: roleItems }} placement="bottomRight">
                <Button size="small" icon={<SwapOutlined />}>
                  切换角色：{user.role_name}
                </Button>
              </Dropdown>

              <Badge count={0}>
                <Button type="text" icon={<BellOutlined />}>
                  预警
                </Button>
              </Badge>

              <Dropdown
                menu={{
                  items: [
                    {
                      key: 'profile',
                      label: (
                        <div>
                          <Text strong>{user.username}</Text>
                          <br />
                          <Text type="secondary">{user.role_name}</Text>
                        </div>
                      ),
                      disabled: true,
                    },
                    { type: 'divider' },
                    {
                      key: 'logout',
                      icon: <LogoutOutlined />,
                      label: '退出登录',
                      onClick: handleLogout,
                    },
                  ],
                }}
                placement="bottomRight"
              >
                <Space style={{ cursor: 'pointer' }}>
                  <Avatar icon={<UserOutlined />} />
                  <Text>{user.username}</Text>
                </Space>
              </Dropdown>
            </>
          )}
        </div>
      </div>

      <div className="layout-content">{children}</div>
    </div>
  );
}
