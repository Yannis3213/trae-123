<template>
  <div class="login-container">
    <div class="login-box">
      <div class="login-header">
        <h2>直播电商售后处理系统</h2>
        <p class="text-muted">月底集中处理售后处理单</p>
      </div>
      <el-form :model="form" :rules="rules" ref="formRef" label-width="80px" @submit.prevent="handleLogin">
        <el-form-item label="账号" prop="username">
          <el-input v-model="form.username" placeholder="请输入账号" size="large" />
        </el-form-item>
        <el-form-item label="密码" prop="password">
          <el-input v-model="form.password" type="password" placeholder="请输入密码" size="large" show-password />
        </el-form-item>
        <el-button type="primary" size="large" style="width: 100%" :loading="loading" @click="handleLogin">
          登 录
        </el-button>
      </el-form>
      <div class="demo-accounts">
        <p class="text-muted" style="margin-bottom: 10px;">演示账号：</p>
        <div class="account-list">
          <span class="account-item" @click="fillAccount('registrar1', '123456')">登记员</span>
          <span class="account-item" @click="fillAccount('supervisor1', '123456')">主管</span>
          <span class="account-item" @click="fillAccount('reviewer1', '123456')">总监</span>
        </div>
        <p class="text-muted" style="margin-top: 10px; font-size: 12px;">密码均为：123456</p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { useUserStore } from '../stores/user';

const router = useRouter();
const userStore = useUserStore();
const formRef = ref(null);
const loading = ref(false);

const form = reactive({
  username: '',
  password: ''
});

const rules = {
  username: [{ required: true, message: '请输入账号', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }]
};

const fillAccount = (username, password) => {
  form.username = username;
  form.password = password;
};

const handleLogin = async () => {
  try {
    await formRef.value.validate();
    loading.value = true;
    await userStore.login(form.username, form.password);
    ElMessage.success('登录成功');
    router.push('/');
  } catch (error) {
    if (error.response?.data?.error) {
      ElMessage.error(error.response.data.error);
    }
  } finally {
    loading.value = false;
  }
};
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
  width: 420px;
  padding: 40px;
  background: #fff;
  border-radius: 12px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
}

.login-header {
  text-align: center;
  margin-bottom: 30px;
}

.login-header h2 {
  color: #303133;
  margin-bottom: 8px;
  font-size: 22px;
}

.demo-accounts {
  margin-top: 24px;
  padding-top: 20px;
  border-top: 1px solid #ebeef5;
  text-align: center;
}

.account-list {
  display: flex;
  justify-content: center;
  gap: 12px;
}

.account-item {
  padding: 6px 14px;
  background: #ecf5ff;
  color: #409eff;
  border-radius: 4px;
  font-size: 13px;
  cursor: pointer;
  transition: all 0.3s;
}

.account-item:hover {
  background: #409eff;
  color: #fff;
}
</style>
