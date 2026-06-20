<template>
  <div v-if="isLoginPage" class="h-full">
    <router-view />
  </div>
  <div v-else class="h-full flex">
    <aside class="w-[220px] flex-shrink-0">
      <AppSidebar />
    </aside>
    <main class="flex-1 flex flex-col min-w-0 overflow-auto">
      <AppHeader />
      <div class="flex-1 overflow-auto">
        <router-view />
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AppSidebar from '@/components/AppSidebar.vue'
import AppHeader from '@/components/AppHeader.vue'

const route = useRoute()

const isLoginPage = computed(() => route.path === '/login')
</script>
