<template>
  <NuxtLayout>
    <div v-if="detail">
      <DispatchDetail
        :detail="detail"
        :operation-error="operationError"
        :attachment-error="attachmentError"
        @submit="handleSubmit"
        @review="handleReview"
        @confirm="handleConfirm"
        @return="handleReturn"
        @clear-error="clearOperationError"
        @upload-attachment="handleUploadAttachment"
        @clear-attachment-error="clearAttachmentError"
      />
    </div>
    <div v-else-if="loading" class="py-20 text-center text-gray-400">
      加载中...
    </div>
  </NuxtLayout>
</template>

<script setup lang="ts">
import type { DispatchDetailResponse, ApiErrorResponse } from '~/types'
import DispatchDetail from '~/components/DispatchDetail.vue'
import { useApi, extractApiError } from '~/composables/useApi'

const api = useApi()
const route = useRoute()

const detail = ref<DispatchDetailResponse | null>(null)
const loading = ref(true)
const operationError = ref<ApiErrorResponse | null>(null)
const attachmentError = ref<ApiErrorResponse | null>(null)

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

function handleOperationStart() {
  operationError.value = null
}

function handleOperationError(e: any) {
  operationError.value = extractApiError(e)
  fetchData()
}

function clearOperationError() {
  operationError.value = null
}

function clearAttachmentError() {
  attachmentError.value = null
}

async function handleSubmit() {
  handleOperationStart()
  try {
    await api.post(`/dispatches/${id}/submit`)
    await fetchData()
  } catch (e: any) {
    handleOperationError(e)
  }
}

async function handleReview() {
  handleOperationStart()
  try {
    await api.post(`/dispatches/${id}/review`, { passed: true, remark: '' })
    await fetchData()
  } catch (e: any) {
    handleOperationError(e)
  }
}

async function handleConfirm() {
  handleOperationStart()
  try {
    await api.post(`/dispatches/${id}/confirm`, { passed: true, remark: '' })
    await fetchData()
  } catch (e: any) {
    handleOperationError(e)
  }
}

async function handleReturn() {
  const reason = prompt('请输入退回原因')
  if (reason === null) return
  handleOperationStart()
  try {
    await api.post(`/dispatches/${id}/return`, { reason })
    await fetchData()
  } catch (e: any) {
    handleOperationError(e)
  }
}

async function handleUploadAttachment(file: File) {
  attachmentError.value = null
  const fd = new FormData()
  fd.append('file', file)
  try {
    await api.upload(`/dispatches/${id}/attachments`, fd)
    await fetchData()
  } catch (e: any) {
    attachmentError.value = extractApiError(e)
    fetchData()
  }
}

onMounted(() => {
  fetchData()
})
</script>
