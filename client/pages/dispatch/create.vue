<template>
  <NuxtLayout>
    <div>
      <h2 class="text-lg font-bold text-gray-900 mb-4">创建派单</h2>
      <DispatchForm @submit="handleCreate" />
    </div>
  </NuxtLayout>
</template>

<script setup lang="ts">
import DispatchForm from '~/components/DispatchForm.vue'
import { useApi } from '~/composables/useApi'

const api = useApi()
const router = useRouter()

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
    alert(e?.response?._data?.detail || '创建失败')
  }
}
</script>
