<template>
  <button class="btn" @click="onExport">导出CSV</button>
</template>

<script setup lang="ts">
const props = defineProps<{
  statusGroup?: string
  overdue?: string
  search?: string
}>()

const onExport = async () => {
  const token = import.meta.client ? localStorage.getItem('auth_token') : ''
  const params = new URLSearchParams()
  if (props.statusGroup) params.set('status_group', props.statusGroup)
  if (props.overdue) params.set('overdue', props.overdue)
  if (props.search) params.set('search', props.search)

  const qs = params.toString()
  const url = `http://localhost:8007/api/export${qs ? '?' + qs : ''}`

  try {
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`
      }
    })

    if (!response.ok) {
      alert('导出失败')
      return
    }

    const blob = await response.blob()
    const downloadUrl = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = downloadUrl
    a.download = 'witness_sampling_export.csv'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(downloadUrl)
  } catch {
    alert('导出失败')
  }
}
</script>
