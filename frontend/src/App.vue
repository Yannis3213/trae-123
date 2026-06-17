<template>
  <el-container class="app-container">
    <el-header class="app-header">
      <div class="header-left">
        <el-icon class="logo-icon"><ShoppingCart /></el-icon>
        <span class="app-title">生鲜超市-月底集中处理促销任务系统</span>
      </div>
      <div class="header-right">
        <el-select v-model="currentRole" placeholder="切换角色" style="width: 140px" @change="handleRoleChange">
          <el-option label="采购员" value="buyer" />
          <el-option label="门店主管" value="store_manager" />
          <el-option label="区域督导" value="area_supervisor" />
        </el-select>
        <div class="user-info">
          <el-icon><User /></el-icon>
          <span>{{ currentUser?.name || '未登录' }}</span>
        </div>
      </div>
    </el-header>
    <el-container>
      <el-aside width="220px" class="app-aside">
        <el-menu :default-active="activeMenu" router class="side-menu">
          <el-menu-item index="/">
            <el-icon><HomeFilled /></el-icon>
            <span>工作台</span>
          </el-menu-item>
          <el-menu-item index="/tasks">
            <el-icon><List /></el-icon>
            <span>促销任务列表</span>
          </el-menu-item>
          <el-menu-item index="/tasks/create">
            <el-icon><Plus /></el-icon>
            <span>登记促销任务</span>
          </el-menu-item>
          <el-menu-item index="/audit">
            <el-icon><Document /></el-icon>
            <span>审计轨迹</span>
          </el-menu-item>
        </el-menu>
      </el-aside>
      <el-main class="app-main">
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
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useUserStore } from './store/user'
import { storeToRefs } from 'pinia'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const { currentUser, currentRole } = storeToRefs(userStore)

const activeMenu = computed(() => route.path)

const handleRoleChange = (role) => {
  userStore.setRole(role)
  router.push('/')
}

onMounted(() => {
  userStore.initDefaultUser()
})
</script>

<style scoped>
.app-container {
  height: 100vh;
}
.app-header {
  background: linear-gradient(90deg, #2b5f3e, #3d7a52);
  color: white;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 24px;
}
.header-left {
  display: flex;
  align-items: center;
  gap: 12px;
}
.logo-icon {
  font-size: 28px;
}
.app-title {
  font-size: 20px;
  font-weight: 600;
}
.header-right {
  display: flex;
  align-items: center;
  gap: 20px;
}
.user-info {
  display: flex;
  align-items: center;
  gap: 8px;
}
.app-aside {
  background: #f5f7f6;
  border-right: 1px solid #e4e7e5;
}
.side-menu {
  border-right: none;
  background: transparent;
}
.app-main {
  background: #fafbf9;
  padding: 20px;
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
