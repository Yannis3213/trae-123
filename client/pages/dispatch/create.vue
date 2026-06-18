<template>
  <NuxtLayout>
    <div>
      <h2 class="text-lg font-bold text-gray-900 mb-4">创建派单</h2>
      <DispatchForm
        :field-errors="fieldErrors"
        :attachment-error="attachmentError"
        @submit="handleCreate"
      />
    </div>
  </NuxtLayout>
</template>

<script setup lang="ts">
import type { FieldError, ApiErrorResponse } from '~/types'
import DispatchForm from '~/components/DispatchForm.vue'
import { useApi, extractApiError, formatApiError } from '~/composables/useApi'

const api = useApi()
const router = useRouter()
const fieldErrors = ref<FieldError[]>([])
const attachmentError = ref<ApiErrorResponse | null>(null)

async function handleCreate(form: any, files: File[]) {
  fieldErrors.value = []
  attachmentError.value = null

  let dispatchId: number | null = null

  try {
    const res = await api.post<{ id: number }>('/dispatches', form)
    dispatchId = res.id
  } catch (e: any) {
    fieldErrors.value = extractApiError(e)?.errors || []
    if (!fieldErrors.value.length) {
      alert(formatApiError(e))
    }
    return
  }

  if (files.length > 0 && dispatchId) {
    let hasAttachmentError = false
    for (const file of files) {
      const fd = new FormData()
      fd.append('file', file)
      try {
        await api.upload(`/dispatches/${dispatchId}/attachments`, fd)
      } catch (e: any) {
        attachmentError.value = extractApiError(e)
        hasAttachmentError = true
      }
    }
    if (hasAttachmentError) {
      router.push(`/dispatch/${dispatchId}`)
      return
    }
  }

  router.push(`/dispatch/${dispatchId}`)
}
</script>
