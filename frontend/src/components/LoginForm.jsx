import { useState } from 'preact/hooks';
import useStore from '../store';

const DEMO_ACCOUNTS = [
  { username: 'manager01', password: '123456', label: '客户经理' },
  { username: 'supervisor01', password: '123456', label: '运营主管' },
  { username: 'president01', password: '123456', label: '支行行长' },
];

export default function LoginForm() {
  const { login } = useStore();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(username, password);
    } catch (err) {
      setError(err.message || '登录失败，请检查用户名和密码');
    }
    setLoading(false);
  };

  const handleDemoLogin = async (account) => {
    setError('');
    setLoading(true);
    try {
      await login(account.username, account.password);
    } catch (err) {
      setError(err.message || '登录失败');
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#1a365d] to-[#2a4a7f] flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-2xl w-full max-w-md p-8">
        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold text-[#1a365d] mb-2">银行贷款申请系统</h1>
          <p className="text-gray-500 text-sm">月底集中处理贷款申请平台</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">用户名</label>
            <input
              type="text"
              value={username}
              onInput={(e) => setUsername(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a365d] focus:border-transparent"
              placeholder="请输入用户名"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">密码</label>
            <input
              type="password"
              value={password}
              onInput={(e) => setPassword(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a365d] focus:border-transparent"
              placeholder="请输入密码"
            />
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-2.5 text-sm text-[#e53e3e]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#1a365d] text-white py-2.5 rounded-lg text-sm font-medium hover:bg-[#2a4a7f] transition-colors disabled:opacity-50"
          >
            {loading ? '登录中...' : '登录'}
          </button>
        </form>

        <div className="mt-6">
          <p className="text-xs text-gray-400 text-center mb-3">演示账号快速登录</p>
          <div className="flex gap-2">
            {DEMO_ACCOUNTS.map((account) => (
              <button
                key={account.username}
                onClick={() => handleDemoLogin(account)}
                disabled={loading}
                className="flex-1 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50 hover:border-[#1a365d] transition-colors disabled:opacity-50"
              >
                {account.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
