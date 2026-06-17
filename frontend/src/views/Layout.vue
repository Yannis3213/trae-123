<template>
  <el-container class="layout">
    <el-aside width="220px" class="aside">
      <div class="logo">
        <el-icon :size="28" color="#fff"><Money /></el-icon>
        <span>{{ systemStore.shortName }}</span>
      </div>
      <el-menu :default-active="activeMenu" router class="menu" background-color="#001529" text-color="#b6c0cc" active-text-color="#409eff">
        <el-menu-item index="/payments">
          <el-icon><Document /></el-icon>
          <span>付款申请单</span>
        </el-menu-item>
        <el-menu-item index="/rectify">
          <el-icon><EditPen /></el-icon>
          <span>补正工作台</span>
        </el-menu-item>
        <el-menu-item index="/imports">
          <el-icon><UploadFilled /></el-icon>
          <span>批量导入结果</span>
        </el-menu-item>
      </el-menu>
    </el-aside>
    <el-container>
      <el-header class="header">
        <div class="system-title">{{ systemStore.subTitle }}</div>
        <div class="user-info">
          <el-tag :type="roleTagType" effect="light">{{ userStore.userRoleLabel }}</el-tag>
          <el-dropdown>
            <span class="user-name">
              <el-icon><UserFilled /></el-icon>
              {{ userStore.userName }}
              <el-icon><ArrowDown /></el-icon>
            </span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item @click="handleLogout">
                  <el-icon><SwitchButton /></el-icon>
                  退出登录
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </el-header>
      <el-main class="main">
        <router-view v-slot="{ Component }">
          <transition name="fade" mode="out-in">
            <component :is="Component" />
          </transition>
        </router-view>
      </el-main>
    </el-container>
  </el-container>
</template>

<script setup>
import { computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessageBox } from 'element-plus'
import { Money, Document, EditPen, UploadFilled, UserFilled, ArrowDown, SwitchButton } from '@element-plus/icons-vue'
import { useUserStore } from '@/stores/user'
import { useSystemStore } from '@/stores/system'
import { UserRole } from '@/types'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const systemStore = useSystemStore()

onMounted(async () => {
  await systemStore.ensureLoaded()
})

const activeMenu = computed(() => {
  const path = route.path
  if (path.startsWith('/payments')) return '/payments'
  if (path.startsWith('/rectify')) return '/rectify'
  if (path.startsWith('/imports')) return '/imports'
  return '/payments'
})

const roleTagType = computed(() => {
  switch (userStore.userRole) {
    case UserRole.REIMBURSEMENT_STAFF: return 'warning'
    case UserRole.COST_ACCOUNTANT: return 'primary'
    case UserRole.FINANCE_MANAGER: return 'success'
    default: return 'info'
  }
})

const handleLogout = async () => {
  await ElMessageBox.confirm('确定要退出登录吗？', '提示', { type: 'warning' })
  userStore.logout()
  router.push('/login')
}
</script>

<style scoped>
.layout {
  height: 100vh;
}

.aside {
  background: #001529;
  display: flex;
  flex-direction: column;
}

.logo {
  height: 60px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 20px;
  color: #fff;
  font-size: 16px;
  font-weight: 600;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}

.menu {
  flex: 1;
  border-right: none;
}

.header {
  background: #fff;
  border-bottom: 1px solid #ebeef5;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
  height: 60px;
}

.system-title {
  font-size: 16px;
  font-weight: 600;
  color: #303133;
}

.user-info {
  display: flex;
  align-items: center;
  gap: 16px;
}

.user-name {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  color: #606266;
  font-size: 14px;
}

.main {
  padding: 0;
  background: #f0f2f5;
  overflow: auto;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
