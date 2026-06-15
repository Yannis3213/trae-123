'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';

const testAccounts = [
  { username: 'community1', password: '123456', role: '社区专干', name: '张社区' },
  { username: 'community2', password: '123456', role: '社区专干', name: '李社区' },
  { username: 'street1', password: '123456', role: '街道科员', name: '王街道' },
  { username: 'street2', password: '123456', role: '街道科员', name: '赵街道' },
  { username: 'leader1', password: '123456', role: '分管领导', name: '刘领导' },
];

export default function LoginPage() {
  const [username, setUsername] = useState('community1');
  const [password, setPassword] = useState('123456');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const success = await login(username, password);
    setLoading(false);

    if (success) {
      router.push('/');
    } else {
      setError('登录失败，请检查用户名和密码');
    }
  };

  const quickLogin = async (acc: { username: string; password: string }) => {
    setUsername(acc.username);
    setPassword(acc.password);
    setError('');
    setLoading(true);
    const success = await login(acc.username, acc.password);
    setLoading(false);
    if (success) {
      router.push('/');
    } else {
      setError('登录失败');
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <h1 className="login-title">商户备案单校验系统</h1>
        <p className="login-subtitle">街道办事处 · 批量导入后校验商户备案单</p>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label required">用户名</label>
            <input
              className="form-input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="请输入用户名"
            />
          </div>
          <div className="form-group">
            <label className="form-label required">密码</label>
            <input
              type="password"
              className="form-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
            />
          </div>
          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', padding: '10px', fontSize: 15 }}
            disabled={loading}
          >
            {loading ? '登录中...' : '登 录'}
          </button>
        </form>

        <div style={{ marginTop: 24, paddingTop: 20, borderTop: '1px solid var(--gray-100)' }}>
          <p style={{ fontSize: 13, color: 'var(--gray-500)', marginBottom: 12 }}>测试账号（点击快速登录）：</p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {testAccounts.map((acc) => (
              <button
                key={acc.username}
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => quickLogin(acc)}
                style={{ justifyContent: 'flex-start' }}
              >
                <span style={{ fontSize: 12 }}>
                  <strong>{acc.name}</strong>
                  <span style={{ color: 'var(--gray-400)', marginLeft: 4 }}>({acc.role})</span>
                </span>
              </button>
            ))}
          </div>
          <p style={{ fontSize: 12, color: 'var(--gray-400)', marginTop: 12 }}>默认密码均为：123456</p>
        </div>
      </div>
    </div>
  );
}
