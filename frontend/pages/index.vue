<template>
  <div class="page-wrapper">
    <div class="header">
      <span class="header-title">工程监理公司-月底集中处理见证取样单系统</span>
      <RoleSwitch />
    </div>

    <div class="stats-bar">
      <div class="stat-item">
        <span class="stat-label">草稿</span>
        <span class="stat-value">{{ stats.draft }}</span>
      </div>
      <div class="stat-item">
        <span class="stat-label">待复核</span>
        <span class="stat-value">{{ stats.pending }}</span>
      </div>
      <div class="stat-item">
        <span class="stat-label">已归档</span>
        <span class="stat-value">{{ stats.archived }}</span>
      </div>
      <div class="stat-item">
        <span class="stat-label">逾期</span>
        <span class="stat-value danger">{{ overdueCount }}</span>
      </div>
    </div>

    <StatusTabs v-model="statusGroup" :counts="stats" />

    <div class="toolbar">
      <select v-model="overdueFilter" class="input" style="width: 120px">
        <option value="">全部逾期状态</option>
        <option value="normal">正常</option>
        <option value="approaching">临期</option>
        <option value="overdue">逾期</option>
      </select>
      <input
        v-model="searchKeyword"
        class="input"
        placeholder="搜索单号或工程名称"
        style="width: 220px"
        @keyup.enter="loadForms"
      />
      <button class="btn btn-primary" @click="loadForms">搜索</button>
      <div style="flex: 1" />
      <button v-if="canSubmit" class="btn btn-primary" @click="showCreateModal = true">+ 新建取样单</button>
    </div>

    <div class="card" style="margin-top: 0; border-radius: 0; box-shadow: none; padding: 0">
      <FormTable
        :forms="forms"
        :selected-ids="selectedIds"
        :loading="loading"
        @update:selected-ids="selectedIds = $event"
        @action="handleAction"
      />
      <div class="pagination" style="padding: 12px">
        <div class="pagination-info">
          共 {{ total }} 条，第 {{ page }} / {{ totalPages }} 页
        </div>
        <div class="pagination-btns">
          <button class="pagination-btn" :disabled="page <= 1" @click="page = 1">首页</button>
          <button class="pagination-btn" :disabled="page <= 1" @click="page--">上一页</button>
          <button class="pagination-btn" :disabled="page >= totalPages" @click="page++">下一页</button>
          <button class="pagination-btn" :disabled="page >= totalPages" @click="page = totalPages">末页</button>
        </div>
      </div>
    </div>

    <div class="bottom-bar">
      <div class="bottom-bar-left">
        <label class="checkbox-wrapper">
          <input type="checkbox" :checked="allSelected" @change="toggleAll" />
          <span>全选 (已选 {{ selectedIds.length }} 条)</span>
        </label>
      </div>
      <div class="bottom-bar-right">
        <button
          v-if="canProcess && selectedActionableIds.length > 0"
          class="btn btn-success"
          @click="openBatchDialog('process')"
        >
          批量办理
        </button>
        <button
          v-if="canReview && selectedActionableIds.length > 0"
          class="btn btn-success"
          @click="openBatchDialog('review')"
        >
          批量复核
        </button>
        <button
          v-if="canReturn && selectedActionableIds.length > 0"
          class="btn btn-warning"
          @click="openBatchDialog('return')"
        >
          批量退回
        </button>
        <ExportButton :status-group="statusGroup" :overdue="overdueFilter || undefined" :search="searchKeyword.trim() || undefined" />
      </div>
    </div>

    <FormCreateModal
      :visible="showCreateModal"
      :edit-form="editForm"
      @close="onModalClose"
      @saved="onModalSaved"
    />

    <BatchDialog
      :visible="showBatchDialog"
      :forms="selectedActionableForms"
      :action="batchAction"
      :role="currentRole"
      @close="onBatchClose"
      @done="onBatchDone"
    />

    <div v-if="actionDialogVisible" class="modal-overlay" @click.self="actionDialogVisible = false">
      <div class="modal" style="width: 480px">
        <div class="modal-header">
          <span>{{ actionDialogTitle }}</span>
          <button class="btn btn-sm" @click="actionDialogVisible = false">✕</button>
        </div>
        <div class="modal-body">
          <div v-if="actionError" class="alert alert-danger">{{ actionError }}</div>
          <div v-if="actionDialogType === 'return'" class="form-group">
            <label class="form-label form-required">退回原因</label>
            <textarea v-model="actionOpinion" class="textarea input-full" rows="3" placeholder="请输入退回原因" />
          </div>
          <div v-else class="form-group">
            <label class="form-label">审批意见</label>
            <textarea v-model="actionOpinion" class="textarea input-full" rows="3" placeholder="请输入审批意见（可选）" />
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn" @click="actionDialogVisible = false">取消</button>
          <button class="btn btn-primary" :disabled="actionSubmitting" @click="submitAction">
            {{ actionSubmitting ? '处理中...' : '确认' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { WitnessSamplingForm, FormStatus, FormListResponse, FormStatsResponse } from '~/types'
import { STATUS_GROUPS, ERROR_CODE_MESSAGES } from '~/types'

const { currentUser, currentRole, canSubmit, canProcess, canReview, canReturn, initFromStorage } = useAuth()
const { request } = useApi()

const statusGroup = ref('draft')
const overdueFilter = ref('')
const searchKeyword = ref('')
const page = ref(1)
const pageSize = 20
const total = ref(0)
const forms = ref<WitnessSamplingForm[]>([])
const selectedIds = ref<number[]>([])
const loading = ref(false)
const overdueCount = ref(0)

const stats = ref({ draft: 0, pending: 0, archived: 0 })

const showCreateModal = ref(false)
const editForm = ref<WitnessSamplingForm | null>(null)

const showBatchDialog = ref(false)
const batchAction = ref('process')

const actionDialogVisible = ref(false)
const actionDialogType = ref('')
const actionDialogTitle = ref('')
const actionOpinion = ref('')
const actionError = ref('')
const actionSubmitting = ref(false)
const actionTargetForm = ref<WitnessSamplingForm | null>(null)

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)))

const selectedForms = computed(() => {
  return forms.value.filter(f => selectedIds.value.includes(f.id))
})

const selectedActionableForms = computed(() => {
  if (!currentUser.value) return []
  return selectedForms.value.filter(f => f.status !== 'archived' && f.current_handler_id === currentUser.value!.id)
})

const selectedActionableIds = computed(() => {
  return selectedActionableForms.value.map(f => f.id)
})

const actionableForms = computed(() => {
  if (!currentUser.value) return []
  return forms.value.filter(f => f.status !== 'archived' && f.current_handler_id === currentUser.value!.id)
})

const allSelected = computed(() => {
  const actionable = actionableForms.value
  return actionable.length > 0 && actionable.every(f => selectedIds.value.includes(f.id))
})

const toggleAll = () => {
  if (allSelected.value) {
    selectedIds.value = []
  } else {
    selectedIds.value = actionableForms.value.map(f => f.id)
  }
}

const loadStats = async () => {
  try {
    const data = await request<FormStatsResponse>('/api/forms/stats')
    stats.value = { draft: data.draft, pending: data.pending, archived: data.archived }
    overdueCount.value = data.overdue_count
  } catch {}
}

const loadForms = async () => {
  loading.value = true
  try {
    const params: Record<string, string | number | undefined> = {
      page: page.value,
      pageSize
    }
    params.status_group = statusGroup.value
    if (overdueFilter.value) {
      params.overdue = overdueFilter.value
    }
    if (searchKeyword.value.trim()) {
      params.search = searchKeyword.value.trim()
    }

    const data = await request<FormListResponse>('/api/forms', { params })
    forms.value = data.list || []
    total.value = data.total
    if (data.stats) {
      stats.value = data.stats
    }
    selectedIds.value = []
  } catch (err: any) {
    alert(err.message || '加载失败')
  } finally {
    loading.value = false
  }
}

watch([statusGroup, overdueFilter], () => {
  page.value = 1
  loadForms()
  loadStats()
})

watch(page, () => {
  loadForms()
})

const handleAction = async (payload: { action: string; form: WitnessSamplingForm }) => {
  const { action, form } = payload

  if (action === 'edit') {
    if (!currentUser.value || form.current_handler_id !== currentUser.value.id) {
      alert('您不是当前处理人，无法执行此操作')
      return
    }
    try {
      const detail = await request<any>(`/api/forms/${form.id}`)
      if (!detail.version || detail.version <= 0) {
        alert('缺少版本信息，请刷新后重试')
        return
      }
      editForm.value = detail
    } catch (err: any) {
      alert(err.message || '加载详情失败')
      return
    }
    showCreateModal.value = true
    return
  }

  let targetForm = form
  if (action === 'submit' || action === 'process' || action === 'review' || action === 'return') {
    if (!currentUser.value || form.current_handler_id !== currentUser.value.id) {
      alert('您不是当前处理人，无法执行此操作')
      return
    }
    try {
      targetForm = await request<WitnessSamplingForm>(`/api/forms/${form.id}`)
    } catch (err: any) {
      alert(err.message || '加载详情失败')
      return
    }
    if (!targetForm.version || targetForm.version <= 0) {
      alert('缺少版本信息，请刷新后重试')
      return
    }
  }

  if (action === 'submit') {
    actionTargetForm.value = targetForm
    actionDialogType.value = 'submit'
    actionDialogTitle.value = '提交见证取样单'
    actionOpinion.value = ''
    actionError.value = ''
    actionDialogVisible.value = true
    return
  }

  if (action === 'process') {
    actionTargetForm.value = targetForm
    actionDialogType.value = 'process'
    actionDialogTitle.value = '审核办理'
    actionOpinion.value = ''
    actionError.value = ''
    actionDialogVisible.value = true
    return
  }

  if (action === 'review') {
    actionTargetForm.value = targetForm
    actionDialogType.value = 'review'
    actionDialogTitle.value = '复核归档'
    actionOpinion.value = ''
    actionError.value = ''
    actionDialogVisible.value = true
    return
  }

  if (action === 'return') {
    actionTargetForm.value = targetForm
    actionDialogType.value = 'return'
    actionDialogTitle.value = '退回见证取样单'
    actionOpinion.value = ''
    actionError.value = ''
    actionDialogVisible.value = true
    return
  }
}

const submitAction = async () => {
  if (!actionTargetForm.value) return
  if (!currentUser.value || actionTargetForm.value.current_handler_id !== currentUser.value.id) {
    actionError.value = '您不是当前处理人，无法执行此操作'
    return
  }
  if (!actionTargetForm.value.version || actionTargetForm.value.version <= 0) {
    actionError.value = '缺少版本信息，请刷新后重试'
    return
  }
  if (actionDialogType.value === 'return' && !actionOpinion.value.trim()) {
    actionError.value = '退回时必须填写退回原因'
    return
  }

  actionSubmitting.value = true
  actionError.value = ''

  try {
    const formId = actionTargetForm.value.id
    const body: any = {
      opinion: actionOpinion.value,
      version: actionTargetForm.value.version
    }

    if (actionDialogType.value === 'return') {
      body.return_reason = actionOpinion.value
      await request(`/api/forms/${formId}/return`, { method: 'POST', body })
    } else if (actionDialogType.value === 'submit') {
      await request(`/api/forms/${formId}/submit`, { method: 'POST', body })
    } else if (actionDialogType.value === 'process') {
      await request(`/api/forms/${formId}/process`, { method: 'POST', body })
    } else if (actionDialogType.value === 'review') {
      await request(`/api/forms/${formId}/review`, { method: 'POST', body })
    }

    actionDialogVisible.value = false
    loadForms()
    loadStats()
  } catch (err: any) {
    const code = (err as any).code
    if (code === 'MISSING_EVIDENCE') {
      actionError.value = `提交失败：${err.message}`
    } else if (code && ERROR_CODE_MESSAGES[code]) {
      actionError.value = ERROR_CODE_MESSAGES[code]
    } else {
      actionError.value = err.message || '操作失败'
    }
  } finally {
    actionSubmitting.value = false
  }
}

const onModalClose = () => {
  showCreateModal.value = false
  editForm.value = null
}

const onModalSaved = () => {
  loadForms()
  loadStats()
}

const openBatchDialog = (action: string) => {
  batchAction.value = action
  showBatchDialog.value = true
}

const onBatchClose = () => {
  showBatchDialog.value = false
}

const onBatchDone = () => {
  loadForms()
  loadStats()
}

onMounted(() => {
  initFromStorage()
  loadForms()
  loadStats()
})
</script>
