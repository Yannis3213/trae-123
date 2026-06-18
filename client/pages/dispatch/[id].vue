<template>
  <NuxtLayout>
    <div v-if="detail">
      <DispatchDetail
        :detail="detail"
        @submit="handleSubmit"
        @review="handleReview"
        @confirm="handleConfirm"
        @return="handleReturn"
      />
    </div>
    <div v-else-if="loading" class="py-20 text-center text-gray-400">
      加载中...
    </div>
  </NuxtLayout>
</template>

<script setup lang="ts">
import type { DispatchDetailResponse } from '~/types'
import DispatchDetail from '~/components/DispatchDetail.vue'
import { useApi } from '~/composables/useApi'

const api = useApi()
const route = useRoute()

const detail = ref<DispatchDetailResponse | null>(null)
const loading = ref(true)

const id = route.params.id as string

async function fetchData() {
  loading.value = true
  try {
    detail.value = await api.get<DispatchDetailResponse>(`/dispatches/${id}`)
  } catch {
    detail.value = null
  } finally {
    loading.value = false
  }
}

async function handleSubmit() {
  try {
    await api.post(`/dispatches/${id}/submit`)
    await fetchData()
  } catch (e: any) {
    alert(e?.response?._data?.detail || '操作失败')
  }
}

async function handleReview() {
  try {
    await api.post(`/dispatches/${id}/review`, { passed: true, remark: '' })
    await fetchData()
  } catch (e: any) {
    alert(e?.response?._data?.detail || '操作失败')
  }
}

async function handleConfirm() {
  try {
    await api.post(`/dispatches/${id}/confirm`, { passed: true, remark: '' })
    await fetchData()
  } catch (e: any) {
    alert(e?.response?._data?.detail || '操作失败')
  }
}

async function handleReturn() {
  const reason = prompt('请输入退回原因')
  if (reason === null) return
  try {
    await api.post(`/dispatches/${id}/return`, { reason })
    await fetchData()
  } catch (e: any) {
    alert(e?.response?._data?.detail || '操作失败')
  }
}

onMounted(() => {
  fetchData()
})
</script>
