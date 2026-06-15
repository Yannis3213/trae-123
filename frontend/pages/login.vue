<template>
  <div class="login-container">
    <div class="login-card">
      <h1 class="login-title">广告代理公司-月底集中处理</h1>
      <p class="login-subtitle">素材审核单系统</p>
      
      <div class="form-group">
        <label class="form-label">用户名</label>
        <select v-model="username" class="form-select">
          <option value="registrar">registrar - 素材审核登记员</option>
          <option value="supervisor">supervisor - 素材审核主管</option>
          <option value="reviewer">reviewer - 广告代理公司复核负责人</option>
        </select>
      </div>
      
      <div class="form-group">
        <label class="form-label">密码</label>
        <input v-model="password" type="password" class="form-input" placeholder="请输入密码" />
      </div>
      
      <button class="btn btn-primary login-btn" @click="handleLogin" :disabled="loading">
        {{ loading ? '登录中...' : '登录' }}
      </button>
      
      <div v-if="error" style="color: #f5222d; margin-top: 12px; font-size: 13px;">
        {{ error }}
      </div>
      
      <div class="demo-users">
        <p style="font-size: 13px; color: #999; margin-bottom: 8px;">演示账号（密码均为 123456）：</p>
        <div class="demo-user-item"><strong>registrar</strong> 素材审核登记员 - 发起补正</div>
        <div class="demo-user-item"><strong>supervisor</strong> 素材审核主管 - 办理、退回补正</div>
        <div class="demo-user-item"><strong>reviewer</strong> 广告代理公司复核负责人 - 归档</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
const username = ref('registrar')
const password = ref('123456')
const loading = ref(false)
const error = ref('')

const { login } = useAuth()

const handleLogin = async () => {
  loading.value = true
  error.value = ''
  
  const result = await login(username.value, password.value)
  
  if (result.success) {
    navigateTo('/')
  } else {
    error.value = result.message || '登录失败'
  }
  
  loading.value = false
}
</script>
