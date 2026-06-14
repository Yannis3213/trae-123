<template>
  <div class="sub-form-card">
    <div class="sub-form-header">
      <span class="sub-form-title">报告回收 #{{ index + 1 }}</span>
      <button v-if="editable" class="btn btn-danger btn-sm" @click="$emit('remove')">删除</button>
    </div>
    <div class="form-row">
      <div class="form-group">
        <label class="form-label form-required">报告编号</label>
        <input v-model="data.report_no" class="input input-full" :disabled="!editable" />
      </div>
      <div class="form-group">
        <label class="form-label form-required">报告日期</label>
        <input v-model="data.report_date" type="date" class="input input-full" :disabled="!editable" />
      </div>
    </div>
    <div class="form-row">
      <div class="form-group">
        <label class="form-label form-required">检测结果</label>
        <input v-model="data.test_result" class="input input-full" :disabled="!editable" />
      </div>
      <div class="form-group">
        <label class="form-label form-required">检验结论</label>
        <input v-model="data.conclusion" class="input input-full" :disabled="!editable" />
      </div>
    </div>
    <div class="form-row">
      <div class="form-group">
        <label class="form-label form-required">接收人</label>
        <input v-model="data.receiver" class="input input-full" :disabled="!editable" />
      </div>
      <div class="form-group">
        <label class="form-label form-required">接收日期</label>
        <input v-model="data.receive_date" type="date" class="input input-full" :disabled="!editable" />
      </div>
    </div>
    <div class="form-group">
      <label class="form-label">说明</label>
      <textarea v-model="data.description" class="textarea input-full" rows="2" :disabled="!editable" />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ReportRecovery } from '~/types'

const props = defineProps<{
  data: ReportRecovery
  index: number
  editable: boolean
}>()

defineEmits<{
  remove: []
}>()
</script>
