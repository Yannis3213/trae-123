<template>
  <div v-if="visible" class="modal-overlay" @click.self="$emit('close')">
    <div class="modal">
      <div class="modal-header">
        <span>{{ title }}</span>
        <button class="btn btn-sm" @click="$emit('close')">✕</button>
      </div>
      <div class="modal-body">
        <div v-if="!result">
          <p style="margin-bottom: 12px">已选择 <strong>{{ formIds.length }}</strong> 条见证取样单</p>
          <div class="form-group">
            <label class="form-label">{{ isReturn ? '退回原因' : '审批意见' }}</label>
            <textarea v-model="opinion" class="textarea input-full" rows="3" :placeholder="isReturn ? '请输入退回原因' : '请输入审批意见（可选）'" />
          </div>
          <div v-if="errorMsg" class="alert alert-danger">{{ errorMsg }}</div>
        </div>
        <div v-else>
          <BatchResult :result="result" />
        </div>
      </div>
      <div class="modal-footer">
        <button v-if="!result" class="btn" @click="$emit('close')">取消</button>
        <button v-if="!result" class="btn btn-primary" :disabled="submitting" @click="onSubmit">
          {{ submitting ? '处理中...' : '确认' }}
        </button>
        <button v-if="result" class="btn btn-primary" @click="$emit('close')">关闭</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { BatchResponse, BatchFormItem, UserRole, WitnessSamplingForm } from '~/types'

const props = defineProps<{
  visible: boolean
  forms: WitnessSamplingForm[]
  action: string
  role: UserRole | null
}>()

const emit = defineEmits<{
  close: []
  done: []
}>()

const { request } = useApi()

const opinion = ref('')
const submitting = ref(false)
const errorMsg = ref('')
const result = ref<BatchResponse | null>(null)

const formIds = computed(() => props.forms.map(f => f.id))

const isReturn = computed(() => props.action === 'return')

const title = computed(() => {
  if (result.value) return '批量处理结果'
  const actionMap: Record<string, string> = {
    process: '批量办理',
    review: '批量复核',
    return: '批量退回'
  }
  return actionMap[props.action] || '批量操作'
})

watch(() => props.visible, (val) => {
  if (val) {
    opinion.value = ''
    errorMsg.value = ''
    result.value = null
    submitting.value = false
  }
})

const onSubmit = async () => {
  if (isReturn.value && !opinion.value.trim()) {
    errorMsg.value = '退回时必须填写退回原因'
    return
  }
  errorMsg.value = ''
  submitting.value = true
  try {
    const body: any = {
      action: props.action,
      forms: props.forms.map(f => ({ form_id: f.id, version: f.version }) as BatchFormItem),
      opinion: opinion.value
    }
    if (isReturn.value) {
      body.return_reason = opinion.value
    }
    result.value = await request<BatchResponse>('/api/batch/process', {
      method: 'POST',
      body
    })
    emit('done')
  } catch (err: any) {
    errorMsg.value = err.message || '批量处理失败'
  } finally {
    submitting.value = false
  }
}
</script>
