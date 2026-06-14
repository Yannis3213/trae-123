<template>
  <el-container class="layout-container">
    <el-aside width="220px" class="layout-aside">
      <div class="logo">
        <el-icon :size="24" color="#fff"><Document /></el-icon>
        <span class="logo-text">法务诉讼管理</span>
      </div>
      <el-menu
        :default-active="activeMenu"
        router
        background-color="#1f2d3d"
        text-color="#bfcbd9"
        active-text-color="#409EFF"
        class="layout-menu"
      >
        <el-menu-item index="/materials">
          <el-icon><List /></el-icon>
          <span>诉讼材料单列表</span>
        </el-menu-item>
        <el-menu-item index="/evidence">
          <el-icon><Tickets /></el-icon>
          <span>证据清单管理</span>
        </el-menu-item>
        <el-menu-item index="/tracking">
          <el-icon><Location /></el-icon>
          <span>立案跟踪</span>
        </el-menu-item>
        <el-menu-item index="/statistics">
          <el-icon><DataAnalysis /></el-icon>
          <span>统计看板</span>
        </el-menu-item>
        <el-menu-item index="/batch-import">
          <el-icon><UploadFilled /></el-icon>
          <span>批量导入结果</span>
        </el-menu-item>
      </el-menu>
    </el-aside>
    <el-container>
      <el-header class="layout-header">
        <div class="header-left">
          <el-breadcrumb separator="/">
            <el-breadcrumb-item :to="{ path: '/materials' }">首页</el-breadcrumb-item>
            <el-breadcrumb-item v-if="currentRoute.meta?.title">
              {{ currentRoute.meta.title }}
            </el-breadcrumb-item>
          </el-breadcrumb>
        </div>
        <div class="header-center">
          <el-button :icon="Refresh" type="primary" plain @click="handleGlobalRefresh">
            全局刷新
          </el-button>
        </div>
        <div class="header-right">
          <el-dropdown trigger="click" @command="handleRoleChange">
            <span class="role-switcher">
              <el-icon color="#409EFF"><UserFilled /></el-icon>
              <span class="role-label">{{ userStore.roleLabel }}</span>
              <el-icon><ArrowDown /></el-icon>
            </span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item
                  v-for="item in roleOptions"
                  :key="item.value"
                  :command="item.value"
                >
                  {{ item.label }}
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
          <el-dropdown trigger="click">
            <span class="user-info">
              <el-avatar :size="32" style="background: #409EFF">
                {{ userStore.username?.charAt(0) || 'U' }}
              </el-avatar>
              <span class="username">{{ userStore.username }}</span>
              <el-icon><CaretBottom /></el-icon>
            </span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item @click="handleLogout">
                  <el-icon><SwitchButton /></el-icon>退出登录
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </el-header>
      <el-main class="layout-main">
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
import { computed } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  Document,
  List,
  Tickets,
  Location,
  DataAnalysis,
  UploadFilled,
  UserFilled,
  ArrowDown,
  CaretBottom,
  SwitchButton,
  Refresh
} from '@element-plus/icons-vue'
import { useUserStore, ROLE_MAP } from '@/stores/user'

const router = useRouter()
const route = useRoute()
const userStore = useUserStore()

const roleOptions = Object.values(ROLE_MAP)
const activeMenu = computed(() => route.path)
const currentRoute = computed(() => route)

function handleRoleChange(role) {
  userStore.switchRole(role)
  ElMessage.success(`已切换为：${ROLE_MAP[role]?.label || role}`)
}

function handleGlobalRefresh() {
  window.dispatchEvent(new CustomEvent('global-refresh-materials'))
  window.dispatchEvent(new CustomEvent('global-refresh-detail'))
  window.dispatchEvent(new CustomEvent('global-refresh-statistics'))
  window.dispatchEvent(new CustomEvent('global-refresh-batch'))
  ElMessage.success('已触发全局刷新')
}

async function handleLogout() {
  try {
    await ElMessageBox.confirm('确定要退出登录吗？', '提示', {
      type: 'warning'
    })
    userStore.logout()
    ElMessage.success('已退出登录')
    router.push('/login')
  } catch (e) {
    console.log('取消退出')
  }
}
</script>

<style scoped>
.layout-container {
  height: 100vh;
}

.layout-aside {
  background-color: #1f2d3d;
  overflow: hidden;
}

.logo {
  height: 60px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  background: #18222f;
  color: #fff;
}

.logo-text {
  font-size: 16px;
  font-weight: 600;
  color: #fff;
}

.layout-menu {
  border-right: none;
}

.layout-menu :deep(.el-menu-item) {
  height: 50px;
  line-height: 50px;
}

.layout-header {
  background: #fff;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid #e4e7ed;
  padding: 0 20px;
  gap: 16px;
}

.header-left {
  flex: 1;
}

.header-center {
  flex-shrink: 0;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 24px;
}

.role-switcher {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  font-size: 14px;
  color: #303133;
}

.role-switcher:hover {
  color: #409EFF;
}

.user-info {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}

.username {
  font-size: 14px;
  color: #303133;
}

.layout-main {
  background: #f5f7fa;
  padding: 0;
  overflow-y: auto;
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
