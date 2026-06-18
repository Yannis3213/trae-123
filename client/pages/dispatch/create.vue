<template>
  <NuxtLayout>
    <div>
      <h2 class="text-lg font-bold text-gray-900 mb-4">创建派单</h2>
      <DispatchForm @submit="handleCreate" :field-errors="fieldErrors" />
    </div>
  </NuxtLayout>
</template>

<script setup lang="ts">
import type { FieldError } from '~/types'
import DispatchForm from '~/components/DispatchForm.vue'
import { useApi, extractApiError, formatApiError } from '~/composables/useApi'

const api = useApi()
const router = useRouter()
const fieldErrors = ref<FieldError[]>([])

async function handleCreate(form: any, files: File[]) {
  try {
    const res = await api.post<{ id: number }>('/dispatches', form)
    if (files.length > 0) {
      for (const file of files) {
        const fd = new FormData()
        fd.append('file', file)
        await api.upload(`/dispatches/${res.id}/attachments`, fd)
      }
    }
    router.push(`/dispatch/${res.id}`)
  } catch (e: any) {
    fieldErrors.value = extractApiError(e)?.errors || []
    if (!fieldErrors.value.length) {
      alert(formatApiError(e))
    }
  }
}
</script>
