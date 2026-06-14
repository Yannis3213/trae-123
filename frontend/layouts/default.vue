<template>
  <div class="layout-default">
    <template v-if="!authStore.isLoggedIn">
      <slot />
    </template>
    <template v-else>
      <el-container style="height: 100vh">
        <el-header style="background: #fff; border-bottom: 1px solid #ebeef5; display: flex; align-items: center; justify-content: space-between;">
          <div class="flex items-center gap-10">
            <h2 style="font-size: 18px; margin: 0; color: #409eff;">SaaS客户成功-需求跟踪单系统</h2>
            <el-tag type="info">{{ authStore.roleLabel }}</el-tag>
            <span class="text-gray">当前用户：{{ authStore.user?.name }}（{{ authStore.user?.username }}）</span>
          </div>
          <div class="flex items-center gap-10">
            <el-button size="small" @click="switchRoleDialog = true">切换角色</el-button>
            <el-button size="small" type="danger" plain @click="authStore.logout">退出登录</el-button>
          </div>
        </el-header>
        <el-container>
          <el-aside width="200" style="background: #fff; border-right: 1px solid #ebeef5;">
            <el-menu :default-active="activeMenu" router style="border-right: none;">
              <el-menu-item index="/">
                <el-icon><Document /></el-icon>
                <span>需求跟踪单</span>
              </el-menu-item>
              <el-menu-item index="/import">
                <el-icon><Upload /></el-icon>
                <span>批量导入台账</span>
              </el-menu-item>
            </el-menu>
          </el-aside>
          <el-main style="background: #f5f7fa; padding: 0;">
            <slot />
          </el-main>
        </el-container>
      </el-container>
      <el-dialog v-model="switchRoleDialog" title="切换角色（演示用）" width="400px">
        <el-alert type="warning" :closable="false" show-icon style="margin-bottom: 16px;">
          生产环境中角色由账号绑定，此处用于演示切换不同岗位视角。
        </el-alert>
        <el-form label-width="100px">
          <el-form-item label="选择账号">
            <el-select v-model="switchAccount" style="width: 100%;">
              <el-option label="张明 - 客户成功经理 (csm01)" value="csm01" />
              <el-option label="李华 - 交付顾问 (consultant01)" value="consultant01" />
              <el-option label="王芳 - 客户成功负责人 (leader01)" value="leader01" />
            </el-select>
          </el-form-item>
        </el-form>
        <template #footer>
          <el-button @click="switchRoleDialog = false">取消</el-button>
          <el-button type="primary" @click="doSwitchRole">切换</el-button>
        </template>
      </el-dialog>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useAuthStore } from '~/stores/auth'
import { Document, Upload } from '@element-plus/icons-vue'

const authStore = useAuthStore()
const route = useRoute()
const activeMenu = computed(() => route.path)

const switchRoleDialog = ref(false)
const switchAccount = ref('csm01')

const doSwitchRole = async () => {
  try {
    await authStore.login(switchAccount.value, '123456')
    switchRoleDialog.value = false
    ElMessage.success('角色切换成功')
    navigateTo('/')
  } catch (e: any) {
    ElMessage.error(e.response?.data?.message || '切换失败')
  }
}
</script>

<style scoped>
.layout-default { height: 100%; }
</style>
