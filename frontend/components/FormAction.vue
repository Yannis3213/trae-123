<template>
  <div class="action-btns">
    <button
      v-if="showEdit"
      class="btn btn-sm"
      @click="$emit('action', { action: 'edit', form })"
    >
      编辑
    </button>
    <button
      v-if="showSubmit"
      class="btn btn-primary btn-sm"
      @click="$emit('action', { action: 'submit', form })"
    >
      提交
    </button>
    <button
      v-if="showProcess"
      class="btn btn-success btn-sm"
      @click="$emit('action', { action: 'process', form })"
    >
      办理
    </button>
    <button
      v-if="showReview"
      class="btn btn-success btn-sm"
      @click="$emit('action', { action: 'review', form })"
    >
      复核
    </button>
    <button
      v-if="showReturn"
      class="btn btn-warning btn-sm"
      @click="$emit('action', { action: 'return', form })"
    >
      退回
    </button>
    <NuxtLink :to="`/detail/${form.id}`" class="btn btn-sm">查看详情</NuxtLink>
  </div>
</template>

<script setup lang="ts">
import type { WitnessSamplingForm } from '~/types'

const props = defineProps<{
  form: WitnessSamplingForm
}>()

defineEmits<{
  action: [payload: { action: string; form: WitnessSamplingForm }]
}>()

const { currentRole, currentUser } = useAuth()

const isCurrentHandler = computed(() => {
  if (props.form.status === 'archived') return true
  if (!currentUser.value) return false
  const uid = currentUser.value.id
  return props.form.current_handler_id === uid
})

const showEdit = computed(() => {
  return currentRole.value === 'registrar' &&
    (props.form.status === 'draft' || props.form.status === 'returned') &&
    isCurrentHandler.value
})

const showSubmit = computed(() => {
  return currentRole.value === 'registrar' &&
    (props.form.status === 'draft' || props.form.status === 'returned') &&
    isCurrentHandler.value
})

const showProcess = computed(() => {
  return currentRole.value === 'supervisor' &&
    props.form.status === 'pending_supervisor' &&
    isCurrentHandler.value
})

const showReview = computed(() => {
  return currentRole.value === 'reviewer' &&
    props.form.status === 'pending_reviewer' &&
    isCurrentHandler.value
})

const showReturn = computed(() => {
  const isHandlerRole = (currentRole.value === 'supervisor' && props.form.status === 'pending_supervisor') ||
    (currentRole.value === 'reviewer' && props.form.status === 'pending_reviewer')
  return isHandlerRole && isCurrentHandler.value
})
</script>

<style scoped>
.action-btns {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}
</style>
