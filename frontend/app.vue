<template>
  <div>
    <NuxtPage />
  </div>
</template>

<script setup lang="ts">
const { restore, isLoggedIn } = useAuth()

onMounted(() => {
  restore()
})
</script>
