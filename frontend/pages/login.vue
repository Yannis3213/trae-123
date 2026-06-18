<template>
  <div class="login-container">
    <el-card class="login-card" shadow="hover">
      <div class="login-header">
        <div class="logo-wrapper">
          <el-icon :size="48" color="#409eff"><Coin /></el-icon>
        </div>
        <h1 class="main-title">畜牧养殖场-出栏申请单校验系统</h1>
        <p class="sub-title">责任链：饲养员建单 → 兽医主管推进 → 场长复核</p>
      </div>

      <el-form
        ref="formRef"
        :model="loginForm"
        :rules="loginRules"
        label-width="80px"
        label-position="right"
        class="login-form"
        @keyup.enter="handleLogin"
      >
        <el-form-item label="账号" prop="username">
          <el-input
            v-model="loginForm.username"
            placeholder="请输入账号"
            prefix-icon="User"
            size="large"
            clearable
          />
        </el-form-item>

        <el-form-item label="密码" prop="password">
          <el-input
            v-model="loginForm.password"
            type="password"
            placeholder="请输入密码"
            prefix-icon="Lock"
            size="large"
            show-password
          />
        </el-form-item>

        <el-form-item>
          <el-button
            type="primary"
            size="large"
            :loading="loading"
            class="login-btn"
            @click="handleLogin"
          >
            {{ loading ? '登录中...' : '登 录' }}
          </el-button>
        </el-form-item>
      </el-form>

      <div class="quick-login">
        <div class="quick-label">快捷登录：</div>
        <div class="quick-buttons">
          <el-button
            :type="activeQuick === 'feeder' ? 'warning' : 'default'"
            size="default"
            @click="quickLogin('feeder')"
          >
            <el-icon><Avatar /></el-icon>
            饲养员
          </el-button>
          <el-button
            :type="activeQuick === 'vet' ? 'primary' : 'default'"
            size="default"
            @click="quickLogin('vet')"
          >
            <el-icon><Stethoscope /></el-icon>
            兽医
          </el-button>
          <el-button
            :type="activeQuick === 'manager' ? 'success' : 'default'"
            size="default"
            @click="quickLogin('manager')"
          >
            <el-icon><UserFilled /></el-icon>
            场长
          </el-button>
        </div>
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ElMessage, type FormInstance, type FormRules } from 'element-plus';
import { Coin, Avatar, Stethoscope, UserFilled } from '@element-plus/icons-vue';

const auth = useAuthStore();
const router = useRouter();

type QuickType = 'feeder' | 'vet' | 'manager' | null;

const formRef = ref<FormInstance>();
const loading = ref(false);
const activeQuick = ref<QuickType>(null);

const loginForm = reactive({
  username: '',
  password: '',
});

const loginRules: FormRules = {
  username: [{ required: true, message: '请输入账号', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }],
};

const quickAccounts: Record<string, { username: string; password: string }> = {
  feeder: { username: 'feeder', password: 'feeder123' },
  vet: { username: 'vet', password: 'vet123' },
  manager: { username: 'manager', password: 'manager123' },
};

const quickLogin = (type: 'feeder' | 'vet' | 'manager') => {
  activeQuick.value = type;
  const acc = quickAccounts[type];
  loginForm.username = acc.username;
  loginForm.password = acc.password;
};

const handleLogin = async () => {
  if (!formRef.value) return;
  try {
    await formRef.value.validate();
  } catch {
    return;
  }

  loading.value = true;
  try {
    await auth.login(loginForm.username, loginForm.password);
    ElMessage.success('登录成功');
    await navigateTo('/');
  } catch (err: any) {
    const msg = err?.data?.message || err?.message || '登录失败';
    ElMessage.error(msg);
  } finally {
    loading.value = false;
  }
};
</script>

<style scoped>
.login-container {
  width: 100%;
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #e0f7fa 0%, #e3f2fd 50%, #f0f9ff 100%);
  padding: 20px;
}

.login-card {
  width: 100%;
  max-width: 480px;
  border-radius: 16px;
  overflow: hidden;
  border: none;
}

.login-card :deep(.el-card__body) {
  padding: 40px 48px 36px;
}

.login-header {
  text-align: center;
  margin-bottom: 32px;
}

.logo-wrapper {
  margin-bottom: 16px;
  display: flex;
  justify-content: center;
}

.main-title {
  font-size: 22px;
  font-weight: 700;
  color: #1a237e;
  margin: 0 0 10px;
  letter-spacing: 0.5px;
}

.sub-title {
  font-size: 13px;
  color: #607d8b;
  margin: 0;
  font-weight: 500;
}

.login-form {
  margin-bottom: 28px;
}

.login-btn {
  width: 100%;
  height: 44px;
  font-size: 16px;
  font-weight: 600;
  letter-spacing: 4px;
  margin-top: 8px;
  border-radius: 8px;
}

.quick-login {
  border-top: 1px dashed #e0e0e0;
  padding-top: 24px;
}

.quick-label {
  font-size: 13px;
  color: #90a4ae;
  text-align: center;
  margin-bottom: 14px;
}

.quick-buttons {
  display: flex;
  justify-content: center;
  gap: 12px;
  flex-wrap: wrap;
}
</style>
