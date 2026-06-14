<template>
  <div v-if="app">
    <div class="actions-bar">
      <NuxtLink to="/" class="btn btn-outline">&larr; 返回列表</NuxtLink>
      <div style="display:flex;gap:8px;align-items:center">
        <span :class="statusBadge(app.status)" style="font-size:14px;padding:4px 14px">{{ app.status_display }}</span>
        <span style="color:var(--gray-400);font-size:13px">版本: v{{ app.version }}</span>
      </div>
    </div>

    <div class="tabs">
      <div class="tab" :class="{ active: activeTab === 'basic' }" @click="activeTab = 'basic'">展期申请</div>
      <div class="tab" :class="{ active: activeTab === 'calc' }" @click="activeTab = 'calc'">还款测算</div>
      <div class="tab" :class="{ active: activeTab === 'approval' }" @click="activeTab = 'approval'">审批确认</div>
      <div class="tab" :class="{ active: activeTab === 'attachments' }" @click="activeTab = 'attachments'">附件材料</div>
      <div class="tab" :class="{ active: activeTab === 'logs' }" @click="activeTab = 'logs'">处理记录</div>
      <div class="tab" :class="{ active: activeTab === 'exceptions' }" @click="activeTab = 'exceptions'">异常记录</div>
    </div>

    <div v-if="activeTab === 'basic'" class="card">
      <h3 style="margin-bottom:16px">展期申请信息</h3>
      <div v-if="editMode">
        <div v-if="editError" class="alert alert-error">{{ editError }}</div>
        <div class="form-row">
          <div class="form-group"><label>借款人名称</label><input v-model="editForm.borrower_name" /></div>
          <div class="form-group"><label>借款人证件号</label><input v-model="editForm.borrower_id_no" /></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>贷款合同号</label><input v-model="editForm.loan_contract_no" /></div>
          <div class="form-group"><label>原贷款金额</label><input v-model.number="editForm.original_loan_amount" type="number" /></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>原到期日</label><input v-model="editForm.original_maturity_date" type="date" /></div>
          <div class="form-group"><label>展期月数</label><input v-model.number="editForm.extension_months" type="number" /></div>
        </div>
        <div class="form-group"><label>展期原因</label><textarea v-model="editForm.extension_reason" rows="3"></textarea></div>
        <div class="form-group"><label>还款计划</label><textarea v-model="editForm.repayment_plan" rows="3"></textarea></div>
        <div class="form-group"><label>离线台账引用</label><input v-model="editForm.offline_ledger_ref" /></div>
        <div style="display:flex;gap:12px;margin-top:16px">
          <button class="btn btn-primary" @click="handleSave" :disabled="saveLoading">{{ saveLoading ? '保存中...' : '保存' }}</button>
          <button class="btn btn-outline" @click="editMode = false">取消</button>
        </div>
      </div>
      <div v-else>
        <div class="info-grid">
          <div class="info-item"><span class="info-label">申请编号</span><span class="info-value">{{ app.application_no }}</span></div>
          <div class="info-item"><span class="info-label">借款人</span><span class="info-value">{{ app.borrower_name }}</span></div>
          <div class="info-item"><span class="info-label">证件号</span><span class="info-value">{{ app.borrower_id_no }}</span></div>
          <div class="info-item"><span class="info-label">合同编号</span><span class="info-value">{{ app.loan_contract_no }}</span></div>
          <div class="info-item"><span class="info-label">贷款金额</span><span class="info-value">{{ formatAmount(app.original_loan_amount) }}</span></div>
          <div class="info-item"><span class="info-label">原到期日</span><span class="info-value">{{ app.original_maturity_date || '-' }}</span></div>
          <div class="info-item"><span class="info-label">展期月数</span><span class="info-value">{{ app.extension_months }}个月</span></div>
          <div class="info-item"><span class="info-label">展期原因</span><span class="info-value">{{ app.extension_reason || '-' }}</span></div>
          <div class="info-item"><span class="info-label">还款计划</span><span class="info-value">{{ app.repayment_plan || '-' }}</span></div>
          <div class="info-item"><span class="info-label">离线台账</span><span class="info-value">{{ app.offline_ledger_ref || '-' }}</span></div>
          <div class="info-item"><span class="info-label">导入批次</span><span class="info-value">{{ app.import_batch_no || '手动创建' }}</span></div>
          <div class="info-item"><span class="info-label">创建人</span><span class="info-value">{{ app.created_by_name }}</span></div>
        </div>
        <button class="btn btn-outline" style="margin-top:16px" @click="startEdit" v-if="canEdit">编辑</button>
      </div>
    </div>

    <div v-if="activeTab === 'calc'" class="card">
      <h3 style="margin-bottom:16px">还款测算</h3>
      <div class="form-row">
        <div class="form-group"><label>原贷款金额</label><input :value="app.original_loan_amount" disabled /></div>
        <div class="form-group"><label>原到期日</label><input :value="app.original_maturity_date" disabled /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>展期月数</label><input v-model.number="calcMonths" type="number" /></div>
        <div class="form-group"><label>年利率(%)</label><input v-model.number="calcRate" type="number" step="0.1" /></div>
      </div>
      <button class="btn btn-primary" @click="handleCalc" style="margin-top:8px">测算</button>
      <div v-if="calcResult" class="calc-result card" style="margin-top:16px;background:var(--primary-light)">
        <div class="calc-row"><span>原贷款本金</span><span>{{ formatAmount(calcResult.original_principal) }}</span></div>
        <div class="calc-row"><span>展期后到期日</span><span>{{ calcResult.extended_maturity_date }}</span></div>
        <div class="calc-row"><span>展期月数</span><span>{{ calcResult.extension_months }}个月</span></div>
        <div class="calc-row"><span>预估利息</span><span>{{ formatAmount(calcResult.estimated_interest) }}</span></div>
        <div class="calc-row" style="font-weight:700;font-size:16px"><span>预计还款总额</span><span style="color:var(--primary)">{{ formatAmount(calcResult.total_repayment) }}</span></div>
      </div>
    </div>

    <div v-if="activeTab === 'approval'" class="card">
      <h3 style="margin-bottom:16px">审批操作</h3>
      <div v-if="workflowError" class="alert alert-error">{{ workflowError }}</div>
      <div v-if="availableActions.length === 0" class="alert alert-info">当前角色在当前状态下无可用操作</div>
      <div v-else class="action-buttons">
        <button v-for="a in availableActions" :key="a.value" :class="a.cls" @click="handleWorkflow(a.value)">
          {{ a.label }}
        </button>
      </div>
      <div class="form-group" style="margin-top:16px">
        <label>审批备注</label>
        <textarea v-model="workflowRemark" rows="3" placeholder="请输入审批意见"></textarea>
      </div>
      <div v-if="app.evidence_count === 0" class="alert alert-warning" style="margin-top:12px">
        注意: 当前申请缺少必填证据材料，提交将被拒绝
      </div>
    </div>

    <div v-if="activeTab === 'attachments'" class="card">
      <h3 style="margin-bottom:16px">附件材料 ({{ attachments.length }})</h3>
      <div style="display:flex;gap:12px;margin-bottom:16px" v-if="canEdit">
        <input v-model="newAtt.fileName" placeholder="文件名" style="flex:1" />
        <select v-model="newAtt.fileType" style="width:100px">
          <option value="pdf">PDF</option>
          <option value="xlsx">Excel</option>
          <option value="docx">Word</option>
          <option value="jpg">图片</option>
          <option value="other">其他</option>
        </select>
        <input v-model="newAtt.description" placeholder="描述" style="flex:1" />
        <label style="display:flex;align-items:center;gap:4px;font-size:13px">
          <input type="checkbox" v-model="newAtt.isEvidence" /> 证据材料
        </label>
        <button class="btn btn-primary btn-sm" @click="handleAddAttachment">添加</button>
      </div>
      <table v-if="attachments.length > 0">
        <thead><tr><th>文件名</th><th>类型</th><th>大小</th><th>证据</th><th>描述</th><th>上传人</th><th>上传时间</th><th v-if="canEdit">操作</th></tr></thead>
        <tbody>
          <tr v-for="a in attachments" :key="a.id">
            <td>{{ a.file_name }}</td>
            <td>{{ a.file_type }}</td>
            <td>{{ (a.file_size / 1024).toFixed(1) }}KB</td>
            <td>{{ a.is_evidence ? '是' : '否' }}</td>
            <td>{{ a.description }}</td>
            <td>{{ a.uploaded_by_name }}</td>
            <td>{{ formatTime(a.uploaded_at) }}</td>
            <td v-if="canEdit"><button class="btn btn-danger btn-sm" @click="handleDeleteAttachment(a.id)">删除</button></td>
          </tr>
        </tbody>
      </table>
      <div v-else class="empty-state">暂无附件</div>
    </div>

    <div v-if="activeTab === 'logs'" class="card">
      <h3 style="margin-bottom:16px">处理记录</h3>
      <div v-if="records.length > 0">
        <div v-for="r in records" :key="r.id" class="log-item">
          <span class="log-time">{{ formatTime(r.created_at) }}</span>
          <span class="log-action">[{{ r.action }}]</span>
          <span class="log-user">{{ r.operator_name }}</span>
          <span style="color:var(--gray-400)">({{ r.operator_role }})</span>
          <span v-if="r.from_status" style="margin-left:8px">{{ r.from_status }} &rarr; {{ r.to_status }}</span>
          <div v-if="r.remark" class="log-remark" style="margin-left:80px">{{ r.remark }}</div>
        </div>
      </div>
      <div v-else class="empty-state">暂无记录</div>

      <h4 style="margin-top:24px;margin-bottom:12px">审计备注</h4>
      <div style="display:flex;gap:8px;margin-bottom:12px">
        <select v-model="newNoteType" style="width:100px">
          <option value="info">信息</option>
          <option value="review">审核</option>
          <option value="approval">审批</option>
          <option value="warning">警告</option>
        </select>
        <input v-model="newNoteContent" placeholder="输入审计备注" style="flex:1" @keyup.enter="handleAddNote" />
        <button class="btn btn-primary btn-sm" @click="handleAddNote">添加</button>
      </div>
      <div v-if="notes.length > 0">
        <div v-for="n in notes" :key="n.id" class="log-item">
          <span class="log-time">{{ formatTime(n.created_at) }}</span>
          <span :class="n.note_type === 'warning' ? 'badge badge-danger' : 'badge badge-review'" style="font-size:11px">{{ n.note_type }}</span>
          <span class="log-user" style="margin-left:4px">{{ n.author_name }}</span>
          <span style="margin-left:8px">{{ n.content }}</span>
        </div>
      </div>
      <div v-else class="empty-state" style="padding:16px">暂无审计备注</div>
    </div>

    <div v-if="activeTab === 'exceptions'" class="card">
      <h3 style="margin-bottom:16px">异常记录</h3>
      <div v-if="exceptions.length > 0">
        <div v-for="e in exceptions" :key="e.id" style="padding:12px 0;border-bottom:1px solid var(--gray-100)">
          <div style="display:flex;align-items:center;gap:8px">
            <span :class="e.exception_type === 'material' ? 'badge badge-pending' : e.exception_type === 'permission' ? 'badge badge-danger' : e.exception_type === 'time_limit' ? 'badge badge-review' : 'badge badge-danger'">
              {{ e.exception_type_display }}
            </span>
            <span>{{ e.detail }}</span>
            <span v-if="e.is_resolved" style="color:var(--success);font-size:12px">已解决</span>
          </div>
          <div v-if="e.is_resolved" style="font-size:12px;color:var(--gray-500);margin-top:4px">
            解决人: {{ e.resolved_by_name }} | 时间: {{ formatTime(e.resolved_at) }}
          </div>
          <button v-if="!e.is_resolved && canEdit" class="btn btn-success btn-sm" style="margin-top:8px" @click="handleResolveException(e.id)">标记已解决</button>
        </div>
      </div>
      <div v-else class="empty-state">暂无异常</div>
    </div>
  </div>
  <div v-else class="empty-state">
    <p>加载中...</p>
  </div>
</template>

<script setup lang="ts">
const auth = useAuth()
const api = useApi()
const route = useRoute()
const router = useRouter()

const appId = computed(() => Number(route.params.id))
const app = ref<any>(null)
const activeTab = ref('basic')

const editMode = ref(false)
const editForm = reactive<any>({})
const editError = ref('')
const saveLoading = ref(false)

const calcMonths = ref(0)
const calcRate = ref(5.0)
const calcResult = ref<any>(null)

const attachments = ref<any[]>([])
const records = ref<any[]>([])
const notes = ref<any[]>([])
const exceptions = ref<any[]>([])

const newAtt = reactive({ fileName: '', fileType: 'pdf', description: '', isEvidence: false })
const newNoteType = ref('info')
const newNoteContent = ref('')

const workflowError = ref('')
const workflowRemark = ref('')

const canEdit = computed(() => {
  const role = auth.value.user?.role
  return ['credit_officer', 'review_supervisor'].includes(role) && app.value?.status !== 'completed'
})

const availableActions = computed(() => {
  const role = auth.value.user?.role
  const status = app.value?.status
  const actions: any[] = []
  if (role === 'credit_officer' && status === 'pending_correction') {
    actions.push({ value: 'submit', label: '提交审核', cls: 'btn btn-primary' })
    actions.push({ value: 'correct', label: '保存补正', cls: 'btn btn-warning' })
  }
  if (role === 'review_supervisor' && status === 'under_review') {
    actions.push({ value: 'review', label: '审核通过', cls: 'btn btn-success' })
    actions.push({ value: 'return_correction', label: '退回补正', cls: 'btn btn-warning' })
  }
  if (role === 'review_manager' && status === 'under_review') {
    actions.push({ value: 'approve', label: '复核归档', cls: 'btn btn-success' })
    actions.push({ value: 'reject', label: '驳回', cls: 'btn btn-danger' })
    actions.push({ value: 'return_correction', label: '退回补正', cls: 'btn btn-warning' })
  }
  return actions
})

const statusBadge = (status: string) => {
  if (status === 'pending_correction') return 'badge badge-pending'
  if (status === 'under_review') return 'badge badge-review'
  if (status === 'completed') return 'badge badge-completed'
  return 'badge'
}

const formatAmount = (amount: number) => new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY' }).format(amount)
const formatTime = (t: string) => t ? new Date(t).toLocaleString('zh-CN') : '-'

const startEdit = () => {
  Object.assign(editForm, {
    borrower_name: app.value.borrower_name,
    borrower_id_no: app.value.borrower_id_no,
    loan_contract_no: app.value.loan_contract_no,
    original_loan_amount: app.value.original_loan_amount,
    original_maturity_date: app.value.original_maturity_date,
    extension_months: app.value.extension_months,
    extension_reason: app.value.extension_reason,
    repayment_plan: app.value.repayment_plan,
    offline_ledger_ref: app.value.offline_ledger_ref,
    version: app.value.version,
  })
  editMode.value = true
}

const handleSave = async () => {
  saveLoading.value = true
  editError.value = ''
  const { data, error } = await api.updateApplication(appId.value, { ...editForm, version: app.value.version })
  saveLoading.value = false
  if (error) {
    editError.value = error.detail || '保存失败'
    return
  }
  app.value = data
  editMode.value = false
}

const handleCalc = async () => {
  const { data, error } = await api.calcRepayment({
    original_loan_amount: app.value.original_loan_amount,
    original_maturity_date: app.value.original_maturity_date,
    extension_months: calcMonths.value || app.value.extension_months,
    annual_rate: calcRate.value,
  })
  if (data) calcResult.value = data
}

const handleWorkflow = async (action: string) => {
  workflowError.value = ''
  const { data, error } = await api.workflowAction(appId.value, {
    action,
    version: app.value.version,
    remark: workflowRemark.value,
  })
  if (error) {
    workflowError.value = error.detail || '操作失败'
    return
  }
  app.value = data
  workflowRemark.value = ''
  await loadRecords()
  await loadExceptions()
}

const handleAddAttachment = async () => {
  if (!newAtt.fileName) return
  await api.createAttachment(appId.value, {
    file_name: newAtt.fileName,
    file_type: newAtt.fileType,
    file_size: 1024,
    is_evidence: newAtt.isEvidence,
    description: newAtt.description,
  })
  Object.assign(newAtt, { fileName: '', description: '', isEvidence: false })
  await loadAttachments()
  await loadApp()
}

const handleDeleteAttachment = async (attId: number) => {
  await api.deleteAttachment(appId.value, attId)
  await loadAttachments()
  await loadApp()
}

const handleAddNote = async () => {
  if (!newNoteContent.value) return
  await api.createAuditNote(appId.value, {
    note_type: newNoteType.value,
    content: newNoteContent.value,
  })
  newNoteContent.value = ''
  await loadNotes()
}

const handleResolveException = async (exId: number) => {
  await api.resolveException(appId.value, exId)
  await loadExceptions()
}

const loadApp = async () => {
  const { data } = await api.getApplication(appId.value)
  if (data) app.value = data
}

const loadAttachments = async () => {
  const { data } = await api.listAttachments(appId.value)
  if (data) attachments.value = data
}

const loadRecords = async () => {
  const { data } = await api.listRecords(appId.value)
  if (data) records.value = data
}

const loadNotes = async () => {
  const { data } = await api.listAuditNotes(appId.value)
  if (data) notes.value = data
}

const loadExceptions = async () => {
  const { data } = await api.listExceptions(appId.value)
  if (data) exceptions.value = data
}

onMounted(async () => {
  if (!auth.value.isLoggedIn) {
    router.push('/login')
    return
  }
  await loadApp()
  if (app.value) {
    calcMonths.value = app.value.extension_months
    await Promise.all([loadAttachments(), loadRecords(), loadNotes(), loadExceptions()])
  }
})
</script>

<style scoped>
.info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.info-item { display: flex; gap: 8px; }
.info-label { color: var(--gray-500); min-width: 80px; font-size: 14px; }
.info-value { color: var(--gray-800); font-size: 14px; }
.calc-row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid rgba(26,86,219,0.1); }
.action-buttons { display: flex; gap: 12px; flex-wrap: wrap; }
</style>
