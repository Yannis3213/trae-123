import { component$, useSignal } from '@builder.io/qwik';
import { useNavigate } from '@builder.io/qwik-city';
import { api } from '@/utils/api';
import { setAuth } from '@/utils/auth';
import { showToast, ToastContainer } from '@/components/Toast';

export default component$(() => {
  const username = useSignal('');
  const password = useSignal('');
  const loading = useSignal(false);
  const nav = useNavigate();

  const handleLogin = async () => {
    if (!username.value || !password.value) {
      showToast('warning', '请输入用户名和密码');
      return;
    }

    loading.value = true;
    try {
      const res = await api.login({
        username: username.value,
        password: password.value,
      });

      if (res.code === 0 && res.data) {
        setAuth(res.data.token, res.data.user);
        showToast('success', '登录成功');
        nav('/');
      } else {
        showToast('error', res.message);
      }
    } catch (e) {
      showToast('error', '登录失败，请稍后重试');
    } finally {
      loading.value = false;
    }
  };

  return (
    <div class="min-h-screen bg-gradient-to-br from-primary-50 via-white to-primary-100 flex items-center justify-center p-4">
      <ToastContainer />
      
      <div class="w-full max-w-md">
        <div class="text-center mb-8">
          <div class="inline-flex items-center justify-center w-16 h-16 bg-primary-500 rounded-xl mb-4 shadow-lg">
            <svg class="w-10 h-10 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </div>
          <h1 class="text-2xl font-bold text-neutral-700 mb-2">证券营业部开户复核单系统</h1>
          <p class="text-neutral-500">批量导入后校验开户复核单</p>
        </div>

        <div class="bg-white rounded-xl shadow-card border border-neutral-200 p-8">
          <div class="space-y-6">
            <div>
              <label class="label">用户名</label>
              <input
                type="text"
                class="input"
                placeholder="请输入用户名"
                value={username.value}
                onInput$={(e) => username.value = (e.target as HTMLInputElement).value}
                onKeyDown$={(e) => e.key === 'Enter' && handleLogin()}
              />
            </div>

            <div>
              <label class="label">密码</label>
              <input
                type="password"
                class="input"
                placeholder="请输入密码"
                value={password.value}
                onInput$={(e) => password.value = (e.target as HTMLInputElement).value}
                onKeyDown$={(e) => e.key === 'Enter' && handleLogin()}
              />
            </div>

            <button
              class="btn-primary w-full"
              disabled={loading.value}
              onClick$={handleLogin}
            >
              {loading.value ? (
                <>
                  <svg class="animate-spin w-5 h-5" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  登录中...
                </>
              ) : '登 录'}
            </button>
          </div>

          <div class="mt-6 pt-6 border-t border-neutral-100">
            <p class="text-sm text-neutral-500 mb-3">演示账号：</p>
            <div class="grid grid-cols-1 gap-2 text-xs">
              <div class="flex items-center justify-between p-2 bg-neutral-50 rounded-md">
                <span class="text-neutral-600">理财顾问：</span>
                <code class="text-primary-600 font-mono">advisor / 123456</code>
              </div>
              <div class="flex items-center justify-between p-2 bg-neutral-50 rounded-md">
                <span class="text-neutral-600">合规专员：</span>
                <code class="text-primary-600 font-mono">specialist / 123456</code>
              </div>
              <div class="flex items-center justify-between p-2 bg-neutral-50 rounded-md">
                <span class="text-neutral-600">营业部经理：</span>
                <code class="text-primary-600 font-mono">manager / 123456</code>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
