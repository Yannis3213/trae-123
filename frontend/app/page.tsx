'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';

const demoUsers = [
  { username: 'manager01', name: '张经理', role: '客户经理' },
  { username: 'trader01', name: '李交易', role: '交易专员' },
  { username: 'risk01', name: '王风控', role: '风控经理' },
];

export default function LoginPage() {
  const [loading, setLoading] = useState<string | null>(null);
  const { login } = useAuth();
  const router = useRouter();

  const handleLogin = async (username: string) => {
    try {
      setLoading(username);
      await login(username);
      router.push('/deviation-orders');
    } catch (error: any) {
      alert(error.message || '登录失败');
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <h1 className="login-title">售电公司-批量导入后校验偏差处理单系统</h1>
        <p className="login-subtitle">请选择您的角色登录</p>
        <div className="login-user-list">
          {demoUsers.map((user) => (
            <div
              key={user.username}
              className="login-user-item"
              onClick={() => handleLogin(user.username)}
              style={{ opacity: loading === user.username ? 0.5 : 1 }}
            >
              <span className="login-user-name">{user.name}</span>
              <span className="login-user-role">{user.role}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
