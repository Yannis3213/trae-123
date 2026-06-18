import { component$, useSignal, $ } from '@builder.io/qwik';
import { useNavigate } from '@builder.io/qwik-city';
import { useAuth, ROLE_LABELS, type UserRole } from '../../stores/auth-store';
import { apiPost } from '../../utils/api';

const ACCOUNTS = [
  { username: 'clerk1', password: 'clerk123', role: 'clerk' as UserRole, label: '安全整改登记员' },
  { username: 'supervisor1', password: 'super123', role: 'supervisor' as UserRole, label: '安全整改审核主管' },
  { username: 'manager1', password: 'manager123', role: 'manager' as UserRole, label: '建筑施工项目部复核负责人' },
];

interface LoginResponse {
  token: string;
  user: {
    id: string;
    username: string;
    role: string;
    displayName: string;
  };
}

export default component$(() => {
  const auth = useAuth();
  const nav = useNavigate();
  const selectedAccount = useSignal(0);
  const password = useSignal('');
  const error = useSignal('');
  const loading = useSignal(false);

  const handleLogin = $(async () => {
    error.value = '';
    loading.value = true;
    const account = ACCOUNTS[selectedAccount.value];

    try {
      const result = await apiPost<LoginResponse>('/auth/login', null, {
        username: account.username,
        password: password.value || account.password,
      });
      auth.token = result.data.token;
      auth.userId = result.data.user.id;
      auth.username = result.data.user.username;
      auth.role = result.data.user.role as UserRole;
      auth.displayName = result.data.user.displayName;
      localStorage.setItem('auth_data', JSON.stringify({
        token: result.data.token,
        userId: result.data.user.id,
        username: result.data.user.username,
        role: result.data.user.role,
        displayName: result.data.user.displayName,
      }));
      nav('/dashboard');
    } catch (e: any) {
      error.value = e.message || '登录失败';
    } finally {
      loading.value = false;
    }
  });

  return (
    <div class="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-amber-900/30 relative overflow-hidden">
      <div class="absolute inset-0 opacity-5">
        <div class="absolute top-20 left-20 w-72 h-72 bg-amber-500 rounded-full blur-3xl"></div>
        <div class="absolute bottom-20 right-20 w-96 h-96 bg-blue-500 rounded-full blur-3xl"></div>
      </div>

      <div class="w-full max-w-md relative z-10">
        <div class="text-center mb-8">
          <div class="inline-flex items-center justify-center w-16 h-16 bg-amber-600 rounded-2xl mb-4 shadow-lg shadow-amber-600/30">
            <span class="text-3xl">🏗️</span>
          </div>
          <h1 class="text-2xl font-bold text-white">安全整改单系统</h1>
          <p class="text-white/50 text-sm mt-2">建筑施工项目部 · 月底集中处理</p>
        </div>

        <div class="bg-white/95 backdrop-blur-sm rounded-2xl shadow-2xl p-8">
          <h2 class="text-lg font-semibold text-slate-800 mb-6">选择角色登录</h2>

          <div class="space-y-3 mb-6">
            {ACCOUNTS.map((account, idx) => (
              <button
                key={idx}
                onClick$={() => { selectedAccount.value = idx; password.value = account.password; }}
                class={`w-full text-left p-4 rounded-xl border-2 transition-all ${
                  selectedAccount.value === idx
                    ? 'border-amber-500 bg-amber-50 shadow-sm'
                    : 'border-gray-200 hover:border-gray-300 bg-white'
                }`}
              >
                <div class="flex items-center gap-3">
                  <div class={`w-10 h-10 rounded-lg flex items-center justify-center text-white font-bold text-sm ${
                    account.role === 'clerk' ? 'bg-blue-500' :
                    account.role === 'supervisor' ? 'bg-amber-500' : 'bg-emerald-500'
                  }`}>
                    {account.label[0]}
                  </div>
                  <div>
                    <p class="font-medium text-slate-800 text-sm">{account.label}</p>
                    <p class="text-xs text-slate-500">{account.username}</p>
                  </div>
                </div>
              </button>
            ))}
          </div>

          <div class="mb-4">
            <label class="block text-sm font-medium text-slate-700 mb-2">密码</label>
            <input
              type="password"
              value={password.value}
              onInput$={(e) => { password.value = (e.target as HTMLInputElement).value; }}
              onKeyDown$={(e) => { if (e.key === 'Enter') handleLogin(); }}
              class="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-amber-500 focus:outline-none transition-colors text-sm"
              placeholder="请输入密码"
            />
          </div>

          {error.value && (
            <div class="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
              {error.value}
            </div>
          )}

          <button
            onClick$={handleLogin}
            disabled={loading.value}
            class="w-full py-3 bg-amber-600 hover:bg-amber-700 text-white font-medium rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-amber-600/20"
          >
            {loading.value ? '登录中...' : '登录'}
          </button>

          <p class="text-xs text-slate-400 text-center mt-4">
            演示账号密码：clerk123 / super123 / manager123
          </p>
        </div>
      </div>
    </div>
  );
});
