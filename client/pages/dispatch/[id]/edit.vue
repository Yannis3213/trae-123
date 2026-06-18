<template>
  <NuxtLayout>
    <div>
      <h2 class="text-lg font-bold text-gray-900 mb-4">编辑派单</h2>
      <DispatchForm
        v-if="dispatch"
        :initial-data="dispatch"
        :is-edit="true"
        :field-errors="fieldErrors"
        :attachment-error="attachmentError"
        @submit="handleUpdate"
      />
      <div v-else-if="loading" class="py-20 text-center text-gray-400">
        加载中...
      </div>
    </div>
  </NuxtLayout>
</template>

<script setup lang="ts">
import type { DispatchDetailResponse, FieldError, ApiErrorResponse } from '~/types'
import DispatchForm from '~/components/DispatchForm.vue'
import { useApi, extractApiError, formatApiError } from '~/composables/useApi'

const api = useApi()
const route = useRoute()
const router = useRouter()

const dispatch = ref<any>(null)
const loading = ref(true)
const fieldErrors = ref<FieldError[]>([])
const attachmentError = ref<ApiErrorResponse | null>(null)

const id = route.params.id as string

onMounted(async () => {
  try {
    const detail = await api.get<DispatchDetailResponse>(`/dispatches/${id}`)
    if (detail.guide_dispatch.status !== 'pending_correction') {
      alert('仅待补正状态的派单可以编辑')
      router.push(`/dispatch/${id}`)
      return
    }
    dispatch.value = {
      ...detail.guide_dispatch,
      guide_id_card: detail.dispatch_info?.guide_id_card,
      guide_license_no: detail.dispatch_info?.guide_license_no,
      dispatch_remark: detail.dispatch_info?.dispatch_remark,
      attachments: detail.attachments
    }
  } catch {
    dispatch.value = null
  } finally {
    loading.value = false
  }
})

async function handleUpdate(form: any, files: File[]) {
  fieldErrors.value = []
  attachmentError.value = null

  try {
    await api.put(`/dispatches/${id}`, form)
  } catch (e: any) {
    fieldErrors.value = extractApiError(e)?.errors || []
    if (!fieldErrors.value.length) {
      alert(formatApiError(e))
    }
    return
  }

  if (files.length > 0) {
    let hasAttachmentError = false
    for (const file of files) {
      const fd = new FormData()
      fd.append('file', file)
      try {
        await api.upload(`/dispatches/${id}/attachments`, fd)
      } catch (e: any) {
        attachmentError.value = extractApiError(e)
        hasAttachmentError = true
      }
    }
    if (hasAttachmentError) {
      return
    }
  }

  router.push(`/dispatch/${id}`)
}
</script>
