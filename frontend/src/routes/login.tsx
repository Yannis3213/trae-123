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
      const user = login(username(), password());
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

          <div class="mt-6 p-4 bg-gray-50 rounded-lg">
            <div class="text-sm font-medium text-gray-700 mb-2">演示账号：</div>
            <div class="space-y-1 text-sm text-gray-600">
              <div>
                <span class="font-mono bg-gray-200 px-2 py-0.5 rounded">secretary</span> /{' '}
                <span class="font-mono bg-gray-200 px-2 py-0.5 rounded">123456</span>
                <span class="ml-2 text-gray-500">- 科室秘书</span>
              </div>
              <div>
                <span class="font-mono bg-gray-200 px-2 py-0.5 rounded">doctor</span> /{' '}
                <span class="font-mono bg-gray-200 px-2 py-0.5 rounded">123456</span>
                <span class="ml-2 text-gray-500">- 质控医生</span>
              </div>
              <div>
                <span class="font-mono bg-gray-200 px-2 py-0.5 rounded">director</span> /{' '}
                <span class="font-mono bg-gray-200 px-2 py-0.5 rounded">123456</span>
                <span class="ml-2 text-gray-500">- 医务部主任</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
