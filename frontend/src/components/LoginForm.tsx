import React, { useState } from 'react';
import { api, setToken, setUser } from '../lib/api';
import { ROLE_MAP } from '../lib/types';

interface LoginFormProps {
  onLoginSuccess?: () => void;
}

export default function LoginForm({ onLoginSuccess }: LoginFormProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const demoAccounts = [
    { username: 'clerk', name: '张登记', role: 'clerk', desc: '官文处理登记员' },
    { username: 'supervisor', name: '李主管', role: 'supervisor', desc: '官文处理审核主管' },
    { username: 'reviewer', name: '王复核', role: 'reviewer', desc: '知识产权代理所复核负责人' },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const result = await api.login(username, password);
      setToken(result.token);
      setUser(result.user);
      if (onLoginSuccess) {
        onLoginSuccess();
      }
      window.location.reload();
    } catch (err: any) {
      setError(err.message || '登录失败');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (demoUsername: string) => {
    setUsername(demoUsername);
    setPassword('password123');
    setError('');
    setLoading(true);

    try {
      const result = await api.login(demoUsername, 'password123');
      setToken(result.token);
      setUser(result.user);
      if (onLoginSuccess) {
        onLoginSuccess();
      }
      window.location.reload();
    } catch (err: any) {
      setError(err.message || '登录失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-blue-600 rounded-2xl mb-4 shadow-lg">
            <span className="text-3xl">📄</span>
          </div>
          <h1 className="text-2xl font-bold text-white mb-2">
            知识产权代理所-批量导入后校验官文处理单系统
          </h1>
          <p className="text-slate-400 text-sm">请登录以继续使用系统</p>
        </div>

        <div className="bg-white rounded-2xl shadow-2xl p-8">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">用户名</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                placeholder="请输入用户名"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">密码</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                placeholder="请输入密码"
                required
              />
            </div>

            {error && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 focus:ring-4 focus:ring-blue-200 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? '登录中...' : '登 录'}
            </button>
          </form>

          <div className="mt-6 pt-6 border-t border-gray-200">
            <p className="text-sm text-gray-500 mb-3 text-center">演示账号（点击快速登录）</p>
            <div className="space-y-2">
              {demoAccounts.map((acc) => (
                <button
                  key={acc.username}
                  onClick={() => handleDemoLogin(acc.username)}
                  disabled={loading}
                  className="w-full p-3 text-left border border-gray-200 rounded-lg hover:bg-blue-50 hover:border-blue-300 transition-all group disabled:opacity-50"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-medium text-gray-800 group-hover:text-blue-600">{acc.name}</span>
                      <span className="text-gray-400 text-sm ml-2">({acc.username})</span>
                    </div>
                    <span className="text-xs px-2 py-1 bg-gray-100 text-gray-600 rounded-full group-hover:bg-blue-100 group-hover:text-blue-700">
                      {ROLE_MAP[acc.role as keyof typeof ROLE_MAP]}
                    </span>
                  </div>
                  <p className="text-xs text-gray-400 mt-1">密码：password123</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
