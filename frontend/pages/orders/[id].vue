<template>
  <div>
    <div class="flex-between mb-3">
      <div class="flex gap-sm" style="align-items: center">
        <button class="btn btn-outline btn-sm" @click="navigateTo('/')">← 返回列表</button>
        <h2>{{ order?.title || '加载中...' }}</h2>
      </div>
      <StatusBadge v-if="order" :status="order.status" />
    </div>

    <div v-if="loading" class="page-loading">
      <span class="loading-spinner"></span>
    </div>

    <template v-else-if="order">
      <div v-if="order.exception_type" :class="['exception-banner', exceptionBannerClass]">
        <span class="exception-banner-icon">{{ exceptionIcon }}</span>
        <div>
          <strong>{{ exceptionLabel }}: {{ exceptionTypeLabel }}</strong>
          <div v-if="order.exception_reason">{{ order.exception_reason }}</div>
        </div>
      </div>

      <div v-if="actionMessage" :class="['action-toast', actionMessage.success ? 'toast-success' : 'toast-error']">
        {{ actionMessage.text }}
      </div>

      <div class="card mb-3">
        <div class="card-header">订单状态</div>
        <div class="card-body">
          <div class="status-flow">
            <div :class="stepClass('草稿')" class="status-step">草稿</div>
            <span class="status-step-arrow">→</span>
            <div :class="stepClass('待复核')" class="status-step">待复核</div>
            <span class="status-step-arrow">→</span>
            <div :class="stepClass('已归档')" class="status-step">已归档</div>
          </div>
          <div class="mt-2 text-secondary" style="font-size: 0.85rem">
            版本: v{{ order.version || 1 }} ｜ 当前处理人: {{ order.current_handler_name }}（{{ order.current_handler_role }}）
          </div>
        </div>
      </div>

      <div class="card mb-3">
        <div class="card-header">订单信息</div>
        <div class="card-body">
          <div class="info-grid">
            <div class="info-item">
              <span class="info-label">站点名称</span>
              <span class="info-value">{{ order.site_name }}</span>
            </div>
            <div class="info-item">
              <span class="info-label">创建人</span>
              <span class="info-value">{{ order.creator_name }}</span>
            </div>
            <div class="info-item">
              <span class="info-label">截止日期</span>
              <span class="info-value" :class="deadlineClass">{{ formatDate(order.deadline) }} {{ deadlineCountdown }}</span>
            </div>
            <div class="info-item">
              <span class="info-label">创建时间</span>
              <span class="info-value">{{ formatDateTime(order.created_at) }}</span>
            </div>
          </div>
          <div v-if="order.return_reason" class="mt-2">
            <div class="return-reason">
              <strong>退回原因:</strong> {{ order.return_reason }}
            </div>
          </div>
        </div>
      </div>

      <div v-if="needsCorrection && isInspector && (order.status === '草稿' || (order.status === '待复核' && order.exception_type === 'MISSING_EVIDENCE'))" class="card mb-3 correction-card">
        <div class="card-header correction-header">
          <span>⚠ 补正提交</span>
          <span class="correction-type-badges">
            <span v-if="order.exception_type === 'RETURNED_FOR_CORRECTION' || order.return_reason" class="badge badge-overdue">退回补正</span>
            <span v-if="order.is_evidence_missing === 1 || order.exception_type === 'MISSING_EVIDENCE'" class="badge badge-exception">缺证据</span>
          </span>
        </div>
        <div class="card-body">
          <div v-if="order.return_reason" class="return-reason mb-2">
            <strong>退回原因:</strong> {{ order.return_reason }}
          </div>
          <div v-if="order.exception_reason && order.exception_type === 'MISSING_EVIDENCE'" class="return-reason mb-2 evidence-warning">
            <strong>证据缺失:</strong> 未附任何备件更换证据，请先补充证据。
          </div>

          <div class="correction-stats">
            <div class="correction-stat">
              <span class="correction-stat-label">🔧 证据</span>
              <span class="correction-stat-value">{{ evidenceList.length }} 条</span>
              <span v-if="addedEvidenceCount > 0" class="correction-stat-added">+{{ addedEvidenceCount }} 本次</span>
            </div>
            <div class="correction-stat">
              <span class="correction-stat-label">📋 领料</span>
              <span class="correction-stat-value">{{ materialList.length }} 条</span>
              <span v-if="addedMaterialCount > 0" class="correction-stat-added">+{{ addedMaterialCount }} 本次</span>
            </div>
            <div class="correction-stat">
              <span class="correction-stat-label">📦 库存</span>
              <span class="correction-stat-value">{{ inventoryList.length }} 条</span>
              <span v-if="addedInventoryCount > 0" class="correction-stat-added">+{{ addedInventoryCount }} 本次</span>
            </div>
          </div>

          <div class="form-group mt-2">
            <label class="form-label">补正说明（可选）</label>
            <textarea v-model="correctionNote" class="form-textarea" placeholder="请输入本次补正的说明，如：补充现场照片3张、新增领料登记2条..."></textarea>
          </div>
          <div class="flex gap-md" style="flex-wrap: wrap">
            <button class="btn btn-warning" @click="handleResubmit" :disabled="submitting" style="flex: 1; min-width: 180px">
              <span v-if="submitting" class="loading-spinner-sm"></span>
              {{ submitting ? '提交中...' : '补正提交' }}
            </button>
            <button v-if="evidenceList.length === 0" class="btn btn-primary" @click="showAddEvidence = true">先补充证据</button>
            <button class="btn btn-outline" @click="showAddMaterial = true">补充领料</button>
            <button class="btn btn-outline" @click="showAddInventory = true">补充回写</button>
          </div>
        </div>
      </div>

      <div class="flex gap-md mb-3" style="flex-wrap: wrap">
        <template v-if="order.status === '草稿' && isInspector && !needsCorrection">
          <button class="btn btn-primary" @click="handleSubmit">提交审核</button>
          <button class="btn btn-outline" @click="navigateTo(`/orders/${orderId}/edit`)">编辑</button>
        </template>
        <template v-if="order.status === '待复核' && isEngineer">
          <button class="btn btn-primary" @click="handleReview">已审核</button>
          <button class="btn btn-danger" @click="showReturnModal = true">退回</button>
        </template>
        <template v-if="order.status === '待复核' && isManager">
          <button class="btn btn-success" @click="handleArchive" :disabled="!order.has_engineer_review">
            归档
          </button>
          <button class="btn btn-danger" @click="showReturnModal = true" :disabled="!order.has_engineer_review">
            退回
          </button>
          <div v-if="!order.has_engineer_review" class="review-tip">
            ⚠ 此工单当前版本(v{{ order.version }})尚未完成工程师复核，需先由运维工程师
            <a href="#audits-section">审核处理</a>后方可归档或退回（补正或退回重提后需重新复核）
          </div>
        </template>
      </div>

      <div class="grid-3 mb-3" id="evidence-section">
        <div class="evidence-card">
          <div class="evidence-card-header">
            <span class="evidence-card-title" id="evidence-evidence">🔧 备件更换证据</span>
            <button
              v-if="canEditEvidence"
              class="btn btn-primary btn-sm"
              @click="showAddEvidence = true"
            >添加证据</button>
          </div>
          <div>
            <div v-for="item in evidenceList" :key="item.id" class="evidence-item" @click="toggleExpand('ev', item.id)">
              <div class="evidence-item-info">
                <span class="evidence-item-title">{{ item.type }}</span>
                <span class="evidence-item-desc">{{ item.description }}</span>
              </div>
              <span class="badge" :class="evidenceStatusClass(item.status)">{{ item.status }}</span>
              <span class="evidence-item-time">{{ formatDateTime(item.created_at) }}</span>
            </div>
            <div v-if="evidenceList.length === 0" class="empty-state" style="padding: 20px">
              <div class="empty-state-text" :class="{ 'text-warning': needsCorrection }">{{ evidenceListEmptyText }}</div>
            </div>
          </div>
        </div>

        <div class="evidence-card">
          <div class="evidence-card-header">
            <span class="evidence-card-title" id="evidence-materials">📋 领料登记</span>
            <button
              v-if="canEditEvidence"
              class="btn btn-primary btn-sm"
              @click="showAddMaterial = true"
            >添加领料</button>
          </div>
          <div>
            <div v-for="item in materialList" :key="item.id" class="evidence-item">
              <div class="evidence-item-info">
                <span class="evidence-item-title">{{ item.material_name }}</span>
                <span class="evidence-item-desc">{{ item.quantity }} {{ item.unit }}</span>
              </div>
              <span class="badge" :class="materialStatusClass(item.status)">{{ item.status }}</span>
            </div>
            <div v-if="materialList.length === 0" class="empty-state" style="padding: 20px">
              <div class="empty-state-text">暂无领料登记</div>
            </div>
          </div>
        </div>

        <div class="evidence-card">
          <div class="evidence-card-header">
            <span class="evidence-card-title" id="evidence-inventory">📦 库存回写</span>
            <button
              v-if="canEditInventory"
              class="btn btn-primary btn-sm"
              @click="showAddInventory = true"
            >添加回写</button>
          </div>
          <div>
            <div v-for="item in inventoryList" :key="item.id" class="evidence-item">
              <div class="evidence-item-info">
                <span class="evidence-item-title">{{ item.material_name }}</span>
                <span class="evidence-item-desc">数量: {{ item.quantity }}</span>
              </div>
              <span class="badge" :class="item.written_back ? 'badge-archived' : 'badge-pending'">
                {{ item.written_back ? '已回写' : '未回写' }}
              </span>
              <button
                v-if="!item.written_back && isInspector && order.status !== '已归档'"
                class="btn btn-success btn-sm"
                @click.stop="handleConfirmWriteback(item.id)"
              >确认回写</button>
            </div>
            <div v-if="inventoryList.length === 0" class="empty-state" style="padding: 20px">
              <div class="empty-state-text">暂无库存回写记录</div>
            </div>
          </div>
        </div>
      </div>

      <div class="card" id="audits-section">
        <div class="card-header">审核记录（按版本快照）</div>
        <div class="card-body">
          <div class="audit-timeline">
            <div v-for="record in auditTrail" :key="record.id" :class="['audit-item', auditItemClass(record.action)]">
              <div class="audit-item-action">
                {{ auditActionLabel(record.action) }}
                <span v-if="record.from_version || record.to_version" class="audit-version-chip">
                  {{ record.from_version ? 'v' + record.from_version : '—' }}
                  →
                  {{ record.to_version ? 'v' + record.to_version : '—' }}
                </span>
              </div>
              <div class="audit-item-meta">
                {{ record.from_status || '—' }} → {{ record.to_status || '—' }}
                ｜ {{ record.handler_name }}（{{ record.handler_role }}）
                ｜ {{ formatDateTime(record.created_at) }}
                <span v-if="record.remark"> ｜ <em>{{ record.remark }}</em></span>
              </div>
            </div>
            <div v-if="auditTrail.length === 0" class="empty-state" style="padding: 10px 0">
              <div class="empty-state-text">暂无审核记录</div>
            </div>
          </div>
        </div>
      </div>
    </template>

    <div v-if="showReturnModal" class="modal-overlay" @click.self="showReturnModal = false">
      <div class="modal-content">
        <div class="modal-header">
          <span>退回更换单</span>
          <button class="btn btn-outline btn-sm" @click="showReturnModal = false">✕</button>
        </div>
        <div class="modal-body">
          <div class="return-tip">
            ⚠ 退回后工单将返回草稿状态，需由巡检员补正后重新提交。
          </div>
          <div class="form-group">
            <label class="form-label">退回原因（必填）</label>
            <textarea v-model="returnReason" class="form-textarea" placeholder="请详细说明退回原因，如：缺少现场照片、领料登记不全..." rows="4"></textarea>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-outline" @click="showReturnModal = false">取消</button>
          <button class="btn btn-danger" @click="handleReturn" :disabled="!returnReason || submitting">
            <span v-if="submitting" class="loading-spinner-sm"></span>
            {{ submitting ? '处理中...' : '确认退回' }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="showAddEvidence" class="modal-overlay" @click.self="showAddEvidence = false">
      <div class="modal-content">
        <div class="modal-header">
          <span>添加备件更换证据</span>
          <button class="btn btn-outline btn-sm" @click="showAddEvidence = false">✕</button>
        </div>
        <div class="modal-body">
          <div class="form-group">
            <label class="form-label">证据类型</label>
            <select v-model="newEvidence.evidence_type" class="form-select">
              <option value="photo">照片</option>
              <option value="video">视频</option>
              <option value="document">文档</option>
              <option value="other">其他</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">描述</label>
            <textarea v-model="newEvidence.description" class="form-textarea" placeholder="请输入证据描述，如：逆变器拆除后现场照片..." rows="3"></textarea>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-outline" @click="showAddEvidence = false">取消</button>
          <button class="btn btn-primary" @click="handleAddEvidence">添加</button>
        </div>
      </div>
    </div>

    <div v-if="showAddMaterial" class="modal-overlay" @click.self="showAddMaterial = false">
      <div class="modal-content">
        <div class="modal-header">
          <span>添加领料登记</span>
          <button class="btn btn-outline btn-sm" @click="showAddMaterial = false">✕</button>
        </div>
        <div class="modal-body">
          <div class="form-group">
            <label class="form-label">物料名称</label>
            <input v-model="newMaterial.material_name" class="form-input" placeholder="请输入物料名称，如：熔丝、接线盒..." />
          </div>
          <div class="form-group">
            <label class="form-label">数量</label>
            <input v-model.number="newMaterial.quantity" type="number" class="form-input" placeholder="数量" min="1" />
          </div>
          <div class="form-group">
            <label class="form-label">单位</label>
            <input v-model="newMaterial.unit" class="form-input" placeholder="如: 个、件、套、卷" />
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-outline" @click="showAddMaterial = false">取消</button>
          <button class="btn btn-primary" @click="handleAddMaterial">添加</button>
        </div>
      </div>
    </div>

    <div v-if="showAddInventory" class="modal-overlay" @click.self="showAddInventory = false">
      <div class="modal-content">
        <div class="modal-header">
          <span>添加库存回写</span>
          <button class="btn btn-outline btn-sm" @click="showAddInventory = false">✕</button>
        </div>
        <div class="modal-body">
          <div class="form-group">
            <label class="form-label">物料名称</label>
            <input v-model="newInventory.material_name" class="form-input" placeholder="请输入物料名称" />
          </div>
          <div class="form-group">
            <label class="form-label">数量</label>
            <input v-model.number="newInventory.quantity" type="number" class="form-input" placeholder="数量" min="1" />
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-outline" @click="showAddInventory = false">取消</button>
          <button class="btn btn-primary" @click="handleAddInventory">添加</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
interface OrderDetail {
  id: string
  title: string
  site_name: string
  site_id: string
  status: string
  current_handler_name: string
  current_handler_role: string
  current_handler_id: string
  creator_name: string
  deadline: string
  created_at: string
  updated_at: string
  version: number
  exception_type?: string
  exception_reason?: string
  return_reason?: string
  is_evidence_missing?: number
  is_overdue?: number
  has_engineer_review?: boolean
  [key: string]: any
}

interface EvidenceItem {
  id: string
  type: string
  description: string
  status: string
  created_at: string
  [key: string]: any
}

interface MaterialItem {
  id: string
  material_name: string
  quantity: number
  unit: string
  status: string
  [key: string]: any
}

interface InventoryItem {
  id: string
  material_name: string
  quantity: number
  written_back: boolean
  [key: string]: any
}

interface AuditRecord {
  id: string
  action: string
  from_status?: string
  to_status?: string
  handler_name: string
  handler_role: string
  created_at: string
  remark?: string
  [key: string]: any
}

const route = useRoute()
const { $get, $post, $put } = useApi()
const { isInspector, isEngineer, isManager, isLoggedIn, checkAuth } = useAuth()

const orderId = computed(() => route.params.id as string)
const order = ref<OrderDetail | null>(null)
const evidenceList = ref<EvidenceItem[]>([])
const materialList = ref<MaterialItem[]>([])
const inventoryList = ref<InventoryItem[]>([])
const auditTrail = ref<AuditRecord[]>([])
const loading = ref(true)
const submitting = ref(false)

const showReturnModal = ref(false)
const returnReason = ref('')
const showAddEvidence = ref(false)
const showAddMaterial = ref(false)
const showAddInventory = ref(false)
const correctionNote = ref('')

const newEvidence = reactive({ evidence_type: 'photo', description: '' })
const newMaterial = reactive({ material_name: '', quantity: 1, unit: '' })
const newInventory = reactive({ material_name: '', quantity: 1 })

const initialEvidenceCount = ref(0)
const initialMaterialCount = ref(0)
const initialInventoryCount = ref(0)
const actionMessage = ref<{ success: boolean; text: string } | null>(null)

const statusOrder = ['草稿', '待复核', '已归档']

const needsCorrection = computed(() => {
  if (!order.value) return false
  return !!(order.value.return_reason ||
    order.value.exception_type === 'RETURNED_FOR_CORRECTION' ||
    order.value.exception_type === 'MISSING_EVIDENCE' ||
    order.value.is_evidence_missing === 1)
})

const canEditEvidence = computed(() => {
  if (!order.value || !isInspector.value) return false
  if (order.value.status === '草稿') return true
  if (order.value.status === '待复核' && order.value.exception_type === 'MISSING_EVIDENCE') return true
  return false
})

const canEditInventory = computed(() => {
  if (!order.value) return false
  return isInspector.value && order.value.status !== '已归档'
})

const addedEvidenceCount = computed(() => Math.max(0, evidenceList.value.length - initialEvidenceCount.value))
const addedMaterialCount = computed(() => Math.max(0, materialList.value.length - initialMaterialCount.value))
const addedInventoryCount = computed(() => Math.max(0, inventoryList.value.length - initialInventoryCount.value))

const exceptionBannerClass = computed(() => {
  switch (order.value?.exception_type) {
    case 'MISSING_EVIDENCE': return 'banner-warning'
    case 'STATUS_CONFLICT': return 'banner-danger'
    case 'RETURNED_FOR_CORRECTION': return 'banner-warning'
    default: return 'banner-danger'
  }
})

const exceptionTypeLabel = computed(() => {
  switch (order.value?.exception_type) {
    case 'MISSING_EVIDENCE': return '缺证据'
    case 'STATUS_CONFLICT': return '状态冲突'
    case 'RETURNED_FOR_CORRECTION': return '退回补正'
    default: return order.value?.exception_type || '异常'
  }
})

const exceptionIcon = computed(() => {
  switch (order.value?.exception_type) {
    case 'MISSING_EVIDENCE': return '📎'
    case 'STATUS_CONFLICT': return '⛔'
    case 'RETURNED_FOR_CORRECTION': return '↩️'
    default: return '⚠️'
  }
})

const exceptionLabel = computed(() => {
  return order.value?.exception_type === 'RETURNED_FOR_CORRECTION' || order.value?.return_reason
    ? '补正提醒'
    : '异常'
})

const evidenceListEmptyText = computed(() => {
  if (needsCorrection.value && isInspector.value) return '⚠ 还没有证据，点击上方按钮添加'
  return '暂无备件更换证据'
})

const stepClass = (step: string) => {
  if (!order.value) return ''
  const currentIdx = statusOrder.indexOf(order.value.status)
  const stepIdx = statusOrder.indexOf(step)
  if (stepIdx < currentIdx) return 'status-step-done'
  if (stepIdx === currentIdx) return 'status-step-active'
  return ''
}

const isOverdue = computed(() => {
  if (!order.value) return false
  return new Date(order.value.deadline) < new Date() && order.value.status !== '已归档'
})

const isUpcoming = computed(() => {
  if (!order.value) return false
  const dl = new Date(order.value.deadline)
  const diff = dl.getTime() - Date.now()
  return diff > 0 && diff <= 3 * 24 * 60 * 60 * 1000 && order.value.status !== '已归档'
})

const deadlineClass = computed(() => {
  if (isOverdue.value) return 'countdown-overdue'
  if (isUpcoming.value) return 'countdown-upcoming'
  return ''
})

const deadlineCountdown = computed(() => {
  if (!order.value || order.value.status === '已归档') return ''
  const diff = new Date(order.value.deadline).getTime() - Date.now()
  const days = Math.ceil(diff / (24 * 60 * 60 * 1000))
  if (days < 0) return `(逾期${Math.abs(days)}天)`
  if (days <= 3) return `(临期${days}天)`
  return `(${days}天)`
})

const formatDate = (d: string) => new Date(d).toLocaleDateString('zh-CN')
const formatDateTime = (d: string) => {
  if (!d) return ''
  return new Date(d).toLocaleString('zh-CN')
}

const evidenceStatusClass = (status: string) => {
  const map: Record<string, string> = {
    'pending': 'badge-pending',
    'verified': 'badge-archived',
    'approved': 'badge-archived',
    'rejected': 'badge-overdue'
  }
  return map[status] || 'badge-draft'
}

const materialStatusClass = (status: string) => {
  const map: Record<string, string> = {
    '待领用': 'badge-pending',
    '已领用': 'badge-archived',
    '已退回': 'badge-overdue'
  }
  return map[status] || 'badge-draft'
}

const auditActionLabel = (action: string) => {
  const map: Record<string, string> = {
    'create': '创建工单',
    'submit': '提交复核',
    'review': '审核处理',
    'approve': '审批归档',
    'approve_reject': '拒绝归档',
    'return': '退回修改',
    'return_reject': '拒绝退回',
    'reject_approve': '拒绝归档',
    'correct': '纠正工单',
    'submit_after_correct': '补正后重提',
  }
  return map[action] || action
}

const auditItemClass = (action: string) => {
  if (action.includes('reject') || action === 'return_reject') return 'audit-item-reject'
  if (action === 'return') return 'audit-item-return'
  if (action === 'correct' || action === 'submit_after_correct') return 'audit-item-correct'
  if (action === 'approve') return 'audit-item-approve'
  return ''
}

const toggleExpand = (_prefix: string, _id: string) => {}

const showToast = (success: boolean, text: string) => {
  actionMessage.value = { success, text }
  setTimeout(() => { actionMessage.value = null }, 4000)
}

const applyResponseOrder = (respOrder: any) => {
  if (respOrder) {
    order.value = { ...order.value, ...respOrder } as OrderDetail
  }
}

const fetchOrder = async () => {
  loading.value = true
  try {
    const data = await $get<any>(`/api/orders/${orderId.value}`)
    order.value = data.order
    evidenceList.value = data.evidence || []
    materialList.value = data.materials || []
    inventoryList.value = data.inventory || []
    auditTrail.value = data.audits || []
    initialEvidenceCount.value = evidenceList.value.length
    initialMaterialCount.value = materialList.value.length
    initialInventoryCount.value = inventoryList.value.length
  } catch (e: any) {
    console.error('获取订单详情失败', e)
  } finally {
    loading.value = false
  }
}

const handleSubmit = async () => {
  submitting.value = true
  try {
    const resp = await $post<any>(`/api/orders/${orderId.value}/submit`)
    order.value = resp
    initialEvidenceCount.value = evidenceList.value.length
    initialMaterialCount.value = materialList.value.length
    initialInventoryCount.value = inventoryList.value.length
    if (resp.exception_type === 'MISSING_EVIDENCE') {
      showToast(false, `已提交复核，但${resp.exception_reason}，请在补正后重新提交`)
    } else {
      showToast(true, '工单已提交复核')
    }
  } catch (e: any) {
    const errData = e?.data
    if (errData?.order) applyResponseOrder(errData.order)
    showToast(false, errData?.message || '提交失败')
  } finally {
    submitting.value = false
  }
}

const handleResubmit = async () => {
  submitting.value = true
  try {
    const payload: any = { correction_note: correctionNote.value }
    if (addedEvidenceCount.value > 0) payload.evidence_added = addedEvidenceCount.value
    if (addedMaterialCount.value > 0) payload.materials_added = addedMaterialCount.value
    if (addedInventoryCount.value > 0) payload.inventory_added = addedInventoryCount.value

    const resp = await $post<any>(`/api/orders/${orderId.value}/correct`, payload)
    order.value = resp
    correctionNote.value = ''
    initialEvidenceCount.value = evidenceList.value.length
    initialMaterialCount.value = materialList.value.length
    initialInventoryCount.value = inventoryList.value.length
    if (resp.exception_type === 'MISSING_EVIDENCE') {
      showToast(false, `补正后已重新提交，但${resp.exception_reason}，请补充证据`)
    } else {
      showToast(true, '补正成功，已重新提交复核')
    }
  } catch (e: any) {
    const errData = e?.data
    if (errData?.order) applyResponseOrder(errData.order)
    showToast(false, errData?.message || '补正提交失败')
  } finally {
    submitting.value = false
  }
}

const handleReturn = async () => {
  if (!returnReason.value) return
  submitting.value = true
  try {
    const resp = await $post<any>(`/api/orders/${orderId.value}/return`, { reason: returnReason.value })
    order.value = resp
    showReturnModal.value = false
    returnReason.value = ''
    showToast(true, '工单已退回，等待巡检员补正')
  } catch (e: any) {
    const errData = e?.data
    if (errData?.order) applyResponseOrder(errData.order)
    showReturnModal.value = false
    showToast(false, errData?.message || '退回失败，工单状态保持原队列')
  } finally {
    submitting.value = false
  }
}

const handleArchive = async () => {
  submitting.value = true
  try {
    const resp = await $post<any>(`/api/orders/${orderId.value}/approve`)
    order.value = resp
    showToast(true, '工单已归档')
  } catch (e: any) {
    const errData = e?.data
    if (errData?.order) applyResponseOrder(errData.order)
    showToast(false, errData?.message || '归档失败，工单状态保持原队列')
  } finally {
    submitting.value = false
  }
}

const handleReview = async () => {
  submitting.value = true
  try {
    const resp = await $post<any>(`/api/orders/${orderId.value}/review`)
    order.value = resp
    showToast(true, '已标记审核，区域负责人可进行归档或退回')
  } catch (e: any) {
    const errData = e?.data
    if (errData?.order) applyResponseOrder(errData.order)
    showToast(false, errData?.message || '审核失败')
  } finally {
    submitting.value = false
  }
}

const handleAddEvidence = async () => {
  try {
    await $post(`/api/orders/${orderId.value}/evidence`, { type: newEvidence.evidence_type, description: newEvidence.description })
    showAddEvidence.value = false
    newEvidence.evidence_type = 'photo'
    newEvidence.description = ''
    await fetchOrder()
    showToast(true, '证据已添加')
  } catch (e: any) {
    showToast(false, e?.data?.message || '添加证据失败')
  }
}

const handleAddMaterial = async () => {
  try {
    await $post(`/api/orders/${orderId.value}/materials`, newMaterial)
    showAddMaterial.value = false
    newMaterial.material_name = ''
    newMaterial.quantity = 1
    newMaterial.unit = ''
    await fetchOrder()
    showToast(true, '领料已登记')
  } catch (e: any) {
    showToast(false, e?.data?.message || '添加领料失败')
  }
}

const handleAddInventory = async () => {
  try {
    await $post(`/api/orders/${orderId.value}/inventory`, newInventory)
    showAddInventory.value = false
    newInventory.material_name = ''
    newInventory.quantity = 1
    await fetchOrder()
    showToast(true, '库存回写已记录')
  } catch (e: any) {
    showToast(false, e?.data?.message || '添加回写失败')
  }
}

const handleConfirmWriteback = async (itemId: string) => {
  try {
    await $put(`/api/orders/${orderId.value}/inventory/${itemId}/write-back`)
    await fetchOrder()
    showToast(true, '库存已回写确认')
  } catch (e: any) {
    showToast(false, e?.data?.message || '确认回写失败')
  }
}

onMounted(async () => {
  checkAuth()
  if (!isLoggedIn.value) {
    navigateTo('/login')
    return
  }
  await fetchOrder()

  if (import.meta.client) {
    const hash = route.hash
    if (hash) {
      setTimeout(() => {
        const el = document.querySelector(hash)
        if (el) el.scrollIntoView({ behavior: 'smooth' })
      }, 300)
    }
  }
})
</script>

<style scoped>
.page-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 200px;
}

.loading-spinner-sm {
  display: inline-block;
  width: 14px;
  height: 14px;
  border: 2px solid rgba(255,255,255,0.3);
  border-top-color: #fff;
  border-radius: 50%;
  animation: spin 0.7s linear infinite;
  vertical-align: middle;
  margin-right: 6px;
}

@keyframes spin { to { transform: rotate(360deg); } }

.correction-card {
  border-left: 4px solid var(--color-warning);
  background: #fffbeb;
}

.correction-header {
  color: var(--color-warning);
  font-weight: 600;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.correction-type-badges { display: flex; gap: 6px; }

.evidence-warning {
  background: #fff;
  border: 1px dashed var(--color-warning);
  padding: 10px 12px;
  border-radius: 6px;
  color: var(--color-warning);
}

.correction-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  margin: 12px 0;
}

.correction-stat {
  background: #fff;
  border: 1px solid var(--border-color);
  padding: 10px 12px;
  border-radius: 6px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.correction-stat-label { font-size: 0.8rem; color: var(--color-secondary); }
.correction-stat-value { font-weight: 600; font-size: 1rem; }
.correction-stat-added { font-size: 0.75rem; color: var(--color-success); }

.return-tip {
  background: #fef2f2;
  border: 1px solid #fecaca;
  color: var(--color-danger);
  padding: 10px 12px;
  border-radius: 6px;
  margin-bottom: 12px;
  font-size: 0.85rem;
}

.banner-warning { background: #fffbeb; border-color: #fbbf24; color: #92400e; }
.banner-danger { background: #fef2f2; border-color: #f87171; color: #991b1b; }

.action-toast {
  position: sticky;
  top: 10px;
  z-index: 50;
  padding: 10px 16px;
  border-radius: 6px;
  margin-bottom: 12px;
  font-weight: 500;
  animation: toastIn 0.25s ease-out;
}
.toast-success { background: #f0fdf4; border: 1px solid #86efac; color: #166534; }
.toast-error { background: #fef2f2; border: 1px solid #fca5a5; color: #991b1b; }

@keyframes toastIn {
  from { opacity: 0; transform: translateY(-8px); }
  to { opacity: 1; transform: translateY(0); }
}

.audit-item-correct { border-left: 3px solid var(--color-warning); }
.audit-item-return { border-left: 3px solid var(--color-danger); }
.audit-item-reject { border-left: 3px solid #9f1239; }
.audit-item-approve { border-left: 3px solid var(--color-success); }

.audit-item-meta em { color: var(--color-secondary); font-style: normal; font-size: 0.85rem; }

.text-warning { color: var(--color-warning); }

@media (max-width: 768px) {
  .grid-3 { grid-template-columns: 1fr; }
  .correction-stats { grid-template-columns: 1fr; }
}

.review-tip {
  width: 100%;
  margin-top: 8px;
  padding: 10px 14px;
  background: #fef3c7;
  border: 1px solid #fbbf24;
  color: #92400e;
  border-radius: 6px;
  font-size: 0.9rem;
}

.btn[disabled] {
  opacity: 0.5;
  cursor: not-allowed;
}

.audit-version-chip {
  display: inline-block;
  margin-left: 10px;
  padding: 2px 8px;
  background: var(--color-bg-soft);
  border: 1px solid var(--color-border);
  border-radius: 10px;
  font-size: 0.8rem;
  color: var(--color-secondary);
  font-weight: 500;
}
</style>
