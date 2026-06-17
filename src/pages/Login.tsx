import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mountain, User, Lock, LogIn } from 'lucide-react';
import { useAuthStore } from '@/store/auth';
import { api } from '@/utils/api';

export default function Login() {
  const navigate = useNavigate();
  const { setAuth, isAuthenticated } = useAuthStore();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (isAuthenticated()) {
    navigate('/', { replace: true });
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await api.post<{ token: string; user: { id: number; username: string; role: string; displayName: string } }>('/auth/login', { username, password });
      setAuth(data.token, { ...data.user, role: data.user.role as 'ticket_staff' | 'dispatcher' | 'manager' });
      navigate('/');
    } catch (err: any) {
      setError(err.message || '登录失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-scenic-600 via-scenic-700 to-scenic-900 relative overflow-hidden">
      <div className="absolute inset-0 opacity-10">
        <div className="absolute top-20 left-10 w-72 h-72 bg-white rounded-full blur-3xl" />
        <div className="absolute bottom-20 right-10 w-96 h-96 bg-scenic-300 rounded-full blur-3xl" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-scenic-400 rounded-full blur-3xl" />
      </div>

      <div className="w-full max-w-md relative z-10">
        <div className="bg-white/95 backdrop-blur-sm rounded-2xl shadow-2xl p-8">
          <div className="flex flex-col items-center mb-8">
            <div className="w-14 h-14 bg-scenic-700 rounded-xl flex items-center justify-center mb-4">
              <Mountain className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-xl font-bold text-zinc-800">景区运营公司 · 游客投诉单系统</h1>
            <p className="text-sm text-zinc-400 mt-1">Scenic Complaint Management</p>
          </div>

          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-600 text-center">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-zinc-600 mb-1.5">用户名</label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="input-field pl-10"
                  placeholder="请输入用户名"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-zinc-600 mb-1.5">密码</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-field pl-10"
                  placeholder="请输入密码"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full flex items-center justify-center gap-2 py-2.5"
            >
              {loading ? (
                <span className="inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <LogIn className="w-4 h-4" />
              )}
              {loading ? '登录中...' : '登 录'}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-zinc-100">
            <p className="text-xs text-zinc-400 mb-2 text-center">演示账号</p>
            <div className="grid grid-cols-3 gap-2">
              {[
                { user: 'ticket01', label: '票务专员' },
                { user: 'dispatch01', label: '现场调度' },
                { user: 'manager01', label: '景区经理' },
              ].map((item) => (
                <button
                  key={item.user}
                  type="button"
                  onClick={() => { setUsername(item.user); setPassword('123456'); }}
                  className="text-xs text-center p-2 rounded-lg bg-zinc-50 hover:bg-scenic-50 hover:text-scenic-700 transition-colors border border-zinc-100"
                >
                  <span className="block font-medium">{item.user}</span>
                  <span className="text-zinc-400">{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
