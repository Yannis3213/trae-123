<template>
  <div class="min-h-screen bg-[var(--color-secondary)] flex items-center justify-center">
    <div class="w-full max-w-md mx-4">
      <div class="text-center mb-8">
        <h1 class="font-serif text-3xl text-primary">社区团购平台</h1>
        <p class="text-sm text-gray-500 mt-2">历史记录追溯团购订单系统</p>
      </div>

      <div class="bg-white rounded-xl shadow-lg p-8">
        <h2 class="font-serif text-xl text-center mb-6">系统登录</h2>

        <div v-if="errorMsg" class="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
          {{ errorMsg }}
        </div>

        <form @submit.prevent="handleLogin" class="space-y-4">
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">用户名</label>
            <input
              v-model="form.username"
              type="text"
              class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
              placeholder="请输入用户名"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">密码</label>
            <input
              v-model="form.password"
              type="password"
              class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
              placeholder="请输入密码"
            />
          </div>
          <button
            type="submit"
            :disabled="loading"
            class="w-full py-2.5 bg-primary text-white rounded-lg hover:bg-primary-light transition-colors disabled:opacity-50"
          >
            {{ loading ? '登录中...' : '登录' }}
          </button>
        </form>

        <div class="mt-6 pt-4 border-t border-gray-100">
          <p class="text-xs text-gray-400 mb-3">演示账号：</p>
          <div class="grid grid-cols-2 gap-2 text-xs">
            <button @click="fillDemo('registrar', 'registrar123')" class="p-2 bg-gray-50 rounded hover:bg-gray-100 text-left transition-colors">
              <div class="font-medium text-gray-700">团购登记员</div>
              <div class="text-gray-400">registrar</div>
            </button>
            <button @click="fillDemo('auditor', 'auditor123')" class="p-2 bg-gray-50 rounded hover:bg-gray-100 text-left transition-colors">
              <div class="font-medium text-gray-700">审核主管</div>
              <div class="text-gray-400">auditor</div>
            </button>
            <button @click="fillDemo('reviewer', 'reviewer123')" class="p-2 bg-gray-50 rounded hover:bg-gray-100 text-left transition-colors">
              <div class="font-medium text-gray-700">复核负责人</div>
              <div class="text-gray-400">reviewer</div>
            </button>
            <button @click="fillDemo('city_manager', 'manager123')" class="p-2 bg-gray-50 rounded hover:bg-gray-100 text-left transition-colors">
              <div class="font-medium text-gray-700">城市经理</div>
              <div class="text-gray-400">city_manager</div>
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
definePageMeta({ layout: 'blank' })

const { login, restore, isLoggedIn } = useAuth()

const form = reactive({ username: '', password: '' })
const loading = ref(false)
const errorMsg = ref('')

onMounted(() => {
  restore()
  if (isLoggedIn.value) {
    navigateTo('/orders')
  }
})

watch(isLoggedIn, (val) => {
  if (val) navigateTo('/orders')
})

const handleLogin = async () => {
  if (!form.username || !form.password) {
    errorMsg.value = '请输入用户名和密码'
    return
  }
  loading.value = true
  errorMsg.value = ''
  try {
    await login(form)
  } catch (e: any) {
    errorMsg.value = e.message || '登录失败'
  } finally {
    loading.value = false
  }
}

const fillDemo = (username: string, password: string) => {
  form.username = username
  form.password = password
}
</script>
