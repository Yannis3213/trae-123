'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, auth, ROLE_LABEL } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();
  const [form, setForm] = useState({ username: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const user = auth.getUser();
    if (user && auth.getToken()) {
      router.replace('/dashboard/borrow-records');
    }
  }, [router]);

  const quickLogins = [
    { username: 'registrar01', password: 'registrar123', role: 'registrar', label: '借阅登记员' },
    { username: 'reviewer01', password: 'reviewer123', role: 'reviewer', label: '借阅审核主管' },
    { username: 'archivist01', password: 'archivist123', role: 'archivist', label: '图书馆复核负责人' },
  ];

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.login(form.username.trim(), form.password);
      auth.setAuth(res.token, res.user);
      router.replace('/dashboard/borrow-records');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const quickLogin = async (item) => {
    setError('');
    setLoading(true);
    try {
      const res = await api.login(item.username, item.password);
      auth.setAuth(res.token, res.user);
      router.replace('/dashboard/borrow-records');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4"
      style={{ background: 'linear-gradient(135deg, #1e3a8a 0%, #3b82f6 50%, #60a5fa 100%)' }}>
      <div className="card w-full max-w-md p-8">
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-blue-50 mb-3">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#1e40af" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
          </div>
          <h1 className="text-xl font-bold text-slate-800">图书馆-历史记录追溯借阅记录系统</h1>
          <p className="text-sm text-slate-500 mt-1">借阅记录登记 · 过程核验 · 复核归档 · 历史追溯</p>
        </div>

        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="label">用户名</label>
            <input className="input" value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              placeholder="请输入用户名" />
          </div>
          <div>
            <label className="label">密码</label>
            <input className="input" type="password" value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder="请输入密码" />
          </div>
          {error && <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-2.5">{error}</div>}
          <button type="submit" className="btn btn-primary w-full justify-center" disabled={loading}>
            {loading ? '登录中...' : '登 录'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-200">
          <p className="text-xs text-slate-500 mb-3 font-medium">演示账号（一键登录）：</p>
          <div className="grid grid-cols-3 gap-2">
            {quickLogins.map((item) => (
              <button key={item.username}
                onClick={() => quickLogin(item)}
                disabled={loading}
                className="px-2 py-2 rounded-lg text-xs font-medium bg-slate-50 hover:bg-slate-100 border border-slate-200 transition">
                <div className="font-semibold text-slate-700">{item.label}</div>
                <div className="text-slate-400 mt-0.5">{item.username}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
