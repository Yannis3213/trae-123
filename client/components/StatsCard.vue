<template>
  <div class="bg-white rounded-lg p-5 border border-gray-200 shadow-sm">
    <p class="text-sm text-gray-500 mb-1">{{ title }}</p>
    <p class="text-2xl font-bold" :style="{ color }">{{ value }}</p>
    <p v-if="subtitle" class="text-xs text-gray-400 mt-1">{{ subtitle }}</p>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  title: string
  value: number | string
  color?: string
  subtitle?: string
}>()
</script>
