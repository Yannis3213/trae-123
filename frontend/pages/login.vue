<template>
  <div class="login-page">
    <div class="login-card">
      <h1 class="login-title">☀️ 光伏运维系统</h1>
      <p class="login-subtitle">月底集中处理备件更换单系统</p>
      <form @submit.prevent="handleLogin">
        <div class="form-group">
          <label class="form-label">用户名</label>
          <input
            v-model="username"
            type="text"
            class="form-input"
            placeholder="请输入用户名"
            autocomplete="username"
          />
        </div>
        <div class="form-group">
          <label class="form-label">密码</label>
          <input
            v-model="password"
            type="password"
            class="form-input"
            placeholder="请输入密码"
            autocomplete="current-password"
          />
        </div>
        <div v-if="errorMsg" class="error-msg">{{ errorMsg }}</div>
        <button type="submit" class="btn btn-primary btn-lg w-full" :disabled="loading">
          <span v-if="loading" class="loading-spinner"></span>
          {{ loading ? '登录中...' : '登 录' }}
        </button>
      </form>
      <div class="login-demo">
        <div class="login-demo-title">演示账号：</div>
        <div class="login-demo-item">站点巡检员：inspector01 / 123456</div>
        <div class="login-demo-item">运维工程师：engineer01 / 123456</div>
        <div class="login-demo-item">区域负责人：manager01 / 123456</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
definePageMeta({
  layout: false
})

const { login, checkAuth, isLoggedIn } = useAuth()

const username = ref('')
const password = ref('')
const errorMsg = ref('')
const loading = ref(false)

onMounted(() => {
  checkAuth()
  if (isLoggedIn.value) {
    navigateTo('/')
  }
})

watch(isLoggedIn, (val) => {
  if (val) {
    navigateTo('/')
  }
})

const handleLogin = async () => {
  if (!username.value || !password.value) {
    errorMsg.value = '请输入用户名和密码'
    return
  }
  loading.value = true
  errorMsg.value = ''
  const result = await login(username.value, password.value)
  loading.value = false
  if (!result.success) {
    errorMsg.value = result.message || '登录失败'
  }
}
</script>

<style scoped>
.login-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-page);
}

.login-card {
  background: var(--bg-card);
  border-radius: var(--radius-card);
  box-shadow: var(--shadow-lg);
  padding: 40px;
  width: 400px;
  max-width: 90%;
}

.error-msg {
  color: var(--color-danger);
  font-size: 0.85rem;
  margin-bottom: 12px;
  padding: 6px 10px;
  background: #fef2f2;
  border-radius: var(--radius-btn);
}
</style>
