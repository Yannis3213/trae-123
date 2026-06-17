<script setup lang="ts">
import { onMounted } from 'vue'

const { loadUserFromStorage } = useAuth()

onMounted(() => {
  loadUserFromStorage()
})
</script>

<template>
  <div>
    <NuxtPage />
  </div>
</template>
