<template>
  <aside class="fixed left-0 top-0 w-60 h-screen bg-primary text-white flex flex-col z-50">
    <div class="h-16 flex items-center px-6 border-b border-primary-400">
      <h1 class="text-lg font-bold">导游派单系统</h1>
    </div>
    <nav class="flex-1 py-4">
      <ul>
        <li>
          <NuxtLink
            to="/"
            class="flex items-center px-6 py-3 hover:bg-primary-400 transition-colors"
            :class="{ 'bg-primary-400': route.path === '/' }"
          >
            <svg class="w-5 h-5 mr-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
            统计概览
          </NuxtLink>
        </li>
        <li>
          <NuxtLink
            to="/dispatch"
            class="flex items-center px-6 py-3 hover:bg-primary-400 transition-colors"
            :class="{ 'bg-primary-400': route.path.startsWith('/dispatch') }"
          >
            <svg class="w-5 h-5 mr-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
            导游派单
          </NuxtLink>
        </li>
      </ul>
    </nav>
    <div class="px-6 py-4 border-t border-primary-400">
      <template v-if="authStore.isLoggedIn">
        <p class="text-sm font-medium">{{ authStore.displayName }}</p>
        <p class="text-xs text-primary-200">{{ authStore.roleLabel }}</p>
      </template>
      <template v-else>
        <button
          class="text-sm text-primary-200 hover:text-white transition-colors"
          @click="authStore.showLoginModal = true"
        >
          点击登录
        </button>
      </template>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { useAuthStore } from '~/stores/auth'

const route = useRoute()
const authStore = useAuthStore()
</script>
