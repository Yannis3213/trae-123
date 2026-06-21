<template>
  <div class="fixed inset-0 bg-black/40 flex items-center justify-center z-50" @click.self="$emit('close')">
    <div class="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 p-6">
      <h3 class="font-serif text-lg text-primary mb-4">审核办理</h3>
      <div class="space-y-4">
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">审核意见</label>
          <textarea v-model="remark" rows="3"
            class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"></textarea>
        </div>
        <div class="flex gap-3">
          <button @click="submitAction('approve')"
            class="flex-1 py-2.5 bg-emerald-600 text-white rounded-lg text-sm hover:bg-emerald-700 transition-colors">
            审核通过
          </button>
          <button @click="submitAction('reject')"
            class="flex-1 py-2.5 bg-red-500 text-white rounded-lg text-sm hover:bg-red-600 transition-colors">
            退回补正
          </button>
        </div>
        <div v-if="showRejectForm" class="space-y-3 pt-3 border-t border-gray-100">
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">退回原因</label>
            <select v-model="reasonType"
              class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20">
              <option value="returned_correction">退回补正</option>
              <option value="missing_evidence">缺证据</option>
              <option value="overdue">逾期</option>
              <option value="status_conflict">状态冲突</option>
            </select>
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">详细说明</label>
            <input v-model="description" type="text"
              class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" />
          </div>
          <button @click="confirmReject"
            class="w-full py-2.5 bg-red-500 text-white rounded-lg text-sm hover:bg-red-600 transition-colors">
            确认退回
          </button>
        </div>
      </div>
      <button @click="$emit('close')" class="mt-4 text-sm text-gray-400 hover:text-gray-600">取消</button>
    </div>
  </div>
</template>

<script setup lang="ts">
const emit = defineEmits<{
  close: []
  submit: [data: { action: string; remark: string; reason_type?: string; description?: string }]
}>()

const remark = ref('')
const showRejectForm = ref(false)
const reasonType = ref('returned_correction')
const description = ref('')

const submitAction = (action: string) => {
  if (action === 'approve') {
    emit('submit', { action: 'approve', remark: remark.value })
  } else {
    showRejectForm.value = true
  }
}

const confirmReject = () => {
  emit('submit', {
    action: 'reject',
    remark: remark.value,
    reason_type: reasonType.value,
    description: description.value,
  })
}
</script>
