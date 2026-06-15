<template>
  <div class="table-wrapper">
    <table>
      <thead>
        <tr>
          <th style="width:40px">
            <label class="checkbox-wrapper">
              <input type="checkbox" :checked="allSelected" @change="toggleAll" />
            </label>
          </th>
          <th>见证取样单号</th>
          <th>工程名称</th>
          <th>材料名称</th>
          <th>取样日期</th>
          <th>截止日期</th>
          <th>状态</th>
          <th>逾期状态</th>
          <th>当前处理人</th>
          <th>逾期责任人</th>
          <th>操作</th>
        </tr>
      </thead>
      <tbody>
        <tr v-if="loading">
          <td colspan="11" class="loading">加载中...</td>
        </tr>
        <tr v-else-if="forms.length === 0">
          <td colspan="11" class="empty-state">暂无数据</td>
        </tr>
        <tr v-for="form in forms" :key="form.id">
          <td>
            <label class="checkbox-wrapper">
              <input
                type="checkbox"
                :checked="selectedIds.includes(form.id)"
                :disabled="!isActionable(form)"
                @change="toggleSelect(form.id)"
              />
            </label>
          </td>
          <td>
            <NuxtLink :to="`/detail/${form.id}`">{{ form.form_no }}</NuxtLink>
          </td>
          <td>{{ form.project_name }}</td>
          <td>{{ form.material_name }}</td>
          <td>{{ form.sampling_date }}</td>
          <td>{{ form.deadline }}</td>
          <td><span :class="['badge', `badge-${form.status}`]">{{ statusDisplay(form.status) }}</span></td>
          <td>
            <OverdueTag v-if="form.overdue_level" :level="form.overdue_level" />
          </td>
          <td>{{ handlerDisplay(form) }}</td>
          <td>
            <span v-if="form.overdue_responsible" class="overdue-responsible">{{ form.overdue_responsible }}</span>
            <span v-else>-</span>
          </td>
          <td>
            <FormAction
              :form="form"
              @action="$emit('action', $event)"
            />
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
import type { WitnessSamplingForm, FormStatus } from '~/types'
import { STATUS_DISPLAY, ROLE_DISPLAY } from '~/types'

const props = defineProps<{
  forms: WitnessSamplingForm[]
  selectedIds: number[]
  loading: boolean
}>()

const emit = defineEmits<{
  action: [payload: { action: string; form: WitnessSamplingForm }]
  'update:selectedIds': [ids: number[]]
}>()

const { currentUser } = useAuth()

const statusDisplay = (status: FormStatus) => STATUS_DISPLAY[status] || status

const handlerDisplay = (form: WitnessSamplingForm) => {
  if (form.current_handler_name) return form.current_handler_name
  if (!form.current_handler_role) return '无'
  return (ROLE_DISPLAY as Record<string, string>)[form.current_handler_role] || form.current_handler_role
}

const isActionable = (form: WitnessSamplingForm) => {
  if (form.status === 'archived') return false
  if (!currentUser.value) return false
  return form.current_handler_id === currentUser.value.id
}

const actionableForms = computed(() => props.forms.filter(f => isActionable(f)))

const allSelected = computed(() => {
  const actionable = actionableForms.value
  return actionable.length > 0 && actionable.every(f => props.selectedIds.includes(f.id))
})

const toggleAll = () => {
  if (allSelected.value) {
    emit('update:selectedIds', [])
  } else {
    emit('update:selectedIds', actionableForms.value.map(f => f.id))
  }
}

const toggleSelect = (id: number) => {
  const current = [...props.selectedIds]
  const idx = current.indexOf(id)
  if (idx >= 0) {
    current.splice(idx, 1)
  } else {
    current.push(id)
  }
  emit('update:selectedIds', current)
}
</script>

<style scoped>
.overdue-responsible {
  color: var(--danger);
  font-weight: 500;
}
</style>
