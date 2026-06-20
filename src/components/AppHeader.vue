<template>
  <div class="h-14 bg-white border-b border-gray-200 flex items-center justify-between px-6">
    <div class="text-base font-bold text-primary">
      {{ pageTitle }}
    </div>
    <div class="flex items-center gap-4">
      <el-tag :type="roleTagType" effect="dark" round>
        {{ authStore.roleLabel }}
      </el-tag>
      <span class="text-sm text-gray-600">{{ authStore.displayName }}</span>
      <el-button text type="danger" @click="handleLogout">退出登录</el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const pageTitle = computed(() => {
  const map: Record<string, string> = {
    '/': '发布确认单列表',
    '/batch-import': '批量导入',
    '/audit-trail': '审计轨迹',
  }
  if (route.path.startsWith('/confirmation/')) return '发布确认单详情'
  if (route.path.startsWith('/batch-result/')) return '批量导入结果'
  return map[route.path] || '发布确认系统'
})

const roleTagType = computed(() => {
  const map: Record<string, string> = {
    registrar: 'warning',
    supervisor: '',
    reviewer: 'success',
  }
  return map[authStore.role] || 'info'
})

function handleLogout() {
  authStore.logout()
  router.push('/login')
}
</script>
