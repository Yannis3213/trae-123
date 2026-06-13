<template>
  <el-container class="layout-container">
    <el-header class="layout-header">
      <div class="header-left">
        <el-icon :size="28" color="#fff"><Reading /></el-icon>
        <span class="title">补课申请管理系统</span>
      </div>
      <div class="header-center">
        <RoleSwitcher />
      </div>
      <div class="header-right">
        <el-badge :value="3" :max="99" class="header-badge">
          <el-button type="primary" plain :icon="Bell" circle />
        </el-badge>
        <el-dropdown @command="handleCommand">
          <div class="user-info">
            <el-avatar :size="32" :src="avatarUrl">
              {{ currentUser.name?.charAt(0) }}
            </el-avatar>
            <span class="user-name">{{ currentUser.name || '管理员' }}</span>
            <el-icon><ArrowDown /></el-icon>
          </div>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="profile">个人中心</el-dropdown-item>
              <el-dropdown-item command="logout" divided>退出登录</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
    </el-header>

    <el-container>
      <el-aside width="220px" class="layout-aside">
        <el-menu
          :default-active="activeMenu"
          router
          class="aside-menu"
          background-color="#001529"
          text-color="#b6c2d1"
          active-text-color="#409EFF"
        >
          <el-menu-item index="/dashboard">
            <el-icon><HomeFilled /></el-icon>
            <span>工作台</span>
          </el-menu-item>
          <el-menu-item index="/applications">
            <el-icon><Document /></el-icon>
            <span>申请列表</span>
          </el-menu-item>
          <el-menu-item index="/warnings">
            <el-icon><Warning /></el-icon>
            <span>预警队列</span>
            <el-badge value="!" class="menu-badge" />
          </el-menu-item>
          <el-menu-item index="/process">
            <el-icon><List /></el-icon>
            <span>处理记录</span>
          </el-menu-item>
          <el-menu-item index="/statistics">
            <el-icon><DataAnalysis /></el-icon>
            <span>数据统计</span>
          </el-menu-item>
        </el-menu>
      </el-aside>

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
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Bell, ArrowDown, Reading } from '@element-plus/icons-vue'
import { useUserStore } from '@/stores/user'
import RoleSwitcher from '@/components/RoleSwitcher.vue'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const activeMenu = computed(() => route.path)
const currentUser = computed(() => userStore.currentUser)
const avatarUrl = ''

const handleCommand = async (cmd) => {
  if (cmd === 'logout') {
    try {
      await ElMessageBox.confirm('确定要退出登录吗？', '提示', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      })
      userStore.logout()
      ElMessage.success('已退出登录')
      router.push('/dashboard')
    } catch {}
  } else if (cmd === 'profile') {
    ElMessage.info('个人中心功能开发中')
  }
}
</script>

<style scoped lang="scss">
.layout-container {
  height: 100vh;
  width: 100vw;
  overflow: hidden;
}

.layout-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: linear-gradient(90deg, #1890ff 0%, #096dd9 100%);
  padding: 0 24px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
  height: 64px;

  .header-left {
    display: flex;
    align-items: center;
    gap: 12px;

    .title {
      color: #fff;
      font-size: 20px;
      font-weight: 600;
      letter-spacing: 1px;
    }
  }

  .header-center {
    flex: 1;
    display: flex;
    justify-content: center;
  }

  .header-right {
    display: flex;
    align-items: center;
    gap: 20px;

    .header-badge {
      :deep(.el-badge__content) {
        background-color: #ff4d4f;
      }
    }

    .user-info {
      display: flex;
      align-items: center;
      gap: 8px;
      cursor: pointer;
      padding: 4px 12px;
      border-radius: 20px;
      background: rgba(255, 255, 255, 0.15);
      transition: all 0.3s;

      &:hover {
        background: rgba(255, 255, 255, 0.25);
      }

      .user-name {
        color: #fff;
        font-size: 14px;
      }

      .el-icon {
        color: #fff;
        font-size: 12px;
      }
    }
  }
}

.layout-aside {
  background: #001529;
  box-shadow: 2px 0 8px rgba(0, 0, 0, 0.08);
}

.aside-menu {
  border-right: none;
  height: calc(100vh - 64px);
  padding-top: 16px;

  .el-menu-item {
    height: 52px;
    line-height: 52px;
    margin: 4px 8px;
    border-radius: 6px;
    position: relative;

    &:hover {
      background-color: rgba(64, 158, 255, 0.15) !important;
    }

    &.is-active {
      background-color: rgba(64, 158, 255, 0.2) !important;
      color: #409EFF;
    }
  }

  .menu-badge {
    position: absolute;
    right: 16px;
    top: 50%;
    transform: translateY(-50%);
  }
}

.layout-main {
  background: #f0f2f5;
  padding: 20px;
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
