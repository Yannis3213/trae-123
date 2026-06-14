'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { ROLE_MAP } from '@/types';

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const { login } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await login({ username, password });
      console.log('Login success:', response.user);
      router.push('/');
    } catch (err: any) {
      setError(err.response?.data?.message || '登录失败，请检查用户名和密码');
    } finally {
      setLoading(false);
    }
  };

  const demoAccounts = [
    { username: 'registrar01', name: '张登记', role: 'registrar' },
    { username: 'supervisor01', name: '李主管', role: 'supervisor' },
    { username: 'reviewer01', name: '王复核', role: 'reviewer' },
  ];

  const handleQuickLogin = (uname: string) => {
    setUsername(uname);
    setPassword('password123');
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary-50 to-primary-100">
      <div className="max-w-md w-full mx-4">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            城市公交公司
          </h1>
          <h2 className="text-xl font-semibold text-primary-700">
            月底集中处理线路巡检单系统
          </h2>
          <p className="text-gray-500 mt-2">请登录以继续</p>
        </div>

        <div className="card">
          <div className="card-body">
            <form onSubmit={handleSubmit} className="space-y-6">
              {error && (
                <div className="alert alert-error">
                  {error}
                </div>
              )}

              <div>
                <label className="label">用户名</label>
                <input
                  type="text"
                  className="input"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="请输入用户名"
                  required
                />
              </div>

              <div>
                <label className="label">密码</label>
                <input
                  type="password"
                  className="input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="请输入密码"
                  required
                />
              </div>

              <button
                type="submit"
                className="btn btn-primary w-full justify-center"
                disabled={loading}
              >
                {loading ? '登录中...' : '登 录'}
              </button>
            </form>

            <div className="mt-6 pt-6 border-t border-gray-200">
              <p className="text-sm text-gray-500 mb-3">演示账号（密码: password123）</p>
              <div className="space-y-2">
                {demoAccounts.map((acc) => (
                  <button
                    key={acc.username}
                    type="button"
                    className="w-full text-left px-3 py-2 text-sm border border-gray-200 rounded-md hover:bg-gray-50 transition-colors"
                    onClick={() => handleQuickLogin(acc.username)}
                  >
                    <span className="font-medium">{acc.name}</span>
                    <span className="text-gray-500 ml-2">({acc.username})</span>
                    <span className="float-right text-primary-600 text-xs">
                      {ROLE_MAP[acc.role]}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
