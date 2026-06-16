import { createSignal, type Component } from 'solid-js';
import { useNavigate } from '@solidjs/router';
import { login } from '@/lib/auth';

const Login: Component = () => {
  const navigate = useNavigate();
  const [username, setUsername] = createSignal('');
  const [password, setPassword] = createSignal('');
  const [error, setError] = createSignal('');
  const [loading, setLoading] = createSignal(false);

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const user = await login(username(), password());
      if (user) {
        navigate('/events');
      } else {
        setError('用户名或密码错误');
      }
    } catch {
      setError('登录失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div class="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary-50 to-primary-100">
      <div class="w-full max-w-md">
        <div class="bg-white rounded-2xl shadow-xl p-8">
          <div class="text-center mb-8">
            <div class="w-16 h-16 bg-primary-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <span class="text-3xl">🏥</span>
            </div>
            <h1 class="text-2xl font-bold text-gray-900">医疗事件单系统</h1>
            <p class="text-gray-500 mt-2">三甲医院医务部-批量导入后校验医疗事件单系统</p>
          </div>

          <form onSubmit={handleSubmit} class="space-y-4">
            <div>
              <label class="label">用户名</label>
              <input
                type="text"
                value={username()}
                onInput={(e) => setUsername(e.target.value)}
                class="input"
                placeholder="请输入用户名"
                required
              />
            </div>
            <div>
              <label class="label">密码</label>
              <input
                type="password"
                value={password()}
                onInput={(e) => setPassword(e.target.value)}
                class="input"
                placeholder="请输入密码"
                required
              />
            </div>

            {error() && (
              <div class="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
                {error()}
              </div>
            )}

            <button
              type="submit"
              disabled={loading()}
              class="w-full btn-primary disabled:opacity-50"
            >
              {loading() ? '登录中...' : '登 录'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default Login;
