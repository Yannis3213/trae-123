<template>
  <header class="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-6 sticky top-0 z-40">
    <nav class="flex items-center text-sm text-gray-500">
      <NuxtLink to="/" class="hover:text-primary transition-colors">首页</NuxtLink>
      <template v-for="(crumb, index) in breadcrumbs" :key="index">
        <span class="mx-2">/</span>
        <span
          v-if="index === breadcrumbs.length - 1"
          class="text-gray-900 font-medium"
        >{{ crumb.label }}</span>
        <NuxtLink
          v-else
          :to="crumb.to"
          class="hover:text-primary transition-colors"
        >{{ crumb.label }}</NuxtLink>
      </template>
    </nav>
    <div class="relative" ref="dropdownRef">
      <button
        class="flex items-center gap-2 text-sm text-gray-700 hover:text-primary transition-colors"
        @click="showDropdown = !showDropdown"
      >
        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
        </svg>
        <span>{{ authStore.isLoggedIn ? authStore.displayName : '未登录' }}</span>
      </button>
      <div
        v-if="showDropdown"
        class="absolute right-0 mt-2 w-40 bg-white border border-gray-200 rounded-md shadow-lg py-1"
      >
        <button
          v-if="authStore.isLoggedIn"
          class="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
          @click="handleLogout"
        >
          退出登录
        </button>
        <button
          v-else
          class="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
          @click="handleLogin"
        >
          登录
        </button>
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { useAuthStore } from '~/stores/auth'

const route = useRoute()
const authStore = useAuthStore()
const showDropdown = ref(false)
const dropdownRef = ref<HTMLElement | null>(null)

const breadcrumbs = computed(() => {
  const path = route.path
  const crumbs: Array<{ label: string; to: string }> = []

  if (path.startsWith('/dispatch')) {
    crumbs.push({ label: '导游派单', to: '/dispatch' })

    if (path === '/dispatch/create') {
      crumbs.push({ label: '创建派单', to: '/dispatch/create' })
    } else if (/\/dispatch\/\d+$/.test(path)) {
      crumbs.push({ label: '派单详情', to: path })
    } else if (/\/dispatch\/\d+\/edit$/.test(path)) {
      const id = path.split('/')[2]
      crumbs.push({ label: '派单详情', to: `/dispatch/${id}` })
      crumbs.push({ label: '编辑', to: path })
    }
  }

  return crumbs
})

function handleLogout() {
  authStore.logout()
  showDropdown.value = false
}

function handleLogin() {
  authStore.showLoginModal = true
  showDropdown.value = false
}

function onClickOutside(e: MouseEvent) {
  if (dropdownRef.value && !dropdownRef.value.contains(e.target as Node)) {
    showDropdown.value = false
  }
}

onMounted(() => {
  document.addEventListener('click', onClickOutside)
})

onUnmounted(() => {
  document.removeEventListener('click', onClickOutside)
})
</script>
