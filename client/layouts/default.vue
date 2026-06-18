<template>
  <div class="flex min-h-screen bg-gray-100">
    <AppSidebar />
    <div class="flex-1 flex flex-col ml-60">
      <AppHeader />
      <main class="flex-1 p-6">
        <NuxtPage />
      </main>
    </div>
    <LoginModal v-if="authStore.showLoginModal" />
  </div>
</template>

<script setup lang="ts">
import { useAuthStore } from '~/stores/auth'
import AppSidebar from '~/components/AppSidebar.vue'
import AppHeader from '~/components/AppHeader.vue'
import LoginModal from '~/components/LoginModal.vue'

const authStore = useAuthStore()

onMounted(() => {
  authStore.init()
})
</script>
