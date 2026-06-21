'use client';
import { useState, FormEvent, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../lib/auth';

const DEMO_ACCOUNTS = [
  { role: '前厅接待（住客登记员）', username: 'qiantai01', password: '123456', desc: '李晓燕 · 前厅部' },
  { role: '前厅接待（住客登记员）', username: 'qiantai02', password: '123456', desc: '王建国 · 前厅部' },
  { role: '客房主管（住客审核主管）', username: 'kefang01', password: '123456', desc: '张丽华 · 客房部' },
  { role: '客房主管（住客审核主管）', username: 'kefang02', password: '123456', desc: '陈志强 · 客房部' },
  { role: '值班经理（复核负责人）', username: 'zhuban01', password: '123456', desc: '刘明辉 · 值班经理室' },
  { role: '值班经理（复核负责人）', username: 'zhuban02', password: '123456', desc: '赵冬梅 · 值班经理室' },
];

export default function LoginPage() {
  const [username, setUsername] = useState('qiantai01');
  const [password, setPassword] = useState('123456');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const router = useRouter();
  const { login, user, loading } = useAuth();

  useEffect(() => {
    if (!loading && user) {
      router.push('/dashboard');
    }
  }, [user, loading, router]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(username.trim(), password.trim());
      router.push('/dashboard');
    } catch (err: any) {
      setError(err.message || '登录失败');
    } finally {
      setSubmitting(false);
    }
  };

  const fillAccount = (u: string, p: string) => {
    setUsername(u);
    setPassword(p);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 p-4">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-5 gap-6">
        <div className="lg:col-span-3 bg-white rounded-2xl shadow-2xl p-8">
          <div className="mb-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-medium mb-3">
              <span className="w-2 h-2 rounded-full bg-blue-500"></span>
              酒店集团 · 历史记录追溯
            </div>
            <h1 className="text-2xl font-bold text-slate-800">住客订单管理系统</h1>
            <p className="text-sm text-slate-500 mt-1">请登录以进入追溯管理平台</p>
          </div>
          <form onSubmit={handleSubmit} className="space-y-4">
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
            {error && (
              <div className="px-4 py-2 bg-red-50 border border-red-200 rounded-md text-sm text-red-700">
                {error}
              </div>
            )}
            <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5">
              {submitting ? '登录中...' : '登 录'}
            </button>
          </form>
          <div className="mt-6 pt-6 border-t border-slate-200">
            <p className="text-xs text-slate-500 mb-2">快速提示：住客订单按三类岗位推进 → 登记员（补正）→ 审核主管（办理）→ 复核负责人（归档）</p>
            <p className="text-xs text-slate-400">状态集合：待确认 / 异常 / 已复查 ｜ 流程：预订确认 → 入住登记 → 退房结算</p>
          </div>
        </div>

        <div className="lg:col-span-2 bg-white/10 backdrop-blur-sm rounded-2xl border border-white/20 p-6">
          <h2 className="text-white font-semibold mb-4 flex items-center gap-2">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
            演示账号
          </h2>
          <div className="space-y-2 max-h-[440px] overflow-y-auto pr-1">
            {DEMO_ACCOUNTS.map((a, i) => (
              <button
                key={i}
                type="button"
                onClick={() => fillAccount(a.username, a.password)}
                className="w-full text-left p-3 rounded-lg bg-white/5 hover:bg-white/15 transition border border-white/10 group"
              >
                <div className="flex justify-between items-start">
                  <div className="flex-1">
                    <div className="text-white/90 text-sm font-medium">{a.role}</div>
                    <div className="text-white/60 text-xs mt-0.5">{a.desc}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-blue-300 text-xs font-mono group-hover:text-blue-200">{a.username}</div>
                    <div className="text-white/40 text-[10px]">密码 {a.password}</div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
