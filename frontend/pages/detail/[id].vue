<template>
  <div class="page-wrapper detail-page">
    <div class="detail-header">
      <button class="btn" @click="navigateTo('/')">← 返回列表</button>
      <span class="detail-title">{{ formData?.form_no || '加载中...' }}</span>
      <span v-if="formData" :class="['badge', `badge-${formData.status}`]">{{ statusDisplay(formData.status) }}</span>
      <OverdueTag v-if="formData?.overdue_level" :level="formData.overdue_level" />
      <span v-if="formData?.current_handler_name" class="handler-badge">当前处理人: {{ formData.current_handler_name }}</span>
      <span v-if="formData?.overdue_responsible" class="overdue-responsible-badge">逾期责任人: {{ formData.overdue_responsible }}</span>
    </div>

    <div v-if="formData?.status === 'returned' && formData.return_reason" style="padding: 16px 24px 0">
      <div class="return-reason-banner">
        <strong>退回原因</strong>
        {{ formData.return_reason }}
      </div>
    </div>

    <div class="detail-tabs">
      <div
        v-for="tab in tabs"
        :key="tab.key"
        :class="['detail-tab', { active: activeTab === tab.key }]"
        @click="activeTab = tab.key"
      >
        {{ tab.label }}
      </div>
    </div>

    <div class="detail-content">
      <div v-if="loading" class="loading">加载中...</div>
      <template v-else-if="formData">
        <div v-if="activeTab === 'basic'" class="detail-section">
          <div class="form-row">
            <div class="detail-field">
              <div class="detail-field-label">见证取样单号</div>
              <div class="detail-field-value">{{ formData.form_no }}</div>
            </div>
            <div class="detail-field">
              <div class="detail-field-label">状态</div>
              <div class="detail-field-value">
                <span :class="['badge', `badge-${formData.status}`]">{{ statusDisplay(formData.status) }}</span>
              </div>
            </div>
          </div>
          <div class="form-row">
            <div class="detail-field">
              <div class="detail-field-label">工程名称</div>
              <div v-if="isEditable" class="detail-field-value">
                <input v-model="editData.project_name" class="input input-full" />
              </div>
              <div v-else class="detail-field-value">{{ formData.project_name }}</div>
            </div>
            <div class="detail-field">
              <div class="detail-field-label">取样部位</div>
              <div v-if="isEditable" class="detail-field-value">
                <input v-model="editData.sampling_location" class="input input-full" />
              </div>
              <div v-else class="detail-field-value">{{ formData.sampling_location }}</div>
            </div>
          </div>
          <div class="form-row">
            <div class="detail-field">
              <div class="detail-field-label">取样日期</div>
              <div v-if="isEditable" class="detail-field-value">
                <input v-model="editData.sampling_date" type="date" class="input input-full" />
              </div>
              <div v-else class="detail-field-value">{{ formData.sampling_date }}</div>
            </div>
            <div class="detail-field">
              <div class="detail-field-label">截止日期</div>
              <div v-if="isEditable" class="detail-field-value">
                <input v-model="editData.deadline" type="date" class="input input-full" />
              </div>
              <div v-else class="detail-field-value">{{ formData.deadline }}</div>
            </div>
          </div>
          <div class="form-row">
            <div class="detail-field">
              <div class="detail-field-label">材料名称</div>
              <div v-if="isEditable" class="detail-field-value">
                <input v-model="editData.material_name" class="input input-full" />
              </div>
              <div v-else class="detail-field-value">{{ formData.material_name }}</div>
            </div>
            <div class="detail-field">
              <div class="detail-field-label">规格型号</div>
              <div v-if="isEditable" class="detail-field-value">
                <input v-model="editData.material_spec" class="input input-full" />
              </div>
              <div v-else class="detail-field-value">{{ formData.material_spec }}</div>
            </div>
          </div>
          <div class="form-row">
            <div class="detail-field">
              <div class="detail-field-label">样品数量</div>
              <div v-if="isEditable" class="detail-field-value">
                <input v-model="editData.sample_quantity" class="input input-full" />
              </div>
              <div v-else class="detail-field-value">{{ formData.sample_quantity }}</div>
            </div>
            <div class="detail-field">
              <div class="detail-field-label">单位</div>
              <div v-if="isEditable" class="detail-field-value">
                <input v-model="editData.sample_unit" class="input input-full" />
              </div>
              <div v-else class="detail-field-value">{{ formData.sample_unit }}</div>
            </div>
          </div>
          <div class="form-row">
            <div class="detail-field">
              <div class="detail-field-label">版本</div>
              <div class="detail-field-value">{{ formData.version }}</div>
            </div>
            <div class="detail-field">
              <div class="detail-field-label">创建时间</div>
              <div class="detail-field-value">{{ formData.created_at }}</div>
            </div>
          </div>
          <div v-if="saveError" class="alert alert-danger" style="margin-top: 12px">{{ saveError }}</div>
        </div>

        <div v-if="activeTab === 'witness'" class="detail-section">
          <div v-if="isEditable" style="margin-bottom: 12px">
            <button class="btn btn-primary btn-sm" @click="addMaterialWitness">+ 添加材料见证</button>
          </div>
          <MaterialWitnessForm
            v-for="(mw, idx) in currentWitnesses"
            :key="idx"
            :data="mw"
            :index="idx"
            :editable="isEditable"
            @remove="removeMaterialWitness(idx)"
          />
          <div v-if="currentWitnesses.length === 0" class="empty-state">暂无材料见证记录</div>
        </div>

        <div v-if="activeTab === 'testing'" class="detail-section">
          <div v-if="isEditable" style="margin-bottom: 12px">
            <button class="btn btn-primary btn-sm" @click="addTestingRegistration">+ 添加送检登记</button>
          </div>
          <TestingRegistrationForm
            v-for="(tr, idx) in currentTestings"
            :key="idx"
            :data="tr"
            :index="idx"
            :editable="isEditable"
            @remove="removeTestingRegistration(idx)"
          />
          <div v-if="currentTestings.length === 0" class="empty-state">暂无送检登记记录</div>
        </div>

        <div v-if="activeTab === 'report'" class="detail-section">
          <div v-if="isEditable" style="margin-bottom: 12px">
            <button class="btn btn-primary btn-sm" @click="addReportRecovery">+ 添加报告回收</button>
          </div>
          <ReportRecoveryForm
            v-for="(rr, idx) in currentReports"
            :key="idx"
            :data="rr"
            :index="idx"
            :editable="isEditable"
            @remove="removeReportRecovery(idx)"
          />
          <div v-if="currentReports.length === 0" class="empty-state">暂无报告回收记录</div>
        </div>

        <div v-if="activeTab === 'records'" class="detail-section">
          <AuditTimeline :logs="formData.processing_records || []" />
        </div>

        <div v-if="activeTab === 'audit'" class="detail-section">
          <AuditTimeline :logs="auditLogs" />
        </div>
      </template>
    </div>

    <div v-if="formData && hasActions" class="action-bar">
      <div v-if="actionError" class="alert alert-danger" style="margin-right: auto; margin-bottom: 0">{{ actionError }}</div>
      <template v-if="showActionDialog">
        <div style="display: flex; align-items: center; gap: 8px; margin-right: auto; flex: 1">
          <label class="form-label" style="margin: 0; white-space: nowrap">
            {{ actionDialogType === 'return' ? '退回原因 *' : '审批意见' }}
          </label>
          <input v-model="actionOpinion" class="input" style="flex: 1" :placeholder="actionDialogType === 'return' ? '请输入退回原因' : '请输入审批意见（可选）'" />
        </div>
      </template>
      <template v-if="!showActionDialog">
        <button
          v-if="canSave"
          class="btn btn-primary"
          :disabled="saving"
          @click="onSave"
        >
          {{ saving ? '保存中...' : (formData.status === 'returned' ? '保存(补正)' : '保存') }}
        </button>
        <button
          v-if="canSubmitForm"
          class="btn btn-success"
          @click="startAction('submit')"
        >
          {{ formData.status === 'returned' ? '重新提交' : '提交' }}
        </button>
        <button
          v-if="canProcessForm"
          class="btn btn-success"
          @click="startAction('process')"
        >
          办理通过
        </button>
        <button
          v-if="canReviewForm"
          class="btn btn-success"
          @click="startAction('review')"
        >
          复核通过(归档)
        </button>
        <button
          v-if="canReturnForm"
          class="btn btn-warning"
          @click="startAction('return')"
        >
          退回
        </button>
      </template>
      <template v-if="showActionDialog">
        <button class="btn" @click="cancelAction">取消</button>
        <button class="btn btn-primary" :disabled="actionSubmitting" @click="submitAction">
          {{ actionSubmitting ? '处理中...' : '确认' }}
        </button>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import type {
  WitnessSamplingForm,
  MaterialWitness,
  TestingRegistration,
  ReportRecovery,
  AuditLog,
  FormStatus
} from '~/types'
import { STATUS_DISPLAY, ERROR_CODE_MESSAGES } from '~/types'

const route = useRoute()
const { request } = useApi()
const { currentRole, currentUser, initFromStorage } = useAuth()

const formId = computed(() => Number(route.params.id))
const formData = ref<WitnessSamplingForm | null>(null)
const auditLogs = ref<AuditLog[]>([])
const loading = ref(true)
const activeTab = ref('basic')
const saving = ref(false)
const saveError = ref('')

const showActionDialog = ref(false)
const actionDialogType = ref('')
const actionOpinion = ref('')
const actionError = ref('')
const actionSubmitting = ref(false)

const tabs = [
  { key: 'basic', label: '基本信息' },
  { key: 'witness', label: '材料见证' },
  { key: 'testing', label: '送检登记' },
  { key: 'report', label: '报告回收' },
  { key: 'records', label: '处理记录' },
  { key: 'audit', label: '审计日志' }
]

const statusDisplay = (status: FormStatus) => STATUS_DISPLAY[status] || status

const isCurrentHandler = computed(() => {
  if (!formData.value || !currentUser.value) return false
  if (formData.value.status === 'archived') return true
  return formData.value.current_handler_id === currentUser.value.id
})

const isEditable = computed(() => {
  if (!formData.value || !currentRole.value) return false
  return currentRole.value === 'registrar' &&
    (formData.value.status === 'draft' || formData.value.status === 'returned') &&
    isCurrentHandler.value
})

const editData = ref({
  project_name: '',
  sampling_location: '',
  sampling_date: '',
  material_name: '',
  material_spec: '',
  sample_quantity: '',
  sample_unit: '',
  deadline: ''
})

const currentWitnesses = ref<MaterialWitness[]>([])
const currentTestings = ref<TestingRegistration[]>([])
const currentReports = ref<ReportRecovery[]>([])

const hasActions = computed(() => {
  if (!formData.value) return false
  const s = formData.value.status
  if (s === 'archived') return false
  return isCurrentHandler.value && (s === 'draft' || s === 'returned' || s === 'pending_supervisor' || s === 'pending_reviewer')
})

const canSave = computed(() => {
  return isEditable.value
})

const canSubmitForm = computed(() => {
  return currentRole.value === 'registrar' &&
    formData.value &&
    (formData.value.status === 'draft' || formData.value.status === 'returned') &&
    isCurrentHandler.value
})

const canProcessForm = computed(() => {
  return currentRole.value === 'supervisor' &&
    formData.value?.status === 'pending_supervisor' &&
    isCurrentHandler.value
})

const canReviewForm = computed(() => {
  return currentRole.value === 'reviewer' &&
    formData.value?.status === 'pending_reviewer' &&
    isCurrentHandler.value
})

const canReturnForm = computed(() => {
  const isHandlerRole = (currentRole.value === 'supervisor' && formData.value?.status === 'pending_supervisor') ||
    (currentRole.value === 'reviewer' && formData.value?.status === 'pending_reviewer')
  return isHandlerRole && isCurrentHandler.value
})

const loadForm = async () => {
  loading.value = true
  try {
    const data = await request<any>(`/api/forms/${formId.value}`)
    formData.value = data
    editData.value = {
      project_name: data.project_name,
      sampling_location: data.sampling_location,
      sampling_date: data.sampling_date,
      material_name: data.material_name,
      material_spec: data.material_spec,
      sample_quantity: data.sample_quantity,
      sample_unit: data.sample_unit,
      deadline: data.deadline
    }
    currentWitnesses.value = (data.material_witnesses || []).map((mw: MaterialWitness) => ({ ...mw }))
    currentTestings.value = (data.testing_registrations || []).map((tr: TestingRegistration) => ({ ...tr }))
    currentReports.value = (data.report_recoveries || []).map((rr: ReportRecovery) => ({ ...rr }))
  } catch (err: any) {
    alert(err.message || '加载失败')
  } finally {
    loading.value = false
  }
}

const loadAuditLogs = async () => {
  try {
    const data = await request<{ logs: AuditLog[] }>(`/api/audit/${formId.value}`)
    auditLogs.value = data.logs || []
  } catch {}
}

const addMaterialWitness = () => {
  currentWitnesses.value.push({
    witness_method: '',
    witness_result: '',
    witness_person: '',
    witness_date: '',
    description: ''
  })
}

const removeMaterialWitness = (idx: number) => {
  currentWitnesses.value.splice(idx, 1)
}

const addTestingRegistration = () => {
  currentTestings.value.push({
    test_item: '',
    test_standard: '',
    test_institution: '',
    sent_date: '',
    expected_return_date: '',
    sample_condition: '',
    description: ''
  })
}

const removeTestingRegistration = (idx: number) => {
  currentTestings.value.splice(idx, 1)
}

const addReportRecovery = () => {
  currentReports.value.push({
    report_no: '',
    report_date: '',
    test_result: '',
    conclusion: '',
    receiver: '',
    receive_date: '',
    description: ''
  })
}

const removeReportRecovery = (idx: number) => {
  currentReports.value.splice(idx, 1)
}

const onSave = async () => {
  if (!formData.value) return
  saving.value = true
  saveError.value = ''
  try {
    await request(`/api/forms/${formId.value}`, {
      method: 'PUT',
      body: {
        project_name: editData.value.project_name,
        sampling_location: editData.value.sampling_location,
        sampling_date: editData.value.sampling_date,
        material_name: editData.value.material_name,
        material_spec: editData.value.material_spec,
        sample_quantity: editData.value.sample_quantity,
        sample_unit: editData.value.sample_unit,
        deadline: editData.value.deadline,
        material_witnesses: currentWitnesses.value,
        testing_registrations: currentTestings.value,
        report_recoveries: currentReports.value,
        version: formData.value.version
      }
    })
    await loadForm()
  } catch (err: any) {
    const code = (err as any).code
    if (code && ERROR_CODE_MESSAGES[code]) {
      saveError.value = ERROR_CODE_MESSAGES[code]
    } else {
      saveError.value = err.message || '保存失败'
    }
  } finally {
    saving.value = false
  }
}

const startAction = (type: string) => {
  showActionDialog.value = true
  actionDialogType.value = type
  actionOpinion.value = ''
  actionError.value = ''
}

const cancelAction = () => {
  showActionDialog.value = false
  actionError.value = ''
}

const submitAction = async () => {
  if (!formData.value) return
  if (actionDialogType.value === 'return' && !actionOpinion.value.trim()) {
    actionError.value = '退回时必须填写退回原因'
    return
  }

  actionSubmitting.value = true
  actionError.value = ''

  try {
    const body: any = {
      opinion: actionOpinion.value,
      version: formData.value.version
    }

    if (actionDialogType.value === 'return') {
      body.return_reason = actionOpinion.value
      await request(`/api/forms/${formId.value}/return`, { method: 'POST', body })
    } else if (actionDialogType.value === 'submit') {
      await request(`/api/forms/${formId.value}/submit`, { method: 'POST', body })
    } else if (actionDialogType.value === 'process') {
      await request(`/api/forms/${formId.value}/process`, { method: 'POST', body })
    } else if (actionDialogType.value === 'review') {
      await request(`/api/forms/${formId.value}/review`, { method: 'POST', body })
    }

    showActionDialog.value = false
    await loadForm()
    await loadAuditLogs()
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

onMounted(() => {
  initFromStorage()
  loadForm()
  loadAuditLogs()
})
</script>

<style scoped>
.handler-badge {
  background: var(--primary);
  color: #fff;
  padding: 4px 12px;
  border-radius: 12px;
  font-size: 13px;
  font-weight: 500;
  margin-left: 8px;
}
.overdue-responsible-badge {
  background: var(--danger);
  color: #fff;
  padding: 4px 12px;
  border-radius: 12px;
  font-size: 13px;
  font-weight: 500;
  margin-left: 8px;
}
</style>
