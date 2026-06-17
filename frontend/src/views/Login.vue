<template>
  <div class="login-container">
    <div class="login-box card-shadow">
      <div class="login-header">
        <el-icon size="40" color="#409EFF"><OfficeBuilding /></el-icon>
        <h2>中医馆-月底集中处理药材验收单系统</h2>
        <p>登录以继续</p>
      </div>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="80px" @keyup.enter="handleLogin">
        <el-form-item label="账号" prop="username">
          <el-input v-model="form.username" placeholder="请输入账号" :prefix-icon="User" />
        </el-form-item>
        <el-form-item label="密码" prop="password">
          <el-input v-model="form.password" type="password" placeholder="请输入密码" :prefix-icon="Lock" show-password />
        </el-form-item>
        <el-button type="primary" class="login-btn" :loading="loading" @click="handleLogin">登 录</el-button>
      </el-form>
      <div class="demo-accounts">
        <div class="title">演示账号（密码均为 123456）：</div>
        <el-tag v-for="acc in demoAccounts" :key="acc.username" class="mr-8 mb-8" size="small"
          @click="form.username = acc.username; form.password = '123456'">
          {{ acc.full_name }}（{{ acc.role }}）
        </el-tag>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { User, Lock } from '@element-plus/icons-vue'
import { api } from '@/api'
import { useStore } from '@/store'

const router = useRouter()
const { setUser } = useStore()
const formRef = ref(null)
const loading = ref(false)
const form = reactive({ username: '', password: '' })
const rules = {
  username: [{ required: true, message: '请输入账号', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }]
}

const demoAccounts = [
  { username: 'register', full_name: '张登记', role: '药材验收登记员' },
  { username: 'auditor', full_name: '李审核', role: '药材验收审核主管' },
  { username: 'reviewer', full_name: '王复核', role: '中医馆复核负责人' },
  { username: 'assistant', full_name: '赵助理', role: '接诊助理' },
  { username: 'doctor', full_name: '孙医师', role: '坐诊医师' },
  { username: 'pharmacy', full_name: '钱药房', role: '药房管理员' }
]

const handleLogin = async () => {
  await formRef.value?.validate()
  if (!form.username || !form.password) return
  loading.value = true
  try {
    const res = await api.login(form)
    setUser(res.user, res.token)
    ElMessage.success('登录成功')
    router.push('/')
  } catch (e) {
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.login-container {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
}
.login-box {
  width: 480px;
  padding: 40px;
  border-radius: 12px;
}
.login-header {
  text-align: center;
  margin-bottom: 30px;
}
.login-header h2 {
  font-size: 20px;
  margin: 12px 0 8px;
  color: #303133;
}
.login-header p {
  color: #909399;
  font-size: 14px;
}
.login-btn {
  width: 100%;
  height: 44px;
  font-size: 16px;
}
.demo-accounts {
  margin-top: 24px;
  padding-top: 20px;
  border-top: 1px dashed #ebeef5;
}
.demo-accounts .title {
  font-size: 13px;
  color: #909399;
  margin-bottom: 10px;
}
.demo-accounts :deep(.el-tag) {
  cursor: pointer;
}
.mr-8 { margin-right: 8px; }
.mb-8 { margin-bottom: 8px; }
</style>
