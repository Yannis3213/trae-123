import { h } from 'preact';
import { useState } from 'preact/hooks';
import { login } from '../hooks/useAuth';

export function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: Event) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(username, password);
      location.href = '/';
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div class="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div class="w-full max-w-md">
        <div class="card-base p-8">
          <div class="text-center mb-8">
            <div class="w-16 h-16 bg-primary-700 rounded-xl flex items-center justify-center mx-auto mb-4">
              <span class="text-white text-2xl">🔬</span>
            </div>
            <h1 class="text-lg font-bold text-slate-800">食品检测机构</h1>
            <p class="text-sm text-slate-500 mt-1">月底集中处理设备校准单系统</p>
          </div>

          <form onSubmit={handleSubmit}>
            {error && (
              <div class="mb-4 p-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-600">
                {error}
              </div>
            )}

            <div class="mb-4">
              <label class="block text-sm font-medium text-slate-700 mb-1">用户名</label>
              <input
                type="text"
                value={username}
                onInput={(e) => setUsername((e.target as HTMLInputElement).value)}
                class="input-base"
                placeholder="请输入用户名"
                required
              />
            </div>

            <div class="mb-6">
              <label class="block text-sm font-medium text-slate-700 mb-1">密码</label>
              <input
                type="password"
                value={password}
                onInput={(e) => setPassword((e.target as HTMLInputElement).value)}
                class="input-base"
                placeholder="请输入密码"
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              class="btn-primary w-full"
            >
              {loading ? '登录中...' : '登 录'}
            </button>
          </form>

          <div class="mt-6 pt-6 border-t border-slate-200">
            <p class="text-xs text-slate-400 text-center mb-2">演示账号</p>
            <div class="grid grid-cols-3 gap-2 text-xs text-slate-500 text-center">
              <div class="p-2 bg-slate-50 rounded">
                <div class="font-medium">collector</div>
                <div>收样员</div>
              </div>
              <div class="p-2 bg-slate-50 rounded">
                <div class="font-medium">engineer</div>
                <div>检测工程师</div>
              </div>
              <div class="p-2 bg-slate-50 rounded">
                <div class="font-medium">director</div>
                <div>实验室主任</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
