import { useState } from 'react';
import { Form, Input, Button, Card, Typography, Space, message, Tag, Flex } from 'antd';
import { UserOutlined, LockOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { login } from '@/api/auth';
import { useAuthStore } from '@/store/authStore';
import { UserRole } from '@/types';
import '@/App.css';

const { Title, Text } = Typography;

interface DemoAccount {
  username: string;
  password: string;
  label: string;
  role: UserRole;
}

const demoAccounts: DemoAccount[] = [
  { username: 'admin', password: '123456', label: '系统管理员', role: UserRole.ADMIN },
  { username: 'zhuwuyuan', password: '123456', label: '租务专员', role: UserRole.RENTAL_CLERK },
  { username: 'weixiu', password: '123456', label: '维修协调员', role: UserRole.MAINTENANCE_COORDINATOR },
  { username: 'jingli', password: '123456', label: '门店经理', role: UserRole.STORE_MANAGER },
];

const roleColorMap: Record<UserRole, string> = {
  [UserRole.ADMIN]: 'red',
  [UserRole.RENTAL_CLERK]: 'purple',
  [UserRole.MAINTENANCE_COORDINATOR]: 'cyan',
  [UserRole.STORE_MANAGER]: 'gold',
};

const Login = () => {
  const navigate = useNavigate();
  const setAuth = useAuthStore((s) => s.setAuth);
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);

  const handleLogin = async (values: { username: string; password: string }) => {
    setLoading(true);
    try {
      const res = await login(values);
      if (res.code === 0 && res.data) {
        setAuth(res.data.token, res.data.userInfo);
        message.success('登录成功');
        navigate('/home', { replace: true });
      }
    } finally {
      setLoading(false);
    }
  };

  const quickLogin = (account: DemoAccount) => {
    form.setFieldsValue({ username: account.username, password: account.password });
    handleLogin({ username: account.username, password: account.password });
  };

  return (
    <div className="login-container">
      <div className="login-bg" />
      <Card className="login-card" variant="borderless">
        <Space direction="vertical" size="large" style={{ width: '100%' }}>
          <div style={{ textAlign: 'center' }}>
            <Title level={3} style={{ margin: 0, color: '#1677ff' }}>
              🏠 长租公寓租约申请系统
            </Title>
            <Text type="secondary">历史记录追溯 · 三角色接力处理</Text>
          </div>

          <Form form={form} layout="vertical" onFinish={handleLogin} autoComplete="off">
            <Form.Item
              label="用户名"
              name="username"
              rules={[{ required: true, message: '请输入用户名' }]}
            >
              <Input prefix={<UserOutlined />} placeholder="请输入用户名" size="large" />
            </Form.Item>
            <Form.Item
              label="密码"
              name="password"
              rules={[{ required: true, message: '请输入密码' }]}
            >
              <Input.Password
                prefix={<LockOutlined />}
                placeholder="请输入密码"
                size="large"
              />
            </Form.Item>
            <Form.Item style={{ marginBottom: 0 }}>
              <Button type="primary" htmlType="submit" block size="large" loading={loading}>
                登 录
              </Button>
            </Form.Item>
          </Form>

          <div>
            <Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>
              演示账号（点击快速登录，密码均为 123456）：
            </Text>
            <Flex wrap gap={8}>
              {demoAccounts.map((acc) => (
                <Tag
                  key={acc.username}
                  color={roleColorMap[acc.role]}
                  onClick={() => quickLogin(acc)}
                  style={{ cursor: 'pointer', padding: '6px 14px', fontSize: 13, fontWeight: 500, borderRadius: 6 }}
                >
                  {acc.label}（{acc.username}）
                </Tag>
              ))}
            </Flex>
          </div>
        </Space>
      </Card>
    </div>
  );
};

export default Login;
