import { useState, useEffect } from 'react';
import { Lock, User, ChefHat, ClipboardCheck, Users } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import type { UserRole } from '../types';

const roleOptions: { value: UserRole; label: string; icon: any; description: string }[] = [
  { value: 'STORE_MANAGER', label: '门店店长', icon: ChefHat, description: '创建和提交菜品上新单' },
  { value: 'QC_SPECIALIST', label: '品控专员', icon: ClipboardCheck, description: '核验材料完整性' },
  { value: 'OPERATIONS_MANAGER', label: '营运经理', icon: Users, description: '最终复核和归档' },
];

const demoAccounts: Record<UserRole, { username: string; password: string }> = {
  STORE_MANAGER: { username: 'manager01', password: '123456' },
  QC_SPECIALIST: { username: 'qc01', password: '123456' },
  OPERATIONS_MANAGER: { username: 'ops01', password: '123456' },
};

export default function LoginForm() {
  const { login, isLoading, error, checkAuth } = useAuthStore();
  const [selectedRole, setSelectedRole] = useState<UserRole>('STORE_MANAGER');
  const [username, setUsername] = useState('manager01');
  const [password, setPassword] = useState('123456');

  useEffect(() => {
    checkAuth().then((isAuth) => {
      if (isAuth) {
        window.location.href = '/';
      }
    });
  }, [checkAuth]);

  useEffect(() => {
    const account = demoAccounts[selectedRole];
    setUsername(account.username);
    setPassword(account.password);
  }, [selectedRole]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const success = await login(username, password);
    if (success) {
      window.location.href = '/';
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#1e3a5f] via-[#2d5a87] to-[#1e3a5f]">
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute top-20 left-20 w-64 h-64 bg-blue-500/10 rounded-full blur-3xl" />
        <div className="absolute bottom-20 right-20 w-96 h-96 bg-blue-400/10 rounded-full blur-3xl" />
      </div>

      <div className="relative w-full max-w-2xl mx-4">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-white mb-2" style={{ fontFamily: '"Noto Serif SC", serif' }}>
            餐饮连锁总部
          </h1>
          <p className="text-xl text-blue-200">菜品上新单校验系统</p>
        </div>

        <div className="bg-white rounded-2xl shadow-2xl overflow-hidden">
          <div className="p-6 border-b border-gray-100">
            <h2 className="text-lg font-semibold text-gray-800 mb-4">选择登录角色</h2>
            <div className="grid grid-cols-3 gap-4">
              {roleOptions.map((role) => {
                const Icon = role.icon;
                const isSelected = selectedRole === role.value;
                return (
                  <button
                    key={role.value}
                    type="button"
                    onClick={() => setSelectedRole(role.value)}
                    className={`p-4 rounded-xl border-2 transition-all text-left ${
                      isSelected
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                    }`}
                  >
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center mb-2 ${
                      isSelected ? 'bg-blue-500 text-white' : 'bg-gray-100 text-gray-500'
                    }`}>
                      <Icon size={20} />
                    </div>
                    <div className={`font-medium ${isSelected ? 'text-blue-700' : 'text-gray-700'}`}>
                      {role.label}
                    </div>
                    <div className="text-xs text-gray-500 mt-1">{role.description}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">用户名</label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="请输入用户名"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">密码</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="请输入密码"
                />
              </div>
            </div>

            {error && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 bg-[#1e3a5f] text-white font-medium rounded-lg hover:bg-[#2d5a87] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? '登录中...' : '登 录'}
            </button>

            <div className="text-center text-sm text-gray-500 pt-2">
              演示账号密码均为：<span className="font-mono text-blue-600">123456</span>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
