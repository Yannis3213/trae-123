import React, { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { buttonStyle, inputStyle, labelStyle, RoleBadge } from '../components/UI';

export default function LoginPage() {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(username, password);
    } catch (err: any) {
      setError(err.message || '登录失败');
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
        backgroundColor: '#f0f2f5',
      }}
    >
      <div
        style={{
          width: 400,
          backgroundColor: '#fff',
          borderRadius: 8,
          padding: 40,
          boxShadow: '0 2px 12px rgba(0,0,0,0.1)',
        }}
      >
        <h1
          style={{
            textAlign: 'center',
            fontSize: 22,
            color: '#303133',
            marginBottom: 8,
          }}
        >
          园区招商中心
        </h1>
        <p
          style={{
            textAlign: 'center',
            fontSize: 14,
            color: '#909399',
            marginBottom: 32,
          }}
        >
          企业服务单校验系统
        </p>

        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: 16 }}>
            <label style={labelStyle}>用户名</label>
            <input
              style={inputStyle}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="请输入用户名"
            />
          </div>
          <div style={{ marginBottom: 24 }}>
            <label style={labelStyle}>密码</label>
            <input
              style={inputStyle}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
            />
          </div>

          {error && (
            <div
              style={{
                color: '#f56c6c',
                fontSize: 13,
                marginBottom: 16,
                padding: '8px 12px',
                backgroundColor: '#fef0f0',
                borderRadius: 4,
              }}
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              ...buttonStyle('primary'),
              width: '100%',
              opacity: loading ? 0.7 : 1,
            }}
          >
            {loading ? '登录中...' : '登录'}
          </button>
        </form>

        <div
          style={{
            marginTop: 24,
            padding: '12px 16px',
            backgroundColor: '#f4f4f5',
            borderRadius: 4,
            fontSize: 13,
            color: '#909399',
            lineHeight: 1.8,
          }}
        >
          <div style={{ fontWeight: 600, marginBottom: 4 }}>演示账号</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <RoleBadge role="specialist" /> specialist1 / 123456
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <RoleBadge role="supervisor" /> supervisor1 / 123456
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <RoleBadge role="director" /> director1 / 123456
          </div>
        </div>
      </div>
    </div>
  );
}
