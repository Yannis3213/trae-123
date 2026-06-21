<template>
  <div class="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
    <div class="max-w-md w-full">
      <div class="bg-white py-8 px-6 shadow rounded-lg">
        <div class="text-center mb-8">
          <h1 class="text-2xl font-bold text-gray-900">🏥 养老护理院</h1>
          <h2 class="text-lg text-gray-600 mt-1">历史记录追溯护理计划单系统</h2>
        </div>

        <form @submit.prevent="handleLogin" class="space-y-4">
          <div>
            <label class="form-label">用户名</label>
            <input
              v-model="form.username"
              type="text"
              class="form-input"
              placeholder="请输入用户名"
            />
          </div>
          <div>
            <label class="form-label">密码</label>
            <input
              v-model="form.password"
              type="password"
              class="form-input"
              placeholder="请输入密码"
              @keyup.enter="handleLogin"
            />
          </div>

          <p v-if="error" class="text-sm text-red-600">{{ error }}</p>

          <button
            type="submit"
            class="btn btn-primary w-full justify-center"
            :disabled="loading"
          >
            {{ loading ? '登录中...' : '登 录' }}
          </button>
        </form>

        <div class="mt-6 pt-6 border-t border-gray-200">
          <p class="text-sm text-gray-500 mb-3">演示账号：</p>
          <div class="space-y-2 text-xs text-gray-600">
            <div class="flex justify-between">
              <span>护理计划登记员：</span>
              <button @click="quickLogin('registrar', '123456')" class="text-blue-600 hover:underline">registrar / 123456</button>
            </div>
            <div class="flex justify-between">
              <span>护理计划审核主管：</span>
              <button @click="quickLogin('supervisor', '123456')" class="text-blue-600 hover:underline">supervisor / 123456</button>
            </div>
            <div class="flex justify-between">
              <span>养老护理院复核负责人：</span>
              <button @click="quickLogin('reviewer', '123456')" class="text-blue-600 hover:underline">reviewer / 123456</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
const { login } = useAuth();
const router = useRouter();

const form = ref({
  username: '',
  password: '',
});
const loading = ref(false);
const error = ref('');

const handleLogin = async () => {
  loading.value = true;
  error.value = '';
  try {
    await login(form.value.username, form.value.password);
    router.push('/care-plans');
  } catch (err: any) {
    error.value = err.message;
  } finally {
    loading.value = false;
  }
};

const quickLogin = async (username: string, password: string) => {
  form.value = { username, password };
  await handleLogin();
};
</script>
