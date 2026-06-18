<template>
  <NuxtLayout>
    <div>
      <div class="flex items-center justify-between mb-4">
        <h2 class="text-lg font-bold text-gray-900">导游派单列表</h2>
        <NuxtLink
          to="/dispatch/create"
          class="px-4 py-2 bg-primary text-white rounded text-sm hover:bg-primary-600 transition-colors"
        >
          创建派单
        </NuxtLink>
      </div>
      <DispatchFilter />
      <DispatchTable />
      <BatchResultModal />
    </div>
  </NuxtLayout>
</template>

<script setup lang="ts">
import { useDispatchStore } from '~/stores/dispatch'
import DispatchFilter from '~/components/DispatchFilter.vue'
import DispatchTable from '~/components/DispatchTable.vue'
import BatchResultModal from '~/components/BatchResultModal.vue'

const store = useDispatchStore()

function loadDispatches() {
  store.loadDispatches()
}

onMounted(() => {
  loadDispatches()
  window.addEventListener('auth:logged-in', loadDispatches)
})

onUnmounted(() => {
  window.removeEventListener('auth:logged-in', loadDispatches)
})
</script>
