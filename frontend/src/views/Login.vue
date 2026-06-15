<template>
  <div style="min-height:100vh; display:flex; align-items:center; justify-content:center;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);">
    <div class="card" style="width:420px; padding:32px;">
      <div style="text-align:center; margin-bottom:28px;">
        <div style="font-size:48px; margin-bottom:8px;">🐾</div>
        <div class="page-title" style="font-size:22px;">宠物医院住院护理单审批系统</div>
        <div class="text-gray text-sm mt-2">围绕住院护理单的登记 → 接单 → 验收 → 复核归档 闭环</div>
      </div>
      <div class="form-group">
        <label class="form-label">账号</label>
        <input v-model="form.username" class="form-input" placeholder="请输入账号" @keyup.enter="handleLogin" />
      </div>
      <div class="form-group">
        <label class="form-label">密码</label>
        <input v-model="form.password" type="password" class="form-input" placeholder="请输入密码" @keyup.enter="handleLogin" />
      </div>
      <button class="btn btn-primary w-full" style="padding:10px;" :disabled="loading" @click="handleLogin">
        {{ loading ? '登录中...' : '登 录' }}
      </button>
      <div style="margin-top:20px; padding:14px; background:#f7fafc; border-radius:6px; font-size:12px; color:#4a5568;">
        <div class="font-semibold mb-2">🎯 演示账号 (密码均为 123456)：</div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px 12px; line-height:1.9;">
          <div><b>nurse1</b> 李护士 <span class="role-tag role-REGISTER" style="padding:1px 6px;">登记员</span></div>
          <div><b>nurse2</b> 王护士 <span class="role-tag role-REGISTER" style="padding:1px 6px;">登记员</span></div>
          <div><b>vet1</b> 张医师 <span class="role-tag role-VET" style="padding:1px 6px;">兽医师</span></div>
          <div><b>vet2</b> 刘医师 <span class="role-tag role-VET" style="padding:1px 6px;">兽医师</span></div>
          <div><b>nurse_supervisor</b> 赵主管 <span class="role-tag role-SUPERVISOR" style="padding:1px 6px;">主管</span></div>
          <div><b>director1</b> 陈院长 <span class="role-tag role-DIRECTOR" style="padding:1px 6px;">院长</span></div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { reactive, ref, inject } from 'vue'
import { useRouter } from 'vue-router'
import { useUserStore } from '../stores/user'

const userStore = useUserStore()
const router = useRouter()
const toast = inject('toast')

const form = reactive({ username: '', password: '' })
const loading = ref(false)

async function handleLogin() {
  if (!form.username || !form.password) {
    toast.warning('请输入账号密码')
    return
  }
  loading.value = true
  try {
    const res = await userStore.login(form.username, form.password)
    toast.success(`欢迎，${userStore.user?.realName}`)
    setTimeout(() => router.push('/'), 200)
  } catch (e) {
    toast.error(e.message || '登录失败')
  } finally {
    loading.value = false
  }
}
</script>
