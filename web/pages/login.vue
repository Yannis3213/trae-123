<template>
  <div class="login-page">
    <div class="login-card">
      <h1 class="login-title">投顾服务单管理系统</h1>
      <p class="login-subtitle">证券营业部 - 月底集中处理平台</p>
      
      <div class="form-item">
        <label class="form-label">账号</label>
        <input v-model="username" type="text" class="form-input" placeholder="请输入账号" />
      </div>
      
      <div class="form-item">
        <label class="form-label">密码</label>
        <input v-model="password" type="password" class="form-input" placeholder="请输入密码" @keyup.enter="handleLogin" />
      </div>
      
      <div v-if="errorMsg" class="alert alert-danger">
        {{ errorMsg }}
      </div>
      
      <button class="btn btn-primary w-full" @click="handleLogin" :disabled="loading">
        {{ loading ? '登录中...' : '登 录' }}
      </button>
      
      <div class="demo-accounts">
        <h3>演示账号</h3>
        <div class="account-list">
          <div class="account-item" @click="quickLogin('advisor01')">
            <span class="role-badge advisor">理财顾问</span>
            <span class="account-name">张理财 (advisor01)</span>
          </div>
          <div class="account-item" @click="quickLogin('compliance01')">
            <span class="role-badge compliance">合规专员</span>
            <span class="account-name">王合规 (compliance01)</span>
          </div>
          <div class="account-item" @click="quickLogin('manager01')">
            <span class="role-badge manager">营业部经理</span>
            <span class="account-name">陈经理 (manager01)</span>
          </div>
        </div>
        <p class="hint">密码统一为：123456</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '~/stores/auth'
import { apiPost } from '~/composables/useApi'

const router = useRouter()
const authStore = useAuthStore()

const username = ref('')
const password = ref('')
const errorMsg = ref('')
const loading = ref(false)

async function handleLogin() {
  if (!username.value || !password.value) {
    errorMsg.value = '请输入账号和密码'
    return
  }
  
  loading.value = true
  errorMsg.value = ''
  
  try {
    const response: any = await apiPost('/login', {
      username: username.value,
      password: password.value
    })
    
    authStore.login(response.token, response.user)
    router.push('/')
  } catch (error: any) {
    errorMsg.value = error.data?.error || '登录失败，请重试'
  } finally {
    loading.value = false
  }
}

function quickLogin(user: string) {
  username.value = user
  password.value = '123456'
  handleLogin()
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
  width: 420px;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.2);
}

.login-title {
  font-size: 24px;
  font-weight: 600;
  text-align: center;
  margin-bottom: 8px;
  color: #303133;
}

.login-subtitle {
  text-align: center;
  color: #909399;
  margin-bottom: 30px;
  font-size: 14px;
}

.demo-accounts {
  margin-top: 24px;
  padding-top: 24px;
  border-top: 1px solid #ebeef5;
}

.demo-accounts h3 {
  font-size: 14px;
  color: #606266;
  margin-bottom: 12px;
}

.account-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.account-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 6px;
  cursor: pointer;
  transition: background 0.3s;
}

.account-item:hover {
  background: #f5f7fa;
}

.role-badge {
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 500;
}

.role-badge.advisor {
  background: #ecf5ff;
  color: #409eff;
}

.role-badge.compliance {
  background: #f0f9eb;
  color: #67c23a;
}

.role-badge.manager {
  background: #fdf6ec;
  color: #e6a23c;
}

.account-name {
  font-size: 13px;
  color: #606266;
}

.hint {
  margin-top: 12px;
  text-align: center;
  color: #c0c4cc;
  font-size: 12px;
}
</style>
