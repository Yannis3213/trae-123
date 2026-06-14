import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardList, ShieldCheck, Award } from 'lucide-react';
import useStore from '../store/useStore';
import { login } from '../api/client';
import { ROLE_MAP } from '../../shared/types';

const ROLES = [
  {
    username: 'clerk01',
    label: '采购员',
    description: '损耗登记员 - 发起损耗记录、补正材料',
    icon: ClipboardList,
  },
  {
    username: 'supervisor01',
    label: '门店主管',
    description: '损耗审核主管 - 审核办理损耗记录',
    icon: ShieldCheck,
  },
  {
    username: 'reviewer01',
    label: '区域督导',
    description: '生鲜超市复核负责人 - 复核归档',
    icon: Award,
  },
];

export default function LoginPage() {
  const navigate = useNavigate();
  const { setUser, refreshAll } = useStore();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (username: string) => {
    setLoading(true);
    setError(null);
    try {
      const user = await login(username);
      setUser({ id: user.id, username: user.username, displayName: user.displayName, role: ROLE_MAP[user.username] || user.role });
      await refreshAll();
      navigate('/records');
    } catch (e: any) {
      setError(e.message || '登录失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 via-white to-primary-100 flex flex-col items-center justify-center p-6">
      <div className="mb-10 text-center">
        <h1 className="text-3xl font-bold text-primary-700 mb-2">
          生鲜超市-月底集中处理损耗记录系统
        </h1>
        <p className="text-gray-500 text-sm">请选择您的角色以登录系统</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-4xl w-full">
        {ROLES.map((role) => (
          <button
            key={role.username}
            onClick={() => handleLogin(role.username)}
            disabled={loading}
            className="bg-white rounded-lg border-2 border-gray-200 p-8 flex flex-col items-center gap-4 transition-all duration-200 hover:border-primary-500 hover:shadow-lg hover:-translate-y-1 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <div className="w-16 h-16 rounded-full bg-primary-50 flex items-center justify-center">
              <role.icon size={32} className="text-primary-600" />
            </div>
            <h3 className="text-lg font-semibold text-gray-800">{role.label}</h3>
            <p className="text-sm text-gray-500 text-center leading-relaxed">
              {role.description}
            </p>
          </button>
        ))}
      </div>

      {error && (
        <div className="mt-6 px-4 py-2 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm">
          {error}
        </div>
      )}

      {loading && (
        <div className="mt-6 text-primary-600 text-sm animate-pulse">正在登录...</div>
      )}
    </div>
  );
}
