<template>
  <div
    class="fixed inset-0 bg-black/50 flex items-center justify-center z-[100]"
    @click.self="handleClose"
  >
    <div class="bg-white rounded-lg w-[400px] overflow-hidden">
      <div class="px-6 py-4 border-b border-gray-200">
        <h3 class="text-base font-bold text-gray-900">登录</h3>
      </div>
      <form @submit.prevent="handleLogin" class="px-6 py-6 space-y-4">
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">用户名</label>
          <input
            v-model="form.username"
            type="text"
            class="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
            :class="{ 'border-expiry-overdue': error }"
            autocomplete="username"
          />
        </div>
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">密码</label>
          <input
            v-model="form.password"
            type="password"
            class="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
            :class="{ 'border-expiry-overdue': error }"
            autocomplete="current-password"
          />
        </div>
        <p v-if="error" class="text-xs text-expiry-overdue">{{ error }}</p>
        <button
          type="submit"
          class="w-full px-4 py-2 bg-primary text-white rounded text-sm hover:bg-primary-600 transition-colors"
          :disabled="loading"
        >
          {{ loading ? '登录中...' : '登录' }}
        </button>
      </form>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useAuthStore } from '~/stores/auth'

const authStore = useAuthStore()
const loading = ref(false)
const error = ref('')

const form = reactive({
  username: '',
  password: ''
})

async function handleLogin() {
  error.value = ''
  if (!form.username || !form.password) {
    error.value = '请输入用户名和密码'
    return
  }
  loading.value = true
  try {
    await authStore.login(form)
  } catch (e: any) {
    error.value = e?.response?._data?.detail || '登录失败，请检查用户名和密码'
  } finally {
    loading.value = false
  }
}

function handleClose() {
  if (authStore.isLoggedIn) {
    authStore.showLoginModal = false
  }
}
</script>
