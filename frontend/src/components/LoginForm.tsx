'use client';

import { useState } from 'react';
import { ClipboardList, ShieldCheck, CheckCircle2, LogIn } from 'lucide-react';
import { api } from '../lib/api';
import type { Role } from '../lib/types';
import { ROLE_LABELS } from '../lib/types';

const ROLES: { key: Role; icon: typeof ClipboardList; label: string; desc: string }[] = [
  { key: 'registrar', icon: ClipboardList, label: ROLE_LABELS.registrar, desc: '上报病虫害信息，补充处理单材料' },
  { key: 'reviewer', icon: ShieldCheck, label: ROLE_LABELS.reviewer, desc: '审核处置建议，推进处理流程' },
  { key: 'approver', icon: CheckCircle2, label: ROLE_LABELS.approver, desc: '复核复查结果，归档处理单据' },
];

export default function LoginForm() {
  const [selectedRole, setSelectedRole] = useState<Role>('registrar');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async () => {
    if (!username || !password) {
      setError('请输入用户名和密码');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await api.login(username, password);
      localStorage.setItem('token', data.token);
      localStorage.setItem('userName', data.user.name);
      localStorage.setItem('userRole', data.user.role);
      window.location.href = '/list';
    } catch (e: any) {
      setError(e.message || '登录失败');
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleLogin();
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-8">
      <div className="w-full max-w-4xl">
        <div className="text-center mb-10">
          <h1 className="text-3xl font-bold text-primary">农业合作社</h1>
          <p className="text-text-secondary mt-2 text-lg">月底集中处理病虫害处理单系统</p>
        </div>

        <div className="grid grid-cols-3 gap-6">
          {ROLES.map(({ key, icon: Icon, label, desc }) => {
            const isSelected = selectedRole === key;
            return (
              <div
                key={key}
                onClick={() => setSelectedRole(key)}
                className={`rounded-xl p-6 cursor-pointer transition-all border-2 ${
                  isSelected
                    ? 'bg-primary text-white border-primary shadow-lg scale-[1.02]'
                    : 'bg-white border-gray-200 hover:border-primary/40 hover:shadow-md'
                }`}
              >
                <div className={`w-14 h-14 rounded-full flex items-center justify-center mb-4 ${
                  isSelected ? 'bg-accent' : 'bg-primary/10'
                }`}>
                  <Icon className={`w-7 h-7 ${isSelected ? 'text-primary' : 'text-primary'}`} />
                </div>
                <h3 className="text-xl font-semibold mb-1">{label}</h3>
                <p className={`text-sm ${isSelected ? 'text-green-100' : 'text-text-secondary'}`}>
                  {desc}
                </p>
              </div>
            );
          })}
        </div>

        <div className="mt-8 bg-white rounded-xl p-8 shadow-sm border border-gray-200">
          <h2 className="text-lg font-semibold text-text-primary mb-6">
            登录 — {ROLE_LABELS[selectedRole]}
          </h2>

          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
              {error}
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-text-secondary mb-1">用户名</label>
              <input
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value)}
                onKeyDown={handleKeyDown}
                className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none transition-colors"
                placeholder="请输入用户名"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-text-secondary mb-1">密码</label>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                onKeyDown={handleKeyDown}
                className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none transition-colors"
                placeholder="请输入密码"
              />
            </div>
          </div>

          <button
            onClick={handleLogin}
            disabled={loading}
            className="mt-6 w-full py-3 bg-primary hover:bg-primary-dark text-white rounded-lg font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
          >
            <LogIn className="w-5 h-5" />
            {loading ? '登录中...' : '登录'}
          </button>
        </div>
      </div>
    </div>
  );
}
