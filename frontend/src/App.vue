<template>
  <router-view />
</template>

<script setup>
import { onMounted } from 'vue'
import { useSystemStore } from '@/stores/system'

const systemStore = useSystemStore()

onMounted(async () => {
  await systemStore.ensureLoaded()
  document.title = systemStore.systemName
})
</script>
