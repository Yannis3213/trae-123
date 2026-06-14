<template>
  <div class="login-page">
    <div class="login-card">
      <h1 class="login-title">小贷公司-批量导入后校验展期申请系统</h1>
      <p class="login-subtitle">请选择角色登录</p>
      <div v-if="errorMsg" class="alert alert-error">{{ errorMsg }}</div>
      <div class="role-cards">
        <div
          v-for="u in users"
          :key="u.id"
          class="role-card"
          :class="{ selected: selectedUser?.id === u.id }"
          @click="selectedUser = u"
        >
          <div class="role-icon">{{ u.role === 'credit_officer' ? '📋' : u.role === 'review_supervisor' ? '🔍' : '✅' }}</div>
          <div class="role-name">{{ u.display_name }}</div>
          <div class="role-badge">{{ u.role_display }}</div>
        </div>
      </div>
      <div class="form-group" v-if="!selectedUser">
        <label>或手动输入</label>
        <input v-model="username" placeholder="用户名" @keyup.enter="handleLogin" />
        <input v-model="password" type="password" placeholder="密码" @keyup.enter="handleLogin" style="margin-top:8px" />
      </div>
      <button class="btn btn-primary login-btn" @click="handleLogin" :disabled="loading">
        {{ loading ? '登录中...' : '登 录' }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
const auth = useAuth()
const api = useApi()
const router = useRouter()

const username = ref('')
const password = ref('')
const loading = ref(false)
const errorMsg = ref('')
const selectedUser = ref<any>(null)
const users = ref<any[]>([])

const quickLoginUsers = [
  { id: 0, username: 'credit_officer', password: '123456', display_name: '张信贷', role: 'credit_officer', role_display: '信贷员' },
  { id: 0, username: 'review_supervisor', password: '123456', display_name: '李审核', role: 'review_supervisor', role_display: '展期审核主管' },
  { id: 0, username: 'review_manager', password: '123456', display_name: '王复核', role: 'review_manager', role_display: '小贷公司复核负责人' },
]

onMounted(async () => {
  const { data } = await api.listUsers()
  if (data) {
    users.value = quickLoginUsers.map((qu, i) => ({
      ...qu,
      id: (data as any[])[i]?.id || 0,
      display_name: (data as any[])[i]?.display_name || qu.display_name,
    }))
  } else {
    users.value = quickLoginUsers
  }
})

const handleLogin = async () => {
  loading.value = true
  errorMsg.value = ''
  const loginUser = selectedUser.value?.username || username.value
  const loginPass = selectedUser.value ? '123456' : password.value
  if (!loginUser) {
    errorMsg.value = '请选择角色或输入用户名'
    loading.value = false
    return
  }
  const { data, error } = await api.login(loginUser, loginPass)
  if (error) {
    errorMsg.value = error.detail || '登录失败'
    loading.value = false
    return
  }
  auth.value = {
    user: data,
    token: data.token,
    isLoggedIn: true,
  }
  router.push('/')
}
</script>

<style scoped>
.login-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
}
.login-card {
  background: #fff;
  border-radius: 12px;
  padding: 40px;
  width: 520px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.15);
}
.login-title { font-size: 22px; font-weight: 700; text-align: center; color: var(--gray-800); }
.login-subtitle { text-align: center; color: var(--gray-500); margin: 8px 0 24px; font-size: 14px; }
.role-cards { display: flex; gap: 12px; margin-bottom: 20px; }
.role-card {
  flex: 1;
  padding: 16px 12px;
  border: 2px solid var(--gray-200);
  border-radius: 8px;
  text-align: center;
  cursor: pointer;
  transition: all 0.2s;
}
.role-card:hover { border-color: var(--primary); background: var(--primary-light); }
.role-card.selected { border-color: var(--primary); background: var(--primary-light); }
.role-icon { font-size: 28px; margin-bottom: 8px; }
.role-name { font-size: 14px; font-weight: 600; margin-bottom: 4px; }
.role-badge { font-size: 11px; color: var(--primary); }
.login-btn { width: 100%; padding: 12px; font-size: 16px; margin-top: 12px; }
</style>
