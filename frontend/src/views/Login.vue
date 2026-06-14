<template>
  <div class="login-container">
    <div class="login-bg"></div>
    <div class="login-box">
      <div class="login-header">
        <div class="logo-circle">
          <el-icon :size="36"><Document /></el-icon>
        </div>
        <h1 class="title">证照领取管理系统</h1>
        <p class="subtitle">Certificate Receipt Management System</p>
      </div>
      
      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        size="large"
        class="login-form"
        @keyup.enter="handleLogin"
      >
        <el-form-item prop="username">
          <el-input
            v-model="form.username"
            placeholder="请输入用户名"
            prefix-icon="User"
            clearable
          />
        </el-form-item>
        
        <el-form-item prop="password">
          <el-input
            v-model="form.password"
            type="password"
            placeholder="请输入密码"
            prefix-icon="Lock"
            show-password
          />
        </el-form-item>
        
        <el-form-item prop="demoRole">
          <el-select v-model="form.demoRole" placeholder="演示角色切换（点击自动登录）" @change="handleRoleChange">
            <el-option
              v-for="(item, key) in RoleMap"
              :key="key"
              :label="`${item.label} - ${item.desc}`"
              :value="key"
            />
          </el-select>
        </el-form-item>
        
        <el-form-item>
          <el-button
            type="primary"
            class="login-btn"
            :loading="loading"
            @click="handleLogin"
          >
            <el-icon><Right /></el-icon>
            登 录
          </el-button>
        </el-form-item>
      </el-form>
      
      <div class="login-tips">
        <el-alert type="info" :closable="false" show-icon>
          <div class="tips-content">
            <p><strong>演示账号：</strong></p>
            <p>窗口受理员：clerk01 / 123456</p>
            <p>审批科员：officer01 / 123456</p>
            <p>大厅负责人：manager01 / 123456</p>
          </div>
        </el-alert>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { Document, User, Lock, Right } from '@element-plus/icons-vue'
import { useUserStore } from '@/stores/user'
import { RoleMap, Role } from '@/utils/constants'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const formRef = ref<FormInstance>()
const loading = ref(false)

const form = reactive({
  username: '',
  password: '',
  demoRole: '' as Role | ''
})

const rules: FormRules = {
  username: [{ required: true, message: '请输入用户名', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }]
}

onMounted(() => {
  if (route.query.role && RoleMap[route.query.role as string]) {
    handleRoleChange(route.query.role as Role)
  }
})

function handleRoleChange(role: Role) {
  const roleConfig = RoleMap[role]
  if (roleConfig) {
    form.username = roleConfig.username
    form.password = roleConfig.password
    handleLogin()
  }
}

async function handleLogin() {
  if (!formRef.value) return
  try {
    await formRef.value.validate()
  } catch (e) {
    return
  }
  
  loading.value = true
  try {
    await userStore.login(form.username, form.password)
    if (form.demoRole) {
      await userStore.switchRole(form.demoRole)
    }
    ElMessage.success('登录成功')
    const redirect = route.query.redirect as string || '/dashboard'
    router.push(redirect)
  } catch (e: any) {
    console.error(e)
    ElMessage.error(e.message || '登录失败，请检查用户名和密码')
  } finally {
    loading.value = false
  }
}
</script>

<style lang="scss" scoped>
.login-container {
  width: 100vw;
  height: 100vh;
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}

.login-bg {
  position: absolute;
  inset: 0;
  background: linear-gradient(135deg, #1e3a8a 0%, #1d4ed8 50%, #2563eb 100%);
  z-index: 0;
  
  &::before {
    content: '';
    position: absolute;
    top: -50%;
    right: -20%;
    width: 800px;
    height: 800px;
    background: rgba(255, 255, 255, 0.05);
    border-radius: 50%;
  }
  
  &::after {
    content: '';
    position: absolute;
    bottom: -30%;
    left: -10%;
    width: 600px;
    height: 600px;
    background: rgba(255, 255, 255, 0.05);
    border-radius: 50%;
  }
}

.login-box {
  position: relative;
  z-index: 1;
  width: 460px;
  background: rgba(255, 255, 255, 0.98);
  border-radius: 16px;
  padding: 48px 40px 32px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
}

.login-header {
  text-align: center;
  margin-bottom: 36px;
  
  .logo-circle {
    width: 72px;
    height: 72px;
    background: linear-gradient(135deg, #1d4ed8, #3b82f6);
    border-radius: 16px;
    color: #fff;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 20px;
    box-shadow: 0 8px 24px rgba(29, 78, 216, 0.3);
  }
  
  .title {
    font-size: 24px;
    font-weight: 700;
    color: #111827;
    margin: 0 0 8px;
  }
  
  .subtitle {
    font-size: 13px;
    color: #6b7280;
    margin: 0;
    letter-spacing: 1px;
  }
}

.login-form {
  .login-btn {
    width: 100%;
    height: 44px;
    font-size: 16px;
    font-weight: 500;
    letter-spacing: 8px;
  }
}

.login-tips {
  margin-top: 24px;
  
  .tips-content {
    font-size: 12px;
    line-height: 1.8;
    
    p {
      margin: 2px 0;
    }
  }
}
</style>
