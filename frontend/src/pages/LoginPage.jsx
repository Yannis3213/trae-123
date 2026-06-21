import React, { useState } from 'react';
import { Form, Input, Button, Select, message } from 'antd';
import { UserOutlined, LockOutlined, TeamOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { authApi } from '../services/api.js';
import { useAuthStore } from '../store/auth.js';
import { UserRole, UserRoleLabels } from '../types/index.js';

const demoAccounts = [
  { role: UserRole.OPTOMETRIST, username: 'optometrist1', password: 'opt123456', name: '张明' },
  { role: UserRole.OPTOMETRIST, username: 'optometrist2', password: 'opt123456', name: '李芳' },
  { role: UserRole.OPHTHALMOLOGIST, username: 'doctor1', password: 'doc123456', name: '王医生' },
  { role: UserRole.OPHTHALMOLOGIST, username: 'doctor2', password: 'doc123456', name: '陈医生' },
  { role: UserRole.OPERATIONS_MANAGER, username: 'manager1', password: 'mgr123456', name: '刘主管' },
];

export default function LoginPage() {
  const navigate = useNavigate();
  const login = useAuthStore((s) => s.login);
  const [loading, setLoading] = useState(false);
  const [selectedRole, setSelectedRole] = useState('');

  const handleRoleSelect = (role) => {
    setSelectedRole(role);
  };

  const handleLogin = async (values) => {
    setLoading(true);
    try {
      const res = await authApi.login(values.username, values.password);
      if (res.success) {
        login(res.data.token, res.data.user);
        message.success('登录成功');
        setTimeout(() => navigate('/dashboard'), 300);
      }
    } catch (e) {
    } finally {
      setLoading(false);
    }
  };

  const filteredAccounts = selectedRole
    ? demoAccounts.filter((a) => a.role === selectedRole)
    : demoAccounts;

  return (
    <div className="login-wrapper">
      <div className="login-card">
        <h2 className="login-title">眼科诊所配镜订单系统</h2>
        <p className="login-subtitle">历史记录追溯 · 状态流转 · 批量处理</p>

        <Form
          layout="vertical"
          onFinish={handleLogin}
          initialValues={{ username: '', password: '' }}
          size="large"
        >
          <Form.Item label="选择角色" required>
            <Select
              placeholder="选择角色快速填写账号"
              allowClear
              value={selectedRole || undefined}
              onChange={handleRoleSelect}
              prefix={<TeamOutlined />}
              options={[
                { value: UserRole.OPTOMETRIST, label: UserRoleLabels[UserRole.OPTOMETRIST] },
                { value: UserRole.OPHTHALMOLOGIST, label: UserRoleLabels[UserRole.OPHTHALMOLOGIST] },
                { value: UserRole.OPERATIONS_MANAGER, label: UserRoleLabels[UserRole.OPERATIONS_MANAGER] },
              ]}
            />
          </Form.Item>

          <Form.Item
            label="用户名"
            name="username"
            rules={[{ required: true, message: '请输入用户名' }]}
          >
            <Input prefix={<UserOutlined />} placeholder="请输入用户名" />
          </Form.Item>

          <Form.Item
            label="密码"
            name="password"
            rules={[{ required: true, message: '请输入密码' }]}
          >
            <Input.Password prefix={<LockOutlined />} placeholder="请输入密码" />
          </Form.Item>

          {filteredAccounts.length > 0 && (
            <div className="demo-accounts" style={{ marginBottom: 20 }}>
              <h4>演示账号（点击自动填充）</h4>
              {filteredAccounts.map((acc, idx) => (
                <p
                  key={idx}
                  style={{ cursor: 'pointer' }}
                  onClick={() => {
                    const form = document.querySelector('form');
                    if (form) {
                      const evt = new Event('input', { bubbles: true });
                      const usernameInput = form.querySelector('input#username');
                      const passwordInput = form.querySelector('input#password');
                      if (usernameInput) {
                        usernameInput.value = acc.username;
                        usernameInput.dispatchEvent(evt);
                      }
                      if (passwordInput) {
                        passwordInput.value = acc.password;
                        passwordInput.dispatchEvent(evt);
                      }
                    }
                    message.info(`已选择：${acc.name}（${UserRoleLabels[acc.role]}）`);
                  }}
                >
                  <strong>{acc.name}</strong>（{UserRoleLabels[acc.role]}）
                  <br />
                  账号：<code>{acc.username}</code> / 密码：<code>{acc.password}</code>
                </p>
              ))}
            </div>
          )}

          <Form.Item>
            <Button type="primary" htmlType="submit" block loading={loading}>
              登录系统
            </Button>
          </Form.Item>
        </Form>
      </div>
    </div>
  );
}
