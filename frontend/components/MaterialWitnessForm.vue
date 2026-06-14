<template>
  <div class="sub-form-card">
    <div class="sub-form-header">
      <span class="sub-form-title">材料见证 #{{ index + 1 }}</span>
      <button v-if="editable" class="btn btn-danger btn-sm" @click="$emit('remove')">删除</button>
    </div>
    <div class="form-row">
      <div class="form-group">
        <label class="form-label form-required">见证方式</label>
        <input v-model="data.witness_method" class="input input-full" :disabled="!editable" />
      </div>
      <div class="form-group">
        <label class="form-label form-required">见证结果</label>
        <input v-model="data.witness_result" class="input input-full" :disabled="!editable" />
      </div>
    </div>
    <div class="form-row">
      <div class="form-group">
        <label class="form-label form-required">见证人</label>
        <input v-model="data.witness_person" class="input input-full" :disabled="!editable" />
      </div>
      <div class="form-group">
        <label class="form-label form-required">见证日期</label>
        <input v-model="data.witness_date" type="date" class="input input-full" :disabled="!editable" />
      </div>
    </div>
    <div class="form-group">
      <label class="form-label">说明</label>
      <textarea v-model="data.description" class="textarea input-full" rows="2" :disabled="!editable" />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { MaterialWitness } from '~/types'

const props = defineProps<{
  data: MaterialWitness
  index: number
  editable: boolean
}>()

defineEmits<{
  remove: []
}>()
</script>
