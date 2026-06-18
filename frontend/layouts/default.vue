<template>
  <div class="app-layout">
    <header class="header-bar">
      <div class="header-title">
        <span>☀️</span>
        <span>光伏运维公司-月底集中处理备件更换单系统</span>
      </div>
      <div v-if="isLoggedIn" class="header-user">
        <span class="header-username">{{ currentUser?.name }}</span>
        <span class="badge" :class="roleBadgeClass">{{ currentUser?.role }}</span>
        <button class="btn btn-outline btn-sm" @click="handleLogout">退出登录</button>
      </div>
    </header>
    <main class="main-content">
      <slot />
    </main>
  </div>
</template>

<script setup lang="ts">
const { currentUser, isLoggedIn, logout, checkAuth } = useAuth()

const roleBadgeClass = computed(() => {
  const map: Record<string, string> = {
    '站点巡检员': 'badge-draft',
    '运维工程师': 'badge-pending',
    '区域负责人': 'badge-archived'
  }
  return map[currentUser.value?.role || ''] || 'badge-draft'
})

const handleLogout = () => {
  logout()
}

onMounted(() => {
  checkAuth()
})

watch(isLoggedIn, (val) => {
  if (!val && import.meta.client) {
    const route = useRoute()
    if (route.path !== '/login') {
      navigateTo('/login')
    }
  }
})
</script>

<style scoped>
.app-layout {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
}

.main-content {
  flex: 1;
  padding: 24px;
  max-width: 1400px;
  margin: 0 auto;
  width: 100%;
}

@media (max-width: 768px) {
  .main-content {
    padding: 12px;
  }
}
</style>
