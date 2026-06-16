import React, { useState, useEffect } from 'react'
import { Form, Input, Button, Select, message } from 'antd'
import { UserOutlined, LockOutlined } from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { authApi } from '../api'
import { setToken, setUser, isAuthenticated, getRoleName } from '../utils/auth'

const { Option } = Select

const demoAccounts = [
  { username: 'sampler1', password: '123456', name: '张伟', role: 'sampler' },
  { username: 'supervisor1', password: '123456', name: '李主管', role: 'supervisor' },
  { username: 'reviewer1', password: '123456', name: '王负责人', role: 'reviewer' },
  { username: 'tester1', password: '123456', name: '陈实验员', role: 'tester' },
  { username: 'checker1', password: '123456', name: '刘复核员', role: 'checker' },
  { username: 'issuer1', password: '123456', name: '赵出具员', role: 'issuer' },
]

export default function Login() {
  const [loading, setLoading] = useState(false)
  const [selectedAccount, setSelectedAccount] = useState('')
  const navigate = useNavigate()
  const [form] = Form.useForm()

  useEffect(() => {
    if (isAuthenticated()) {
      navigate('/')
    }
  }, [navigate])

  useEffect(() => {
    if (selectedAccount) {
      const account = demoAccounts.find(a => a.username === selectedAccount)
      if (account) {
        form.setFieldsValue({
          username: account.username,
          password: account.password
        })
      }
    }
  }, [selectedAccount, form])

  const handleSubmit = async (values) => {
    setLoading(true)
    try {
      const res = await authApi.login(values)
      if (res.success) {
        setToken(res.data.access_token)
        setUser(res.data.user)
        message.success(`欢迎，${res.data.user.real_name}！`)
        navigate('/')
      }
    } catch (error) {
      console.error('Login error:', error)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-container">
      <div className="login-card">
        <h1 className="login-title">环境检测报告单系统</h1>
        <p className="login-subtitle">月底集中处理平台</p>

        <Form
          form={form}
          onFinish={handleSubmit}
          layout="vertical"
          size="large"
        >
          <Form.Item
            label="快速选择演示账号"
            name="accountSelect"
          >
            <Select
              placeholder="选择演示账号登录"
              value={selectedAccount}
              onChange={setSelectedAccount}
              allowClear
            >
              {demoAccounts.map(account => (
                <Option key={account.username} value={account.username}>
                  {account.name} - {getRoleName(account.role)}
                </Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item
            label="用户名"
            name="username"
            rules={[{ required: true, message: '请输入用户名' }]}
          >
            <Input
              prefix={<UserOutlined />}
              placeholder="请输入用户名"
              autoComplete="username"
            />
          </Form.Item>

          <Form.Item
            label="密码"
            name="password"
            rules={[{ required: true, message: '请输入密码' }]}
          >
            <Input.Password
              prefix={<LockOutlined />}
              placeholder="请输入密码"
              autoComplete="current-password"
            />
          </Form.Item>

          <Form.Item>
            <Button
              type="primary"
              htmlType="submit"
              loading={loading}
              block
              size="large"
            >
              登 录
            </Button>
          </Form.Item>
        </Form>

        <div style={{ marginTop: 16, padding: 12, background: '#f6ffed', borderRadius: 4, fontSize: 12 }}>
          <p style={{ margin: 0, color: '#389e0d', fontWeight: 500 }}>演示账号说明：</p>
          <p style={{ margin: '4px 0 0', color: '#52c41a' }}>
            所有账号密码均为：123456
          </p>
        </div>
      </div>
    </div>
  )
}
