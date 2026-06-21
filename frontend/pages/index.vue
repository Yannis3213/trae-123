<template>
  <div class="min-h-screen flex items-center justify-center bg-gray-50">
    <div class="text-center text-gray-400">
      <p>正在跳转...</p>
    </div>
  </div>
</template>

<script setup lang="ts">
definePageMeta({ layout: 'blank' })

const { isLoggedIn, restore } = useAuth()

onMounted(() => {
  restore()
  if (isLoggedIn.value) {
    navigateTo('/orders')
  } else {
    navigateTo('/login')
  }
})

watch(isLoggedIn, (val) => {
  if (val) {
    navigateTo('/orders')
  }
})
</script>
