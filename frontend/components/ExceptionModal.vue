<template>
  <div class="fixed inset-0 bg-black/40 flex items-center justify-center z-50" @click.self="$emit('close')">
    <div class="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 p-6">
      <h3 class="font-serif text-lg text-primary mb-4">标记异常</h3>
      <div class="space-y-4">
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">异常类型</label>
          <select v-model="reasonType"
            class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20">
            <option value="missing_evidence">缺证据</option>
            <option value="overdue">逾期</option>
            <option value="returned_correction">退回补正</option>
            <option value="status_conflict">状态冲突</option>
          </select>
        </div>
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">异常说明</label>
          <textarea v-model="description" rows="3"
            class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"></textarea>
        </div>
        <div class="flex gap-3">
          <button @click="handleSubmit"
            class="flex-1 py-2.5 bg-orange-500 text-white rounded-lg text-sm hover:bg-orange-600 transition-colors">
            确认标记
          </button>
          <button @click="$emit('close')"
            class="px-6 py-2.5 border border-gray-300 text-gray-600 rounded-lg text-sm hover:bg-gray-50 transition-colors">
            取消
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
const emit = defineEmits<{
  close: []
  submit: [data: { reason_type: string; description: string }]
}>()

const reasonType = ref('missing_evidence')
const description = ref('')

const handleSubmit = () => {
  if (!description.value) return
  emit('submit', { reason_type: reasonType.value, description: description.value })
}
</script>
