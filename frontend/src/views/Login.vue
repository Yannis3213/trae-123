<template>
  <div class="login-container">
    <div class="login-card">
      <div class="login-header">
        <el-icon :size="48" color="#409eff"><Money /></el-icon>
        <h1>{{ systemStore.shortName }}</h1>
        <p>{{ systemStore.subTitle }}</p>
      </div>
      <el-form :model="form" :rules="rules" ref="formRef" label-position="top" @submit.prevent="handleLogin">
        <el-form-item label="用户名" prop="username">
          <el-input v-model="form.username" placeholder="请输入用户名" size="large" :prefix-icon="User" />
        </el-form-item>
        <el-form-item label="密码" prop="password">
          <el-input v-model="form.password" type="password" placeholder="请输入密码" size="large" :prefix-icon="Lock" show-password @keyup.enter="handleLogin" />
        </el-form-item>
        <el-button type="primary" size="large" style="width: 100%" :loading="loading" @click="handleLogin">登 录</el-button>
      </el-form>
      <div class="demo-accounts">
        <div class="demo-title">演示账号</div>
        <div class="demo-list">
          <div class="demo-item" @click="fillForm('baoxiao', '报销专员')">
            <span class="demo-role">报销专员</span>
            <span class="demo-user">baoxiao / 123456</span>
          </div>
          <div class="demo-item" @click="fillForm('kuaiji', '费用会计')">
            <span class="demo-role">费用会计</span>
            <span class="demo-user">kuaiji / 123456</span>
          </div>
          <div class="demo-item" @click="fillForm('jingli', '财务经理')">
            <span class="demo-role">财务经理</span>
            <span class="demo-user">jingli / 123456</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Money, User, Lock } from '@element-plus/icons-vue'
import { useUserStore } from '@/stores/user'
import { useSystemStore } from '@/stores/system'

const router = useRouter()
const userStore = useUserStore()
const systemStore = useSystemStore()
const formRef = ref(null)
const loading = ref(false)

onMounted(async () => {
  await systemStore.ensureLoaded()
  document.title = `登录 - ${systemStore.systemName}`
})

const form = reactive({
  username: '',
  password: ''
})

const rules = {
  username: [{ required: true, message: '请输入用户名', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }]
}

const fillForm = (username) => {
  form.username = username
  form.password = '123456'
}

const handleLogin = async () => {
  await formRef.value.validate()
  try {
    loading.value = true
    await userStore.login(form.username, form.password)
    ElMessage.success('登录成功')
    router.push('/')
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.login-container {
  height: 100vh;
  width: 100vw;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
}

.login-card {
  width: 420px;
  background: #fff;
  border-radius: 12px;
  padding: 40px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.2);
}

.login-header {
  text-align: center;
  margin-bottom: 32px;
}

.login-header h1 {
  font-size: 22px;
  color: #303133;
  margin: 12px 0 6px;
}

.login-header p {
  font-size: 13px;
  color: #909399;
}

.demo-accounts {
  margin-top: 24px;
  padding-top: 20px;
  border-top: 1px dashed #ebeef5;
}

.demo-title {
  font-size: 13px;
  color: #909399;
  margin-bottom: 12px;
  text-align: center;
}

.demo-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.demo-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 14px;
  background: #f5f7fa;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s;
}

.demo-item:hover {
  background: #ecf5ff;
}

.demo-role {
  font-size: 13px;
  color: #303133;
  font-weight: 500;
}

.demo-user {
  font-size: 12px;
  color: #909399;
  font-family: monospace;
}
</style>
