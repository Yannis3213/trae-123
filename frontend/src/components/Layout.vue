<template>
  <el-container class="layout-container">
    <el-aside width="220px" class="layout-aside">
      <div class="logo-area">
        <el-icon :size="28" color="#fff"><Document /></el-icon>
        <span class="logo-text">证照管理系统</span>
      </div>
      <el-menu
        :default-active="$route.path"
        :collapse="false"
        router
        class="layout-menu"
      >
        <el-menu-item index="/dashboard">
          <el-icon><Odometer /></el-icon>
          <template #title>工作台</template>
        </el-menu-item>
        <el-menu-item index="/receipts">
          <el-icon><Document /></el-icon>
          <template #title>证照领取单</template>
        </el-menu-item>
        <el-menu-item index="/batches">
          <el-icon><Files /></el-icon>
          <template #title>导入批次</template>
        </el-menu-item>
      </el-menu>
    </el-aside>

    <el-container>
      <el-header class="layout-header">
        <div class="header-left">
          <el-breadcrumb separator="/">
            <el-breadcrumb-item :to="{ path: '/dashboard' }">首页</el-breadcrumb-item>
            <el-breadcrumb-item v-for="item in breadcrumbs" :key="item.path">
              <router-link v-if="item.path" :to="item.path">{{ item.title }}</router-link>
              <span v-else>{{ item.title }}</span>
            </el-breadcrumb-item>
          </el-breadcrumb>
        </div>
        <div class="header-right">
          <el-dropdown trigger="click" @command="handleRoleCommand">
            <div class="role-switcher">
              <el-icon><UserFilled /></el-icon>
              <span class="role-label">{{ userStore.roleName }}</span>
              <el-icon><ArrowDown /></el-icon>
            </div>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item
                  v-for="(item, key) in RoleMap"
                  :key="key"
                  :command="key"
                  :disabled="userStore.currentRole === key"
                >
                  <div class="role-option">
                    <span>{{ item.label }}</span>
                    <span class="role-desc">{{ item.desc }}</span>
                  </div>
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>

          <el-dropdown trigger="click">
            <div class="user-info">
              <el-avatar :size="32" :icon="UserFilled" style="background: #1d4ed8" />
              <span class="username">{{ userStore.userInfo?.realName || '用户' }}</span>
              <el-icon><ArrowDown /></el-icon>
            </div>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item disabled>
                  <div>
                    <div>{{ userStore.userInfo?.realName }}</div>
                    <div class="user-sub">{{ userStore.userInfo?.department }}</div>
                  </div>
                </el-dropdown-item>
                <el-dropdown-item divided @click="handleLogout">
                  <el-icon><SwitchButton /></el-icon>
                  退出登录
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

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessageBox, ElMessage } from 'element-plus'
import { UserFilled } from '@element-plus/icons-vue'
import { useUserStore } from '@/stores/user'
import { RoleMap, Role } from '@/utils/constants'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const breadcrumbs = computed(() => {
  const matched = route.matched.filter(r => r.meta.title && r.path !== '/')
  return matched.map(r => ({
    path: r.path === route.path ? '' : r.path,
    title: r.meta.title as string
  }))
})

async function handleRoleCommand(cmd: string) {
  await userStore.switchRole(cmd as Role)
  ElMessage.success(`已切换到${RoleMap[cmd]?.label}角色`)
}

async function handleLogout() {
  try {
    await ElMessageBox.confirm('确定要退出登录吗？', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    })
    userStore.logout()
    router.push('/login')
    ElMessage.success('已退出登录')
  } catch (e) {
  }
}
</script>

<style lang="scss" scoped>
.layout-container {
  height: 100vh;
  width: 100vw;
  overflow: hidden;
}

.layout-aside {
  background: #1e3a8a;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.logo-area {
  height: 60px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border-bottom: 1px solid rgba(255,255,255,0.1);
  
  .logo-text {
    color: #fff;
    font-size: 16px;
    font-weight: 600;
    white-space: nowrap;
  }
}

.layout-menu {
  flex: 1;
  overflow-y: auto;
}

.layout-header {
  background: #fff;
  border-bottom: 1px solid var(--border-color);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
  height: 60px;
  box-shadow: 0 1px 2px rgba(0,0,0,0.03);
}

.header-left {
  flex: 1;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 24px;
}

.role-switcher, .user-info {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  padding: 6px 12px;
  border-radius: 6px;
  transition: background 0.2s;
  color: var(--text-primary);
  
  &:hover {
    background: var(--bg-color);
  }
}

.role-label {
  font-weight: 500;
  color: var(--primary-color);
}

.username {
  font-weight: 500;
}

.role-option {
  display: flex;
  flex-direction: column;
  gap: 2px;
  
  .role-desc {
    font-size: 12px;
    color: var(--text-secondary);
  }
}

.user-sub {
  font-size: 12px;
  color: var(--text-secondary);
}

.layout-main {
  background: var(--bg-color);
  padding: 0;
  overflow-y: auto;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.15s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
