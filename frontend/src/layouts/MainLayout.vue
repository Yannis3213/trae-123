<template>
  <el-container class="layout-container">
    <el-aside width="220px" class="sidebar">
      <div class="logo">
        <el-icon size="28" color="#409EFF"><OfficeBuilding /></el-icon>
        <span>中医馆验收系统</span>
      </div>
      <el-menu
        :default-active="activeMenu"
        router
        background-color="#001529"
        text-color="#b7c0cc"
        active-text-color="#ffffff"
      >
        <el-menu-item index="/acceptance">
          <el-icon><Tickets /></el-icon>
          <span>药材验收单</span>
        </el-menu-item>
        <el-menu-item index="/statistics">
          <el-icon><DataAnalysis /></el-icon>
          <span>统计看板</span>
        </el-menu-item>
      </el-menu>
    </el-aside>

    <el-container>
      <el-header class="header">
        <div class="breadcrumb">
          <el-breadcrumb separator="/">
            <el-breadcrumb-item :to="{ path: '/' }">首页</el-breadcrumb-item>
            <el-breadcrumb-item>{{ currentTitle }}</el-breadcrumb-item>
          </el-breadcrumb>
        </div>
        <div class="header-right">
          <el-badge :value="notifCount" :hidden="notifCount === 0" class="mr-16">
            <el-button circle @click="showNotifications = true">
              <el-icon><Bell /></el-icon>
            </el-button>
          </el-badge>
          <el-dropdown>
            <span class="user-info">
              <el-avatar :size="32" style="background: #409EFF">
                {{ state.user?.full_name?.charAt(0) || 'U' }}
              </el-avatar>
              <span class="ml-8 mr-8">{{ state.user?.full_name }}</span>
              <el-tag size="small" type="primary">{{ state.user?.role }}</el-tag>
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

      <el-main class="main-content">
        <router-view />
      </el-main>
    </el-container>

    <el-drawer v-model="showNotifications" title="通知提醒" size="400px">
      <el-empty v-if="notifications.length === 0" description="暂无通知" />
      <el-timeline v-else>
        <el-timeline-item
          v-for="(item, idx) in notifications"
          :key="idx"
          :type="item.level === 'danger' ? 'danger' : item.level === 'warning' ? 'warning' : 'primary'"
          :timestamp="formatDate(item.time)"
          placement="top"
        >
          <h4>{{ item.title }}</h4>
          <p style="color: #666; font-size: 13px">{{ item.content }}</p>
        </el-timeline-item>
      </el-timeline>
    </el-drawer>
  </el-container>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useStore } from '@/store'
import { api } from '@/api'
import { ElMessageBox, ElMessage } from 'element-plus'

const route = useRoute()
const router = useRouter()
const { state, logout } = useStore()

const showNotifications = ref(false)
const notifications = ref([])

const activeMenu = computed(() => route.path)
const currentTitle = computed(() => route.meta.title || '')
const notifCount = computed(() => notifications.value.length)

const formatDate = (d) => d ? new Date(d).toLocaleString('zh-CN') : ''

const loadNotifications = async () => {
  try {
    const data = await api.getNotifications()
    notifications.value = data
  } catch (e) {}
}

const handleLogout = async () => {
  try {
    await ElMessageBox.confirm('确定要退出登录吗？', '提示', { type: 'warning' })
    logout()
    ElMessage.success('已退出登录')
    router.push('/login')
  } catch (e) {}
}

onMounted(() => {
  loadNotifications()
  setInterval(loadNotifications, 60000)
})
</script>

<style scoped>
.layout-container {
  height: 100vh;
}
.sidebar {
  background-color: #001529;
  overflow-y: auto;
}
.logo {
  height: 60px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 16px;
  font-weight: bold;
  gap: 8px;
  border-bottom: 1px solid #1f3a5f;
}
.sidebar :deep(.el-menu) {
  border-right: none;
}
.header {
  background: #fff;
  border-bottom: 1px solid #e4e7ed;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 20px;
}
.header-right {
  display: flex;
  align-items: center;
  gap: 16px;
}
.user-info {
  display: flex;
  align-items: center;
  cursor: pointer;
}
.ml-8 { margin-left: 8px; }
.mr-8 { margin-right: 8px; }
.main-content {
  background: #f5f7fa;
  padding: 20px;
  overflow-y: auto;
}
</style>
