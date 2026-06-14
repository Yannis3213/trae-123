<template>
  <div class="min-h-screen bg-gray-50 flex">
    <aside class="w-64 bg-white border-r border-gray-200 flex flex-col">
      <div class="p-6 border-b border-gray-200">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center">
            <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          <div>
            <h1 class="font-bold text-gray-900">充电站管理</h1>
            <p class="text-xs text-gray-500">计费变更单系统</p>
          </div>
        </div>
      </div>

      <nav class="flex-1 p-4 space-y-1">
        <div
          class="sidebar-item"
          :class="{ 'sidebar-item-active': route.path === '/' }"
          @click="navigateTo('/')"
        >
          <svg class="w-5 h-5 mr-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
          </svg>
          计费变更单
        </div>

        <div
          class="sidebar-item"
          :class="{ 'sidebar-item-active': route.path === '/expiration' }"
          @click="navigateTo('/expiration')"
        >
          <svg class="w-5 h-5 mr-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          到期预警
        </div>

        <div
          class="sidebar-item"
          :class="{ 'sidebar-item-active': route.path === '/batch-results' }"
          @click="navigateTo('/batch-results')"
        >
          <svg class="w-5 h-5 mr-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          批量结果
        </div>
      </nav>

      <div class="p-4 border-t border-gray-200">
        <div v-if="auth.user" class="mb-4">
          <div class="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
            <div class="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
              <span class="text-blue-600 font-semibold">{{ auth.user?.name?.charAt(0) }}</span>
            </div>
            <div class="flex-1 min-w-0">
              <p class="font-medium text-gray-900 truncate">{{ auth.user?.name }}</p>
              <span :class="['badge', RoleMap[auth.user.role].color]">
                {{ RoleMap[auth.user.role].label }}
              </span>
            </div>
          </div>
        </div>

        <div class="space-y-2">
          <button @click="showRoleSwitch = true" class="btn btn-secondary w-full text-sm">
            切换角色
          </button>
          <button @click="auth.logout()" class="btn btn-danger w-full text-sm">
            退出登录
          </button>
        </div>
      </div>
    </aside>

    <main class="flex-1 flex flex-col">
      <header class="bg-white border-b border-gray-200 px-8 py-4">
        <div class="flex items-center justify-between">
          <div>
            <h2 class="text-xl font-semibold text-gray-900">{{ pageTitle }}</h2>
            <p class="text-sm text-gray-500">{{ pageSubtitle }}</p>
          </div>
          <div class="flex items-center gap-4">
            <slot name="header-actions"></slot>
          </div>
        </div>
      </header>

      <div class="flex-1 p-8 overflow-auto">
        <slot />
      </div>
    </main>

    <div v-if="showRoleSwitch" class="modal-overlay" @click.self="showRoleSwitch = false">
      <div class="modal-content">
        <div class="p-6 border-b border-gray-200">
          <h3 class="text-lg font-semibold">切换角色</h3>
          <p class="text-sm text-gray-500 mt-1">选择不同角色体验系统功能</p>
        </div>
        <div class="p-6">
          <div class="space-y-3">
            <div
              v-for="role in roles"
              :key="role.username"
              class="p-4 border border-gray-200 rounded-lg cursor-pointer hover:border-blue-500 hover:bg-blue-50 transition-colors"
              @click="switchToRole(role.username, role.password)"
            >
              <div class="flex items-center justify-between">
                <div>
                  <p class="font-medium">{{ role.name }}</p>
                  <p :class="['text-sm', RoleMap[role.role].color.replace('bg-', 'text-').replace('100', '600')]">
                    {{ RoleMap[role.role].label }}
                  </p>
                </div>
                <code class="text-sm text-gray-500">{{ role.username }} / 123456</code>
              </div>
            </div>
          </div>
        </div>
        <div class="p-6 border-t border-gray-200 bg-gray-50 flex justify-end">
          <button @click="showRoleSwitch = false" class="btn btn-secondary">取消</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { RoleMap } from '~/types'

const auth = useAuthStore()
const route = useRoute()

const showRoleSwitch = ref(false)

const pageTitle = computed(() => {
  const titles: Record<string, string> = {
    '/': '计费变更单列表',
    '/expiration': '到期预警',
    '/batch-results': '批量处理结果'
  }
  return titles[route.path] || '计费变更单系统'
})

const pageSubtitle = computed(() => {
  const subtitles: Record<string, string> = {
    '/': '管理所有计费变更单的登记、核验、复核归档流程',
    '/expiration': '查看临期和逾期的计费变更单，及时处理避免超时',
    '/batch-results': '查看批量操作的处理结果和详细原因'
  }
  return subtitles[route.path] || ''
})

const roles = [
  { username: 'station01', password: '123456', name: '张值班', role: 'station_attendant' as const },
  { username: 'maintenance01', password: '123456', name: '李运维', role: 'maintenance_engineer' as const },
  { username: 'manager01', password: '123456', name: '王经理', role: 'operation_manager' as const },
  { username: 'auditor01', password: '123456', name: '赵审计', role: 'auditor' as const }
]

async function switchToRole(username: string, password: string) {
  showRoleSwitch.value = false
  const result = await auth.switchRole(username, password)
  if (result.success) {
    navigateTo('/')
  }
}

useHead({
  title: () => `${pageTitle.value} - 新能源汽车充电站计费变更单系统`
})
</script>
