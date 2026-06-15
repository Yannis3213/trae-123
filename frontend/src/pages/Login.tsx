import React, { useState } from 'react';
import { Form, Input, Button, Card, message, Select } from 'antd';
import { UserOutlined, LockOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { loginApi } from '../api';
import { useAuthStore, UserRole, ROLE_NAMES } from '../store/auth';

const DEMO_ACCOUNTS: { username: string; role: UserRole; password: string }[] = [
  { username: 'manager', role: 'account_manager', password: 'Pass@1234' },
  { username: 'registrar', role: 'invitation_registrar', password: 'Pass@1234' },
  { username: 'supervisor', role: 'invitation_supervisor', password: 'Pass@1234' },
  { username: 'reviewer', role: 'review_leader', password: 'Pass@1234' },
];

const Login: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [selectedRole, setSelectedRole] = useState<UserRole | undefined>();
  const setAuth = useAuthStore((s) => s.setAuth);
  const navigate = useNavigate();

  const handleSelectAccount = (role: UserRole) => {
    const acc = DEMO_ACCOUNTS.find((a) => a.role === role);
    if (acc) {
      setSelectedRole(role);
      form.setFieldsValue({ username: acc.username, password: acc.password });
    }
  };

  const [form] = Form.useForm();

  const onFinish = async (values: { username: string; password: string }) => {
    try {
      setLoading(true);
      const res = await loginApi(values.username, values.password);
      setAuth(res.accessToken, res.user);
      message.success(`欢迎回来，${res.user.displayName}`);
      navigate('/invitations');
    } catch (e: any) {
      // message is already shown in interceptor
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background:
          'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
      }}
    >
      <div style={{ width: 460 }}>
        <Card
          style={{
            borderRadius: 12,
            boxShadow: '0 20px 40px rgba(0,0,0,0.15)',
          }}
        >
          <div style={{ textAlign: 'center', marginBottom: 24 }}>
            <div
              style={{
                fontSize: 28,
                fontWeight: 700,
                marginBottom: 8,
                color: '#1a1a2e',
              }}
            >
              公关传播团队
            </div>
            <div style={{ fontSize: 16, color: '#666' }}>
              批量导入后校验媒体邀约单系统
            </div>
          </div>

          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 13, color: '#888', marginBottom: 8 }}>
              快速选择演示账号（密码统一为 Pass@1234）：
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {DEMO_ACCOUNTS.map((acc) => (
                <Button
                  key={acc.role}
                  type={selectedRole === acc.role ? 'primary' : 'default'}
                  onClick={() => handleSelectAccount(acc.role)}
                  size="small"
                >
                  {ROLE_NAMES[acc.role]}
                </Button>
              ))}
            </div>
          </div>

          <Form
            form={form}
            onFinish={onFinish}
            layout="vertical"
            size="large"
            initialValues={{ username: '', password: '' }}
          >
            <Form.Item
              name="username"
              label="用户名"
              rules={[{ required: true, message: '请输入用户名' }]}
            >
              <Input prefix={<UserOutlined />} placeholder="请输入用户名" />
            </Form.Item>
            <Form.Item
              name="password"
              label="密码"
              rules={[{ required: true, message: '请输入密码' }]}
            >
              <Input.Password
                prefix={<LockOutlined />}
                placeholder="请输入密码"
              />
            </Form.Item>
            <Form.Item style={{ marginBottom: 0 }}>
              <Button
                type="primary"
                htmlType="submit"
                block
                loading={loading}
                style={{ height: 44 }}
              >
                登录系统
              </Button>
            </Form.Item>
          </Form>
        </Card>
        <div
          style={{
            textAlign: 'center',
            marginTop: 20,
            color: 'rgba(255,255,255,0.85)',
            fontSize: 13,
          }}
        >
          后端端口: 8006 / 前端端口: 3006
        </div>
      </div>
    </div>
  );
};

export default Login;
