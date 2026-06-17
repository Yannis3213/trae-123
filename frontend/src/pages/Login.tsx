import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Car, User, Lock, ChevronRight } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { authApi } from '../api/client';
import { UserRole, ROLE_LABELS } from '../types';

const DEMO_ACCOUNTS = [
  { username: 'advisor', password: 'advisor123', role: 'advisor' as UserRole, name: '张服务顾问', description: '新建试驾申请、补充客户信息' },
  { username: 'technician', password: 'tech123', role: 'technician' as UserRole, name: '李维修技师', description: '确认客户信息、补正资料' },
  { username: 'manager', password: 'manager123', role: 'manager' as UserRole, name: '王售后经理', description: '风险告知复核、批量审核' },
];

export function Login() {
  const navigate = useNavigate();
  const { login } = useAuthStore();
  const [username, setUsername] = useState('advisor');
  const [password, setPassword] = useState('advisor123');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const result = await authApi.login(username, password);
      login(result as any);
      navigate('/dashboard');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const selectAccount = (acc: typeof DEMO_ACCOUNTS[0]) => {
    setUsername(acc.username);
    setPassword(acc.password);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-900 via-primary-800 to-primary-900 flex items-center justify-center p-4">
      <div className="w-full max-w-5xl flex gap-8 items-center">
        <div className="flex-1 text-white">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-16 h-16 bg-white/10 rounded-2xl flex items-center justify-center backdrop-blur">
              <Car className="w-8 h-8 text-white" />
            </div>
            <div>
              <h1 className="font-display text-3xl font-bold">汽车4S店</h1>
              <p className="text-primary-300">月底集中处理试驾申请系统</p>
            </div>
          </div>
          <p className="text-primary-200 text-lg leading-relaxed mb-8">
            规范化试驾申请审批流程，明确各岗位职责，提高月底集中处理效率。
            实现试驾申请从预约到同步的全流程可追溯管理。
          </p>
          <div className="space-y-3">
            <div className="flex items-center gap-3 text-primary-200">
              <div className="w-8 h-8 bg-white/10 rounded-lg flex items-center justify-center">
                <span className="text-sm font-bold">1</span>
              </div>
              <span>服务顾问建单 → 试驾预约</span>
            </div>
            <div className="flex items-center gap-3 text-primary-200">
              <div className="w-8 h-8 bg-white/10 rounded-lg flex items-center justify-center">
                <span className="text-sm font-bold">2</span>
              </div>
              <span>维修技师推进 → 客户确认</span>
            </div>
            <div className="flex items-center gap-3 text-primary-200">
              <div className="w-8 h-8 bg-white/10 rounded-lg flex items-center justify-center">
                <span className="text-sm font-bold">3</span>
              </div>
              <span>售后经理复核 → 风险告知</span>
            </div>
          </div>
        </div>

        <div className="w-full max-w-md">
          <div className="bg-white rounded-2xl shadow-2xl p-8 animate-slide-in">
            <h2 className="font-display text-2xl font-bold text-gray-900 mb-2">登录系统</h2>
            <p className="text-gray-500 mb-6">请选择演示账号或输入账号密码</p>

            <div className="mb-6 space-y-2">
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">演示账号</p>
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.username}
                  onClick={() => selectAccount(acc)}
                  className={`w-full flex items-center justify-between p-3 rounded-lg border transition-all ${
                    username === acc.username
                      ? 'border-primary-500 bg-primary-50'
                      : 'border-gray-200 hover:border-primary-300 hover:bg-gray-50'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-primary-100 rounded-full flex items-center justify-center">
                      <User className="w-5 h-5 text-primary-700" />
                    </div>
                    <div className="text-left">
                      <p className="font-medium text-gray-900">{acc.name}</p>
                      <p className="text-xs text-gray-500">{ROLE_LABELS[acc.role]}</p>
                    </div>
                  </div>
                  <ChevronRight className={`w-5 h-5 transition-colors ${
                    username === acc.username ? 'text-primary-500' : 'text-gray-300'
                  }`} />
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">用户名</label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">密码</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                    required
                  />
                </div>
              </div>

              {error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-600">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-primary-700 text-white font-medium rounded-lg hover:bg-primary-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? '登录中...' : '登 录'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
