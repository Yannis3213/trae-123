<template>
  <div class="min-h-screen flex items-center justify-center bg-primary">
    <div class="w-[420px] bg-white rounded-xl shadow-2xl p-8">
      <div class="text-center mb-8">
        <div class="w-14 h-14 rounded-xl bg-accent mx-auto mb-4 flex items-center justify-center">
          <span class="text-white font-bold text-xl">PR</span>
        </div>
        <h1 class="text-xl font-bold text-primary">发布确认系统</h1>
        <p class="text-sm text-gray-400 mt-1">公关传播团队发布确认单管理平台</p>
      </div>

      <el-form ref="formRef" :model="loginForm" :rules="rules" @keyup.enter="handleLogin">
        <el-form-item prop="username">
          <el-input v-model="loginForm.username" placeholder="请输入用户名" size="large" prefix-icon="User" />
        </el-form-item>
        <el-form-item prop="password">
          <el-input v-model="loginForm.password" type="password" placeholder="请输入密码" size="large" prefix-icon="Lock" show-password />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" size="large" class="w-full el-button--primary-custom" :loading="loading" @click="handleLogin">
            登 录
          </el-button>
        </el-form-item>
      </el-form>

      <div class="mt-6">
        <p class="text-xs text-gray-400 text-center mb-3">演示账号（密码均为 123456）</p>
        <div class="grid grid-cols-3 gap-2">
          <div
            v-for="account in accounts"
            :key="account.username"
            class="text-center p-2 rounded-lg bg-gray-50 cursor-pointer hover:bg-accent/10 transition-colors"
            @click="fillAccount(account.username)"
          >
            <el-tag :type="account.tagType" size="small" effect="plain">{{ account.label }}</el-tag>
            <div class="text-xs text-gray-500 mt-1">{{ account.username }}</div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import { useAuthStore } from '@/stores/auth'

const router = useRouter()
const authStore = useAuthStore()

const formRef = ref<FormInstance>()
const loading = ref(false)

const loginForm = reactive({
  username: '',
  password: '',
})

const rules: FormRules = {
  username: [{ required: true, message: '请输入用户名', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }],
}

const accounts = [
  { username: 'registrar', label: '登记员', tagType: 'warning' as const },
  { username: 'supervisor', label: '审核主管', tagType: '' as const },
  { username: 'reviewer', label: '复核负责人', tagType: 'success' as const },
]

function fillAccount(username: string) {
  loginForm.username = username
  loginForm.password = '123456'
}

async function handleLogin() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return

  loading.value = true
  try {
    await authStore.login(loginForm.username, loginForm.password)
    ElMessage.success('登录成功')
    router.push('/')
  } catch {
    ElMessage.error('登录失败，请检查用户名和密码')
  } finally {
    loading.value = false
  }
}
</script>
