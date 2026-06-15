<template>
  <div v-if="visible" class="modal-overlay" @click.self="$emit('close')">
    <div class="modal">
      <div class="modal-header">
        <span>{{ title }}</span>
        <button class="btn btn-sm" @click="$emit('close')">✕</button>
      </div>
      <div class="modal-body">
        <div v-if="!result">
          <p style="margin-bottom: 12px">已选择 <strong>{{ validForms.length }}</strong> 条见证取样单（当前处理人：{{ currentUser?.display_name }}）</p>
          <div class="batch-form-list">
            <div v-for="f in validForms" :key="f.id" class="batch-form-item">
              <span class="batch-form-no">{{ f.form_no }}</span>
              <span class="batch-form-project">{{ f.project_name }}</span>
              <span class="batch-form-version">v{{ f.version }}</span>
            </div>
          </div>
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
        <button v-if="!result" class="btn btn-primary" :disabled="submitting || validForms.length === 0" @click="onSubmit">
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

const { currentUser } = useAuth()
const { request } = useApi()

const opinion = ref('')
const submitting = ref(false)
const errorMsg = ref('')
const result = ref<BatchResponse | null>(null)

const validForms = computed(() => {
  if (!currentUser.value) return []
  return props.forms.filter(f => 
    f.status !== 'archived' && 
    f.current_handler_id === currentUser.value!.id &&
    typeof f.version === 'number' && f.version > 0
  )
})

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
  if (!currentUser.value) {
    errorMsg.value = '请先登录'
    return
  }
  if (validForms.value.length === 0) {
    errorMsg.value = '没有可处理的表单'
    return
  }
  if (isReturn.value && !opinion.value.trim()) {
    errorMsg.value = '退回时必须填写退回原因'
    return
  }
  errorMsg.value = ''
  submitting.value = true
  try {
    const body: any = {
      action: props.action,
      forms: validForms.value.map(f => ({ form_id: f.id, version: f.version }) as BatchFormItem),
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

<style scoped>
.batch-form-list {
  max-height: 200px;
  overflow-y: auto;
  border: 1px solid #e5e7eb;
  border-radius: 4px;
  margin-bottom: 12px;
}
.batch-form-item {
  display: flex;
  padding: 8px 12px;
  border-bottom: 1px solid #f3f4f6;
  gap: 12px;
  font-size: 13px;
}
.batch-form-item:last-child {
  border-bottom: none;
}
.batch-form-no {
  font-weight: 600;
  color: #1f2937;
  min-width: 140px;
}
.batch-form-project {
  flex: 1;
  color: #6b7280;
}
.batch-form-version {
  color: #10b981;
  font-weight: 500;
  min-width: 40px;
  text-align: right;
}
</style>
