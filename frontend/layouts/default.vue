<template>
  <div class="app-layout">
    <header class="app-header">
      <div class="header-left">
        <NuxtLink to="/" class="logo">小贷公司-展期申请系统</NuxtLink>
      </div>
      <div class="header-center">
        <nav class="nav-links">
          <NuxtLink to="/" class="nav-link" :class="{ active: route.path === '/' }">申请列表</NuxtLink>
          <NuxtLink to="/batch" class="nav-link" :class="{ active: route.path === '/batch' }">批量处理</NuxtLink>
          <NuxtLink to="/stats" class="nav-link" :class="{ active: route.path === '/stats' }">统计概览</NuxtLink>
        </nav>
      </div>
      <div class="header-right" v-if="auth.user">
        <span class="user-badge">{{ auth.user.role_display }}</span>
        <span class="user-name">{{ auth.user.display_name }}</span>
        <select class="role-switch" v-model="currentRole" @change="handleRoleSwitch">
          <option value="credit_officer">信贷员</option>
          <option value="review_supervisor">展期审核主管</option>
          <option value="review_manager">小贷公司复核负责人</option>
        </select>
        <button class="btn btn-outline btn-sm" @click="handleLogout">退出</button>
      </div>
    </header>
    <main class="app-main">
      <slot />
    </main>
  </div>
</template>

<script setup lang="ts">
const auth = useAuth()
const api = useApi()
const route = useRoute()
const router = useRouter()

const currentRole = ref(auth.value.user?.role || 'credit_officer')

watch(() => auth.value.user, (u) => {
  if (u) currentRole.value = u.role
})

const handleRoleSwitch = async () => {
  const { data, error } = await api.switchRole(currentRole.value)
  if (data && !error) {
    auth.value.user = data
  }
}

const handleLogout = () => {
  auth.value = { user: null, token: '', isLoggedIn: false }
  router.push('/login')
}
</script>

<style scoped>
.app-layout { min-height: 100vh; }
.app-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
  height: 56px;
  background: #fff;
  border-bottom: 1px solid var(--gray-200);
  position: sticky;
  top: 0;
  z-index: 100;
}
.logo { font-size: 16px; font-weight: 700; color: var(--primary); text-decoration: none; }
.nav-links { display: flex; gap: 4px; }
.nav-link {
  padding: 8px 16px;
  font-size: 14px;
  color: var(--gray-600);
  text-decoration: none;
  border-radius: 6px;
  transition: all 0.2s;
}
.nav-link:hover { background: var(--gray-100); color: var(--gray-800); }
.nav-link.active { background: var(--primary-light); color: var(--primary); font-weight: 600; }
.header-right { display: flex; align-items: center; gap: 12px; }
.user-badge {
  padding: 2px 10px;
  background: var(--primary-light);
  color: var(--primary);
  border-radius: 9999px;
  font-size: 12px;
  font-weight: 500;
}
.user-name { font-size: 14px; font-weight: 500; }
.role-switch {
  padding: 4px 8px;
  border: 1px solid var(--gray-300);
  border-radius: 4px;
  font-size: 12px;
}
.app-main { padding: 24px; max-width: 1400px; margin: 0 auto; }
</style>
