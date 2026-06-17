import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CircleCheckBig, User, Crown, LogIn } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { api } from '@/utils/api';
import { UserRole, ROLE_LABELS } from '@/types';

const ROLE_ACCOUNTS: Record<UserRole, { username: string; icon: React.ReactNode }> = {
  front_desk: {
    username: 'frontdesk',
    icon: <CircleCheckBig className="w-6 h-6" />,
  },
  dentist: {
    username: 'dentist',
    icon: <User className="w-6 h-6" />,
  },
  director: {
    username: 'director',
    icon: <Crown className="w-6 h-6" />,
  },
};

const ROLE_COLORS: Record<UserRole, string> = {
  front_desk: 'border-blue-200 bg-blue-50 hover:bg-blue-100 hover:border-blue-300',
  dentist: 'border-green-200 bg-green-50 hover:bg-green-100 hover:border-green-300',
  director: 'border-purple-200 bg-purple-50 hover:bg-purple-100 hover:border-purple-300',
};

const ROLE_ICON_COLORS: Record<UserRole, string> = {
  front_desk: 'text-blue-500',
  dentist: 'text-green-500',
  director: 'text-purple-500',
};

export const Login: React.FC = () => {
  const navigate = useNavigate();
  const login = useAuthStore((state) => state.login);
  const [selectedRole, setSelectedRole] = useState<UserRole | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (role: UserRole) => {
    setLoading(true);
    setError('');
    try {
      const account = ROLE_ACCOUNTS[role];
      const response = await api.login(account.username, '123456') as {
        token: string;
        user: { id: string; name: string; role: UserRole };
      };
      login(response.token, response.user);
      navigate('/');
    } catch (e: any) {
      setError(e.message || '登录失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 via-white to-primary-50 flex items-center justify-center p-6">
      <div className="w-full max-w-lg animate-fade-in">
        <div className="text-center mb-8">
          <div className="w-20 h-20 bg-primary-500 rounded-3xl flex items-center justify-center mx-auto mb-4 shadow-xl">
            <span className="text-white font-bold text-3xl">牙</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-800 mb-2">
            口腔连锁门诊-月底集中处理预约记录系统
          </h1>
          <p className="text-gray-500">请选择您的角色登录系统</p>
        </div>

        <div className="card p-6 space-y-4">
          {(Object.keys(ROLE_ACCOUNTS) as UserRole[]).map((role) => (
            <button
              key={role}
              onClick={() => setSelectedRole(role)}
              className={`w-full p-4 rounded-xl border-2 transition-all duration-200 flex items-center gap-4 ${
                selectedRole === role
                  ? `${ROLE_COLORS[role]} border-current`
                  : 'border-gray-100 bg-white hover:bg-gray-50'
              }`}
            >
              <div className={`p-3 rounded-xl bg-white ${ROLE_ICON_COLORS[role]}`}>
                {ROLE_ACCOUNTS[role].icon}
              </div>
              <div className="flex-1 text-left">
                <div className="font-semibold text-gray-800">
                  {ROLE_LABELS[role]}
                </div>
                <div className="text-xs text-gray-500">
                  账号：{ROLE_ACCOUNTS[role].username} / 123456
                </div>
              </div>
              {selectedRole === role && (
                <div className="w-5 h-5 rounded-full bg-primary-500 flex items-center justify-center">
                  <svg
                    className="w-3 h-3 text-white"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={3}
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                </div>
              )}
            </button>
          ))}

          {error && (
            <div className="p-3 bg-red-50 text-red-600 rounded-lg text-sm">
              {error}
            </div>
          )}

          <button
            onClick={() => selectedRole && handleLogin(selectedRole)}
            disabled={!selectedRole || loading}
            className={`w-full py-3 rounded-xl font-semibold transition-all flex items-center justify-center gap-2 ${
              selectedRole && !loading
                ? 'bg-primary-500 text-white hover:bg-primary-600 shadow-lg shadow-primary-500/30'
                : 'bg-gray-200 text-gray-400 cursor-not-allowed'
            }`}
          >
            <LogIn className="w-5 h-5" />
            {loading ? '登录中...' : '登录系统'}
          </button>

          <div className="text-center text-xs text-gray-400 pt-2">
            演示密码统一为：123456
          </div>
        </div>
      </div>
    </div>
  );
};
