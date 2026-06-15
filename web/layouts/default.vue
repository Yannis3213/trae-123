<template>
  <div class="layout">
    <header class="header">
      <div class="header-content">
        <div class="logo">
          <h1>投顾服务单管理系统</h1>
        </div>
        <nav class="nav">
          <router-link to="/" class="nav-item" :class="{ active: $route.path === '/' }">
            工作台
          </router-link>
          <router-link to="/orders" class="nav-item" :class="{ active: $route.path.startsWith('/orders') }">
            投顾服务单
          </router-link>
          <router-link to="/warnings" class="nav-item" :class="{ active: $route.path === '/warnings' }">
            到期预警
          </router-link>
          <router-link to="/records" class="nav-item" :class="{ active: $route.path === '/records' }">
            操作记录
          </router-link>
        </nav>
        <div class="user-info">
          <div class="role-switcher">
            <span class="current-role">{{ roleLabel }}</span>
            <span class="user-name">{{ authStore.userName }}</span>
          </div>
          <div class="user-actions">
            <button class="btn btn-small" @click="showRoleSwitch = true">切换角色</button>
            <button class="btn btn-small" @click="handleLogout">退出</button>
          </div>
        </div>
      </div>
    </header>
    
    <main class="main">
      <div class="container">
        <slot />
      </div>
    </main>
    
    <div v-if="showRoleSwitch" class="modal-overlay" @click.self="showRoleSwitch = false">
      <div class="modal">
        <div class="modal-header">
          <div class="modal-title">切换角色</div>
          <button class="modal-close" @click="showRoleSwitch = false">×</button>
        </div>
        <div class="modal-body">
          <div class="role-list">
            <div class="role-card" @click="switchRole('advisor01')">
              <div class="role-icon advisor">理</div>
              <div class="role-info">
                <div class="role-name">理财顾问</div>
                <div class="role-user">张理财 (advisor01)</div>
              </div>
            </div>
            <div class="role-card" @click="switchRole('advisor02')">
              <div class="role-icon advisor">理</div>
              <div class="role-info">
                <div class="role-name">理财顾问</div>
                <div class="role-user">李顾问 (advisor02)</div>
              </div>
            </div>
            <div class="role-card" @click="switchRole('compliance01')">
              <div class="role-icon compliance">合</div>
              <div class="role-info">
                <div class="role-name">合规专员</div>
                <div class="role-user">王合规 (compliance01)</div>
              </div>
            </div>
            <div class="role-card" @click="switchRole('compliance02')">
              <div class="role-icon compliance">合</div>
              <div class="role-info">
                <div class="role-name">合规专员</div>
                <div class="role-user">赵审查 (compliance02)</div>
              </div>
            </div>
            <div class="role-card" @click="switchRole('manager01')">
              <div class="role-icon manager">经</div>
              <div class="role-info">
                <div class="role-name">营业部经理</div>
                <div class="role-user">陈经理 (manager01)</div>
              </div>
            </div>
            <div class="role-card" @click="switchRole('manager02')">
              <div class="role-icon manager">经</div>
              <div class="role-info">
                <div class="role-name">营业部经理</div>
                <div class="role-user">刘总 (manager02)</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '~/stores/auth'
import { apiPost } from '~/composables/useApi'

const router = useRouter()
const authStore = useAuthStore()
const showRoleSwitch = ref(false)

const roleLabel = computed(() => {
  const roleMap: Record<string, string> = {
    advisor: '理财顾问',
    compliance: '合规专员',
    manager: '营业部经理'
  }
  return roleMap[authStore.userRole] || authStore.userRole
})

onMounted(() => {
  authStore.init()
  if (!authStore.isLoggedIn) {
    router.push('/login')
  }
})

async function switchRole(username: string) {
  try {
    const response: any = await apiPost('/login', {
      username,
      password: '123456'
    })
    
    authStore.switchUser(response.token, response.user)
    showRoleSwitch.value = false
    window.location.reload()
  } catch (error: any) {
    console.error('切换角色失败', error)
  }
}

function handleLogout() {
  authStore.logout()
  router.push('/login')
}
</script>

<style scoped>
.layout {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.header {
  background: #fff;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
  position: sticky;
  top: 0;
  z-index: 100;
}

.header-content {
  max-width: 1400px;
  margin: 0 auto;
  padding: 0 20px;
  height: 60px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.logo h1 {
  font-size: 18px;
  font-weight: 600;
  color: #303133;
}

.nav {
  display: flex;
  gap: 8px;
}

.nav-item {
  padding: 8px 16px;
  border-radius: 4px;
  color: #606266;
  text-decoration: none;
  font-size: 14px;
  transition: all 0.3s;
}

.nav-item:hover {
  color: #409eff;
  background: #ecf5ff;
}

.nav-item.active {
  color: #409eff;
  background: #ecf5ff;
  font-weight: 500;
}

.user-info {
  display: flex;
  align-items: center;
  gap: 16px;
}

.role-switcher {
  text-align: right;
}

.current-role {
  display: block;
  font-size: 12px;
  color: #909399;
}

.user-name {
  display: block;
  font-size: 14px;
  font-weight: 500;
  color: #303133;
}

.user-actions {
  display: flex;
  gap: 8px;
}

.main {
  flex: 1;
  padding: 20px 0;
}

.role-list {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}

.role-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px;
  border: 1px solid #ebeef5;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.3s;
}

.role-card:hover {
  border-color: #409eff;
  background: #ecf5ff;
}

.role-icon {
  width: 48px;
  height: 48px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
  font-weight: 600;
  color: #fff;
}

.role-icon.advisor {
  background: linear-gradient(135deg, #66b1ff, #409eff);
}

.role-icon.compliance {
  background: linear-gradient(135deg, #85ce61, #67c23a);
}

.role-icon.manager {
  background: linear-gradient(135deg, #ebb563, #e6a23c);
}

.role-name {
  font-size: 14px;
  font-weight: 600;
  color: #303133;
  margin-bottom: 4px;
}

.role-user {
  font-size: 12px;
  color: #909399;
}
</style>
