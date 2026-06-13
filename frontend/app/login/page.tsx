'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/lib/auth';
import { DEMO_ACCOUNTS, roleColorMap } from '@/lib/utils';
import { AlertCircle, User as UserIcon, Lock } from 'lucide-react';
import { BACKEND_PORT, FRONTEND_PORT } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();
  const { login, token, isLoading } = useAuthStore();
  const [username, setUsername] = useState('zs01');
  const [password, setPassword] = useState('zs123456');
  const [error, setError] = useState('');

  useEffect(() => {
    if (token) router.replace('/orders');
  }, [token, router]);

  const submit = async (u?: string, p?: string) => {
    setError('');
    try {
      await login(u ?? username, p ?? password);
      router.push('/orders');
    } catch (e: any) {
      setError(e.message || '登录失败');
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-gradient-to-br from-brand-50 via-white to-indigo-50 p-6">
      <div className="w-full max-w-5xl grid md:grid-cols-2 gap-8">
        {/* Left panel */}
        <div className="card p-10 flex flex-col justify-center">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white flex items-center justify-center text-xl font-bold shadow-lg">
              借
            </div>
            <div>
              <div className="text-xl font-bold text-gray-900">
                设备借用单处理工作台
              </div>
              <div className="text-sm text-gray-500 mt-1">
                职业技能学校 · 实训设备驱动流程
              </div>
            </div>
          </div>

          <h1 className="text-2xl font-bold text-gray-900 mb-2">
            登录办理工作台
          </h1>
          <p className="text-sm text-gray-500 mb-6">
            端口：前端 <b className="text-brand-600">{FRONTEND_PORT}</b> ·
            后端 <b className="text-brand-600">{BACKEND_PORT}</b> · 三类角色共用同一套流程
          </p>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-2">
              <AlertCircle size={16} className="mt-0.5" />
              {error}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
            className="space-y-4"
          >
            <div>
              <label className="label">账号</label>
              <div className="relative">
                <UserIcon
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />
                <input
                  className="input pl-9"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="输入账号"
                />
              </div>
            </div>
            <div>
              <label className="label">密码</label>
              <div className="relative">
                <Lock
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />
                <input
                  type="password"
                  className="input pl-9"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="输入密码"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={isLoading}
              className="btn-primary w-full py-2.5"
            >
              {isLoading ? '登录中...' : '进入工作台'}
            </button>
          </form>
        </div>

        {/* Right panel - demo accounts */}
        <div className="card p-10">
          <div className="mb-6">
            <div className="text-base font-semibold text-gray-900 mb-2">
              演示账号 · 三类角色
            </div>
            <div className="text-xs text-gray-500">
              点击即可登录；四类单据样例在 SQLite 初始化时已生成。
            </div>
          </div>

          <div className="space-y-3">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.username}
                onClick={() => submit(acc.username, acc.password)}
                className="w-full p-4 text-left rounded-xl border border-gray-100 hover:border-brand-200 hover:bg-brand-50/40 transition flex items-center gap-4"
              >
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-brand-400 to-brand-600 text-white flex items-center justify-center font-semibold">
                  {acc.full_name.charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-gray-900">
                      {acc.full_name}
                    </span>
                    <span className={`badge ${roleColorMap[acc.role]}`}>
                      {acc.role}
                    </span>
                  </div>
                  <div className="text-xs text-gray-500 mt-1">
                    {acc.username} / {acc.password}
                  </div>
                  <div className="text-xs text-gray-500 mt-1">{acc.tip}</div>
                </div>
                <span className="text-brand-500 text-sm font-medium">登录 →</span>
              </button>
            ))}
          </div>

          <div className="mt-6 p-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs leading-relaxed">
            <b>四类试用单据：</b>
            <br />
            ①正常流转（PLC 实训，验收通过）
            <br />
            ②缺材料（发动机台架，退回补正）
            <br />
            ③超时逾期（3D 打印、焊接机器人、逾期7天单）
            <br />
            ④退回补正/状态冲突（汽车发动机单为退回，冲突测试单用于并发版本校验）
          </div>
        </div>
      </div>
    </div>
  );
}
