<template>
  <div class="login-page">
    <div class="login-box card">
      <h2 style="text-align: center; margin-bottom: 24px; color: #409eff;">SaaS客户成功-需求跟踪单系统</h2>
      <el-form :model="form" label-width="80px" @submit.prevent="doLogin">
        <el-form-item label="用户名">
          <el-input v-model="form.username" placeholder="如：csm01" />
        </el-form-item>
        <el-form-item label="密码">
          <el-input v-model="form.password" type="password" placeholder="默认 123456" show-password />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" style="width: 100%;" :loading="loading" @click="doLogin">登录</el-button>
        </el-form-item>
      </el-form>
      <el-divider>演示账号</el-divider>
      <el-descriptions :column="1" border size="small">
        <el-descriptions-item label="客户成功经理">csm01 / 123456</el-descriptions-item>
        <el-descriptions-item label="交付顾问">consultant01 / 123456</el-descriptions-item>
        <el-descriptions-item label="客户成功负责人">leader01 / 123456</el-descriptions-item>
      </el-descriptions>
    </div>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useAuthStore } from '~/stores/auth'

definePageMeta({ middleware: 'auth' })

const authStore = useAuthStore()
const loading = ref(false)
const form = reactive({ username: 'csm01', password: '123456' })

const doLogin = async () => {
  loading.value = true
  try {
    await authStore.login(form.username, form.password)
    ElMessage.success('登录成功')
    navigateTo('/')
  } catch (e: any) {
    ElMessage.error(e.response?.data?.message || '登录失败')
  } finally {
    loading.value = false
  }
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
.login-box {
  width: 420px;
  padding: 32px;
}
</style>
