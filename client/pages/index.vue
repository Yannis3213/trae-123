<template>
  <NuxtLayout>
    <div class="space-y-6">
      <h2 class="text-lg font-bold text-gray-900">统计概览</h2>

      <div>
        <h3 class="text-base font-bold text-gray-800 mb-3">状态分布</h3>
        <div class="grid grid-cols-4 gap-4">
          <StatsCard title="全部派单" :value="stats.total" color="#1E3A5F" />
          <StatsCard title="待补正" :value="stats.pending_correction" color="#D97706" />
          <StatsCard title="复核中" :value="stats.under_review" color="#2563EB" />
          <StatsCard title="办结" :value="stats.completed" color="#059669" />
        </div>
      </div>

      <div>
        <h3 class="text-base font-bold text-gray-800 mb-3">到期分析</h3>
        <div class="grid grid-cols-3 gap-4">
          <StatsCard title="正常" :value="stats.normal" color="#059669" />
          <StatsCard title="临期" :value="stats.approaching" color="#EA580C" />
          <StatsCard title="逾期" :value="stats.overdue" color="#DC2626" />
        </div>
      </div>

    </div>
  </NuxtLayout>
</template>

<script setup lang="ts">
import type { StatsData } from '~/types'

const { useApi } = await import('~/composables/useApi')
const api = useApi()

const stats = ref<StatsData>({
  total: 0,
  pending_correction: 0,
  under_review: 0,
  completed: 0,
  normal: 0,
  approaching: 0,
  overdue: 0
})

async function fetchStats() {
  try {
    const res = await api.get<StatsData>('/dispatches/stats')
    stats.value = res
  } catch {}
}

onMounted(() => {
  fetchStats()
  window.addEventListener('auth:logged-in', fetchStats)
})

onUnmounted(() => {
  window.removeEventListener('auth:logged-in', fetchStats)
})
</script>
