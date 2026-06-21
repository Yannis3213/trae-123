'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogIn, Shield, User, Lock, ArrowRight, AlertTriangle } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { login as apiLogin } from '@/lib/api';
import { roleToText } from '@/lib/utils';
import type { RoleEnum } from '@/lib/types';

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('123456');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!username.trim() || !password.trim()) {
      setError('请输入用户名和密码');
      return;
    }
    setLoading(true);
    try {
      const res = await apiLogin(username.trim(), password.trim());
      login(res.token, res.user);
      const role = (res.user.role || 'budget_adjuster') as RoleEnum;
      localStorage.setItem('role', role);
      router.push('/dashboard');
    } catch (err: any) {
      setError(err.message || '登录失败，请检查用户名密码');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary-50 via-white to-blue-50 py-12 px-4 relative overflow-hidden">
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute -top-32 -left-32 w-96 h-96 bg-primary-200/30 rounded-full blur-3xl" />
        <div className="absolute -bottom-32 -right-32 w-96 h-96 bg-blue-200/30 rounded-full blur-3xl" />
      </div>

      <div className="w-full max-w-5xl relative z-10 grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
        <div className="hidden lg:block space-y-8">
          <Link href="/" className="inline-flex items-center gap-2">
            <Shield className="h-12 w-12 text-primary-600" />
            <span className="text-2xl font-bold text-primary-700">预算管理系统</span>
          </Link>
          <div>
            <h1 className="text-4xl font-bold text-gray-900 mb-4 leading-tight">
              企业预算调整
              <br />
              <span className="text-primary-600">全流程审批管理</span>
            </h1>
            <p className="text-lg text-gray-500 leading-relaxed">
              高效、透明、安全的预算调整平台，支持多角色协同处理、完整审计追踪、到期预警提醒。
            </p>
          </div>

          <div className="space-y-4">
            {[
              { title: '三阶段流程', desc: '预算调整 → 部门确认 → 登记生效' },
              { title: '完整审计追踪', desc: '全链路操作留痕，随时追溯' },
              { title: '批量处理能力', desc: '支持批量调整/确认/登记/审批' },
              { title: '到期预警提醒', desc: '临期/逾期智能标识与统计' },
            ].map((f) => (
              <div
                key={f.title}
                className="flex items-start gap-3 bg-white/70 backdrop-blur-sm rounded-xl p-4 border border-white shadow-sm"
              >
                <div className="w-9 h-9 rounded-lg bg-primary-100 flex items-center justify-center text-primary-600 flex-shrink-0">
                  <ArrowRight className="h-4 w-4" />
                </div>
                <div>
                  <p className="font-semibold text-gray-900">{f.title}</p>
                  <p className="text-sm text-gray-500 mt-0.5">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="w-full max-w-md mx-auto lg:mx-0">
          <div className="lg:hidden text-center mb-8">
            <Link href="/" className="inline-flex items-center gap-2 mb-4">
              <Shield className="h-10 w-10 text-primary-600" />
              <span className="text-2xl font-bold text-primary-700">预算管理系统</span>
            </Link>
          </div>
          <div className="bg-white rounded-2xl shadow-xl border border-gray-100 p-8">
            <div className="mb-6">
              <h1 className="text-2xl font-bold text-gray-900 mb-1">欢迎回来</h1>
              <p className="text-gray-500 text-sm">请登录您的账户以继续</p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  用户名
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="请输入用户名"
                    className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-colors text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  密码
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="请输入密码"
                    className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-colors text-sm"
                  />
                </div>
              </div>

              {error && (
                <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-red-600 text-sm">
                  <AlertTriangle className="h-4 w-4 mt-0.5 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-3 bg-gradient-to-r from-primary-600 to-blue-600 text-white font-semibold rounded-xl hover:shadow-lg hover:shadow-primary-200 focus:ring-4 focus:ring-primary-200 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                <LogIn className="h-5 w-5" />
                {loading ? '登录中...' : '登 录'}
              </button>
            </form>

            <div className="mt-6 pt-6 border-t border-gray-100">
              <p className="text-xs text-gray-500 text-center mb-3">
                演示账号（任意密码即可）
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {(['budget_adjuster', 'dept_confirmer', 'registrar', 'admin'] as RoleEnum[]).map(
                  (r) => (
                    <div
                      key={r}
                      className="bg-gray-50 rounded-lg p-2 border border-gray-100"
                    >
                      <p className="font-medium text-gray-700">{roleToText(r)}</p>
                      <p className="text-gray-400 mt-0.5">用户名：{r}</p>
                    </div>
                  )
                )}
              </div>
            </div>
          </div>

          <p className="text-center text-sm text-gray-500 mt-6">
            <Link href="/" className="text-primary-600 hover:underline">
              ← 返回首页
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
