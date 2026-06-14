<template>
  <div class="sub-form-card">
    <div class="sub-form-header">
      <span class="sub-form-title">送检登记 #{{ index + 1 }}</span>
      <button v-if="editable" class="btn btn-danger btn-sm" @click="$emit('remove')">删除</button>
    </div>
    <div class="form-row">
      <div class="form-group">
        <label class="form-label form-required">检验项目</label>
        <input v-model="data.test_item" class="input input-full" :disabled="!editable" />
      </div>
      <div class="form-group">
        <label class="form-label">检验标准</label>
        <input v-model="data.test_standard" class="input input-full" :disabled="!editable" />
      </div>
    </div>
    <div class="form-row">
      <div class="form-group">
        <label class="form-label form-required">检测机构</label>
        <input v-model="data.test_institution" class="input input-full" :disabled="!editable" />
      </div>
      <div class="form-group">
        <label class="form-label form-required">送检日期</label>
        <input v-model="data.sent_date" type="date" class="input input-full" :disabled="!editable" />
      </div>
    </div>
    <div class="form-row">
      <div class="form-group">
        <label class="form-label form-required">预计回日期</label>
        <input v-model="data.expected_return_date" type="date" class="input input-full" :disabled="!editable" />
      </div>
      <div class="form-group">
        <label class="form-label">样品状况</label>
        <input v-model="data.sample_condition" class="input input-full" :disabled="!editable" />
      </div>
    </div>
    <div class="form-group">
      <label class="form-label">说明</label>
      <textarea v-model="data.description" class="textarea input-full" rows="2" :disabled="!editable" />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { TestingRegistration } from '~/types'

const props = defineProps<{
  data: TestingRegistration
  index: number
  editable: boolean
}>()

defineEmits<{
  remove: []
}>()
</script>
