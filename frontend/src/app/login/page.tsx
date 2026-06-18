'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { UtensilsCrossed } from 'lucide-react';
import { authStore } from '@/store/authStore';
import { api } from '@/lib/api';
import type { LoginResponse } from '@/lib/types';

const demoAccounts = [
  { username: 'registrar01', label: '登记员', role: 'registrar' },
  { username: 'reviewer01', label: '审核员', role: 'reviewer' },
  { username: 'archiver01', label: '归档员', role: 'archiver' },
];

export default function LoginPage() {
  const router = useRouter();
  const login = authStore((s) => s.login);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (username: string) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.post<LoginResponse>('/api/auth/login', { username });
      login(res.token, res.user);
      router.push('/complaints');
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#1a1a2e] via-[#16213e] to-[#0f3460]">
      <div className="bg-white rounded-xl shadow-2xl p-8 w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-[#1652f0] mb-4">
            <UtensilsCrossed size={32} className="text-white" />
          </div>
          <h1 className="text-2xl font-bold text-gray-800">餐饮客诉系统</h1>
          <p className="text-sm text-gray-500 mt-1">选择角色登录系统</p>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-md bg-red-50 border border-red-200 text-red-600 text-sm">
            {error}
          </div>
        )}

        <div className="space-y-3">
          {demoAccounts.map((account) => (
            <button
              key={account.username}
              onClick={() => handleLogin(account.username)}
              disabled={loading}
              className="w-full flex items-center gap-3 p-4 rounded-lg border border-gray-200 hover:border-[#1652f0] hover:bg-blue-50 transition-colors disabled:opacity-50"
            >
              <div className="w-10 h-10 rounded-full bg-[#1652f0] flex items-center justify-center text-white font-bold text-sm">
                {account.label[0]}
              </div>
              <div className="text-left">
                <div className="font-medium text-gray-800">{account.username}</div>
                <div className="text-sm text-gray-500">{account.label}</div>
              </div>
            </button>
          ))}
        </div>

        {loading && (
          <div className="text-center mt-4 text-sm text-gray-500">登录中...</div>
        )}
      </div>
    </div>
  );
}
