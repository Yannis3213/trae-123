import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Zap, User, Shield, Briefcase } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';

const roles = [
  {
    role: 'customer_manager',
    label: '客户经理',
    desc: '创建和管理交易申报单',
    icon: User,
    username: 'customer_manager1',
    password: 'password123',
    gradient: 'from-blue-600 to-blue-800',
  },
  {
    role: 'transaction_specialist',
    label: '交易专员',
    desc: '处理和推进申报单流程',
    icon: Briefcase,
    username: 'transaction_specialist1',
    password: 'password123',
    gradient: 'from-amber-500 to-amber-700',
  },
  {
    role: 'risk_manager',
    label: '风控经理',
    desc: '复核和归档已审核申报单',
    icon: Shield,
    username: 'risk_manager1',
    password: 'password123',
    gradient: 'from-emerald-600 to-emerald-800',
  },
];

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const login = useAuthStore((s) => s.login);
  const loading = useAuthStore((s) => s.loading);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const user = await login(username, password);
      let defaultTab = 'registration';
      if (user.role === 'transaction_specialist') defaultTab = 'processing';
      else if (user.role === 'risk_manager') defaultTab = 'review';
      navigate(`/declarations?tab=${defaultTab}`);
    } catch (err: any) {
      setError(err.message || '登录失败');
    }
  };

  const handleRoleClick = (r: (typeof roles)[0]) => {
    setUsername(r.username);
    setPassword(r.password);
  };

  return (
    <div className="min-h-screen bg-primary flex items-center justify-center p-6">
      <div className="w-full max-w-4xl">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-3 mb-4">
            <Zap className="w-10 h-10 text-gold" />
            <h1 className="text-4xl font-bold text-gold">售电公司交易申报单系统</h1>
          </div>
          <p className="text-white/60 text-lg">月底集中处理交易申报单管理平台</p>
        </div>

        <div className="grid grid-cols-3 gap-6 mb-8">
          {roles.map((r) => (
            <button
              key={r.role}
              onClick={() => handleRoleClick(r)}
              className={`bg-gradient-to-br ${r.gradient} rounded-xl p-6 text-white text-left transition-transform hover:scale-105 hover:shadow-2xl`}
            >
              <r.icon className="w-8 h-8 mb-3 opacity-90" />
              <h3 className="text-lg font-bold mb-1">{r.label}</h3>
              <p className="text-sm opacity-80">{r.desc}</p>
              <p className="text-xs mt-3 opacity-60">账号: {r.username} / {r.password}</p>
            </button>
          ))}
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-white/10 backdrop-blur-sm rounded-xl p-8 max-w-md mx-auto"
        >
          <div className="space-y-4">
            <div>
              <label className="block text-white/80 text-sm mb-1">用户名</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-4 py-2.5 rounded-lg bg-white/10 border border-white/20 text-white placeholder-white/40 focus:outline-none focus:border-gold"
                placeholder="请输入用户名"
              />
            </div>
            <div>
              <label className="block text-white/80 text-sm mb-1">密码</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-2.5 rounded-lg bg-white/10 border border-white/20 text-white placeholder-white/40 focus:outline-none focus:border-gold"
                placeholder="请输入密码"
              />
            </div>
            {error && <p className="text-red-400 text-sm">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="w-full btn-gold py-3 text-base disabled:opacity-50"
            >
              {loading ? '登录中...' : '登 录'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
