import { useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { Form, Input, Button, Select, message, Card } from 'antd'
import { UserOutlined, LockOutlined } from '@ant-design/icons'
import { useAuth } from '../context/AuthContext'

function Login() {
  const [loading, setLoading] = useState(false)
  const { login, ROLES } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const from = location.state?.from?.pathname || '/dashboard'

  const handleSubmit = async (values) => {
    setLoading(true)
    try {
      const selectedRole = ROLES.find((r) => r.key === values.role)
      const username = selectedRole ? selectedRole.username : values.username
      const password = selectedRole ? '123456' : values.password
      await login(username, password)
      message.success('登录成功')
      navigate(from, { replace: true })
    } catch (e) {
      message.error(e.response?.data?.error || '登录失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-container">
      <Card className="login-card" bordered={false}>
        <h1 className="login-title">投诉工单系统</h1>
        <p className="login-subtitle">家政服务平台 - 批量导入后校验</p>

        <Form onFinish={handleSubmit} layout="vertical">
          <Form.Item name="role" label="选择角色登录" initialValue="complaint_registrar">
            <Select
              options={ROLES.map((r) => ({ value: r.key, label: r.name }))}
              size="large"
            />
          </Form.Item>

          <Form.Item
            name="username"
            label="用户名"
            initialValue="registrar"
            rules={[{ required: true, message: '请输入用户名' }]}
          >
            <Input prefix={<UserOutlined />} size="large" placeholder="用户名" />
          </Form.Item>

          <Form.Item
            name="password"
            label="密码"
            initialValue="123456"
            rules={[{ required: true, message: '请输入密码' }]}
          >
            <Input.Password
              prefix={<LockOutlined />}
              size="large"
              placeholder="密码"
            />
          </Form.Item>

          <Form.Item>
            <Button
              type="primary"
              htmlType="submit"
              size="large"
              block
              loading={loading}
            >
              登录
            </Button>
          </Form.Item>

          <div style={{ textAlign: 'center', color: '#8c8c8c', fontSize: 12 }}>
            默认密码：123456
          </div>
        </Form>
      </Card>
    </div>
  )
}

export default Login
