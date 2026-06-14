<template>
  <div class="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
    <div class="w-full max-w-md">
      <div class="text-center mb-8">
        <div class="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
          <svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
          </svg>
        </div>
        <h1 class="text-2xl font-bold text-gray-900">新能源汽车充电站</h1>
        <p class="text-gray-500 mt-1">计费变更单管理系统</p>
      </div>

      <div class="card p-8">
        <h2 class="text-xl font-semibold text-gray-900 mb-6">账号登录</h2>

        <form @submit.prevent="handleLogin" class="space-y-4">
          <div>
            <label class="label">用户名</label>
            <input v-model="username" type="text" class="input" placeholder="请输入用户名" required />
          </div>

          <div>
            <label class="label">密码</label>
            <input v-model="password" type="password" class="input" placeholder="请输入密码" required />
          </div>

          <div v-if="error" class="alert alert-error">
            {{ error }}
          </div>

          <button type="submit" class="btn btn-primary w-full" :disabled="loading">
            <span v-if="loading">登录中...</span>
            <span v-else>登录</span>
          </button>
        </form>

        <div class="mt-6 pt-6 border-t border-gray-200">
          <p class="text-sm text-gray-500 mb-3">演示账号：</p>
          <div class="space-y-2 text-sm">
            <div class="flex justify-between items-center p-2 bg-gray-50 rounded cursor-pointer hover:bg-gray-100" @click="quickLogin('station01', '123456')">
              <span>站点值班员</span>
              <code class="text-gray-600">station01 / 123456</code>
            </div>
            <div class="flex justify-between items-center p-2 bg-gray-50 rounded cursor-pointer hover:bg-gray-100" @click="quickLogin('maintenance01', '123456')">
              <span>运维工程师</span>
              <code class="text-gray-600">maintenance01 / 123456</code>
            </div>
            <div class="flex justify-between items-center p-2 bg-gray-50 rounded cursor-pointer hover:bg-gray-100" @click="quickLogin('manager01', '123456')">
              <span>运营经理</span>
              <code class="text-gray-600">manager01 / 123456</code>
            </div>
            <div class="flex justify-between items-center p-2 bg-gray-50 rounded cursor-pointer hover:bg-gray-100" @click="quickLogin('auditor01', '123456')">
              <span>审计员</span>
              <code class="text-gray-600">auditor01 / 123456</code>
            </div>
          </div>
        </div>
      </div>

      <p class="text-center text-sm text-gray-500 mt-6">
        前端端口 3108 | 后端端口 8108
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
const auth = useAuthStore()

const username = ref('')
const password = ref('')
const error = ref('')
const loading = computed(() => auth.loading)

async function handleLogin() {
  error.value = ''
  const result = await auth.login(username.value, password.value)
  if (!result.success) {
    error.value = result.message || '登录失败'
  } else {
    navigateTo('/')
  }
}

async function quickLogin(user: string, pass: string) {
  username.value = user
  password.value = pass
  await handleLogin()
}
</script>
