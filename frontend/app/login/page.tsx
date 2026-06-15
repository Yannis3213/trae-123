'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Form, Input, Button, Card, Select, Typography } from 'antd';
import { UserOutlined, LockOutlined, SafetyOutlined } from '@ant-design/icons';
import { useAuth } from '@/lib/auth';
import { ROLE_LABELS, Role } from '@/lib/types';
import Cookies from 'js-cookie';

const { Title, Text } = Typography;

export default function LoginPage() {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const { login, user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (user) {
      router.push('/dashboard');
    }
  }, [user, router]);

  const handleSubmit = async (values: any) => {
    setLoading(true);
    try {
      const success = await login({
        username: values.username,
        password: values.password,
      });
      if (success) {
        router.push('/dashboard');
      }
    } finally {
      setLoading(false);
    }
  };

  const demoAccounts = [
    { username: 'case_assistant', role: 'CASE_ASSISTANT' as Role, desc: '案件助理-维护入口数据' },
    { username: 'contract_registrar', role: 'CONTRACT_REGISTRAR' as Role, desc: '合同审查登记员-发起/补正' },
    { username: 'review_supervisor', role: 'REVIEW_SUPERVISOR' as Role, desc: '合同审查审核主管-办理' },
    { username: 'lawyer', role: 'LAWYER' as Role, desc: '承办律师-核对过程' },
    { username: 'director', role: 'DIRECTOR' as Role, desc: '律所主任-确认结果' },
    { username: 'review_leader', role: 'REVIEW_LEADER' as Role, desc: '复核负责人-复核归档' },
  ];

  const quickFill = (account: typeof demoAccounts[0]) => {
    form.setFieldsValue({
      username: account.username,
      password: '123456',
    });
  };

  return (
    <div className="login-container">
      <Card className="login-card" bordered={false}>
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <SafetyOutlined style={{ fontSize: 48, color: '#1890ff', marginBottom: 16 }} />
          <Title level={3} className="login-title" style={{ margin: 0 }}>
            法务服务中心
          </Title>
          <Text type="secondary" className="login-subtitle">
            月底集中处理合同审查单系统
          </Text>
        </div>

        <Form
          form={form}
          layout="vertical"
          onFinish={handleSubmit}
          autoComplete="off"
          initialValues={{ password: '123456' }}
        >
          <Form.Item
            name="username"
            label="用户名"
            rules={[{ required: true, message: '请输入用户名' }]}
          >
            <Input
              prefix={<UserOutlined />}
              placeholder="请输入用户名"
              size="large"
            />
          </Form.Item>

          <Form.Item
            name="password"
            label="密码"
            rules={[{ required: true, message: '请输入密码' }]}
          >
            <Input.Password
              prefix={<LockOutlined />}
              placeholder="请输入密码"
              size="large"
            />
          </Form.Item>

          <Form.Item style={{ marginBottom: 16 }}>
            <Button
              type="primary"
              htmlType="submit"
              size="large"
              block
              loading={loading}
            >
              登录系统
            </Button>
          </Form.Item>
        </Form>

        <div style={{ marginTop: 24, paddingTop: 16, borderTop: '1px solid #f0f0f0' }}>
          <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 8 }}>
            演示账号（密码均为 123456）：
          </Text>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {demoAccounts.map((account) => (
              <Button
                key={account.username}
                size="small"
                onClick={() => quickFill(account)}
                style={{ fontSize: 11 }}
              >
                {ROLE_LABELS[account.role]}
              </Button>
            ))}
          </div>
        </div>
      </Card>
    </div>
  );
}
