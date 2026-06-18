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
      <div v-if="order.exception_type" class="exception-banner">
        <span class="exception-banner-icon">⚠️</span>
        <div>
          <strong>异常: {{ order.exception_type }}</strong>
          <div v-if="order.exception_reason">{{ order.exception_reason }}</div>
        </div>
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

      <div v-if="order.return_reason && order.status === '草稿' && isInspector" class="card mb-3">
        <div class="card-header" style="color: var(--color-warning)">⚠ 退回补正</div>
        <div class="card-body">
          <div class="form-group">
            <label class="form-label">补充说明</label>
            <textarea v-model="correctionNote" class="form-textarea" placeholder="请输入补正说明..."></textarea>
          </div>
          <button class="btn btn-warning" @click="handleResubmit">补正提交</button>
        </div>
      </div>

      <div class="flex gap-md mb-3" style="flex-wrap: wrap">
        <template v-if="order.status === '草稿' && isInspector">
          <button class="btn btn-primary" @click="handleSubmit">提交审核</button>
          <button class="btn btn-outline" @click="navigateTo(`/orders/${orderId}/edit`)">编辑</button>
        </template>
        <template v-if="order.status === '待复核' && isEngineer">
          <button class="btn btn-danger" @click="showReturnModal = true">退回</button>
        </template>
        <template v-if="order.status === '待复核' && isManager">
          <button class="btn btn-success" @click="handleArchive">归档</button>
          <button class="btn btn-danger" @click="showReturnModal = true">退回</button>
        </template>
      </div>

      <div class="grid-3 mb-3" id="evidence-section">
        <div class="evidence-card">
          <div class="evidence-card-header">
            <span class="evidence-card-title" id="evidence-evidence">🔧 备件更换证据</span>
            <button v-if="isInspector && order.status === '草稿'" class="btn btn-primary btn-sm" @click="showAddEvidence = true">添加证据</button>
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
              <div class="empty-state-text">暂无备件更换证据</div>
            </div>
          </div>
        </div>

        <div class="evidence-card">
          <div class="evidence-card-header">
            <span class="evidence-card-title" id="evidence-materials">📋 领料登记</span>
            <button v-if="isInspector && order.status === '草稿'" class="btn btn-primary btn-sm" @click="showAddMaterial = true">添加领料</button>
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
            <button v-if="isInspector && order.status !== '已归档'" class="btn btn-primary btn-sm" @click="showAddInventory = true">添加回写</button>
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
                v-if="!item.written_back && isInspector"
                class="btn btn-success btn-sm"
                @click="handleConfirmWriteback(item.id)"
              >确认回写</button>
            </div>
            <div v-if="inventoryList.length === 0" class="empty-state" style="padding: 20px">
              <div class="empty-state-text">暂无库存回写记录</div>
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">审核记录</div>
        <div class="card-body">
          <div class="audit-timeline">
            <div v-for="record in auditTrail" :key="record.id" class="audit-item">
              <div class="audit-item-action">{{ record.action }}</div>
              <div class="audit-item-meta">
                {{ record.from_status || '—' }} → {{ record.to_status || '—' }}
                ｜ {{ record.handler_name }}
                ｜ {{ formatDateTime(record.created_at) }}
                <span v-if="record.remark"> ｜ {{ record.remark }}</span>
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
          <div class="form-group">
            <label class="form-label">退回原因</label>
            <textarea v-model="returnReason" class="form-textarea" placeholder="请输入退回原因..." rows="4"></textarea>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-outline" @click="showReturnModal = false">取消</button>
          <button class="btn btn-danger" @click="handleReturn" :disabled="!returnReason">确认退回</button>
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
              <option value="照片">照片</option>
              <option value="视频">视频</option>
              <option value="文档">文档</option>
              <option value="其他">其他</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">描述</label>
            <textarea v-model="newEvidence.description" class="form-textarea" placeholder="请输入证据描述..." rows="3"></textarea>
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
            <input v-model="newMaterial.material_name" class="form-input" placeholder="请输入物料名称" />
          </div>
          <div class="form-group">
            <label class="form-label">数量</label>
            <input v-model.number="newMaterial.quantity" type="number" class="form-input" placeholder="数量" />
          </div>
          <div class="form-group">
            <label class="form-label">单位</label>
            <input v-model="newMaterial.unit" class="form-input" placeholder="如: 个、件、套" />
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
            <input v-model.number="newInventory.quantity" type="number" class="form-input" placeholder="数量" />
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
  version: number
  exception_type?: string
  exception_reason?: string
  return_reason?: string
  [key: string]: any
}

interface EvidenceItem {
  id: string
  evidence_type: string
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

const showReturnModal = ref(false)
const returnReason = ref('')
const showAddEvidence = ref(false)
const showAddMaterial = ref(false)
const showAddInventory = ref(false)
const correctionNote = ref('')

const newEvidence = reactive({ evidence_type: '照片', description: '' })
const newMaterial = reactive({ material_name: '', quantity: 1, unit: '' })
const newInventory = reactive({ material_name: '', quantity: 1 })

const statusOrder = ['草稿', '待复核', '已归档']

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
    '待审核': 'badge-pending',
    '已通过': 'badge-archived',
    '已退回': 'badge-overdue'
  }
  return map[status] || 'badge-draft'
}

const materialStatusClass = (status: string) => {
  const map: Record<string, string> = {
    '待领取': 'badge-pending',
    '已领取': 'badge-archived',
    '已退回': 'badge-overdue'
  }
  return map[status] || 'badge-draft'
}

const toggleExpand = (_prefix: string, _id: string) => {}

const fetchOrder = async () => {
  loading.value = true
  try {
    const data = await $get<any>(`/api/orders/${orderId.value}`)
    order.value = data.order
    evidenceList.value = data.evidence || []
    materialList.value = data.materials || []
    inventoryList.value = data.inventory || []
    auditTrail.value = data.audits || []
  } catch (e) {
    console.error('获取订单详情失败', e)
  } finally {
    loading.value = false
  }
}

const handleSubmit = async () => {
  try {
    await $post(`/api/orders/${orderId.value}/submit`)
    await fetchOrder()
  } catch (e) {
    console.error('提交失败', e)
  }
}

const handleResubmit = async () => {
  try {
    await $post(`/api/orders/${orderId.value}/correct`, { correction_note: correctionNote.value })
    correctionNote.value = ''
    await fetchOrder()
  } catch (e) {
    console.error('补正提交失败', e)
  }
}

const handleReturn = async () => {
  if (!returnReason.value) return
  try {
    await $post(`/api/orders/${orderId.value}/return`, { reason: returnReason.value })
    showReturnModal.value = false
    returnReason.value = ''
    await fetchOrder()
  } catch (e) {
    console.error('退回失败', e)
  }
}

const handleArchive = async () => {
  try {
    await $post(`/api/orders/${orderId.value}/approve`)
    await fetchOrder()
  } catch (e) {
    console.error('归档失败', e)
  }
}

const handleAddEvidence = async () => {
  try {
    await $post(`/api/orders/${orderId.value}/evidence`, { type: newEvidence.evidence_type, description: newEvidence.description })
    showAddEvidence.value = false
    newEvidence.evidence_type = '照片'
    newEvidence.description = ''
    await fetchOrder()
  } catch (e) {
    console.error('添加证据失败', e)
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
  } catch (e) {
    console.error('添加领料失败', e)
  }
}

const handleAddInventory = async () => {
  try {
    await $post(`/api/orders/${orderId.value}/inventory`, newInventory)
    showAddInventory.value = false
    newInventory.material_name = ''
    newInventory.quantity = 1
    await fetchOrder()
  } catch (e) {
    console.error('添加回写失败', e)
  }
}

const handleConfirmWriteback = async (itemId: string) => {
  try {
    await $put(`/api/orders/${orderId.value}/inventory/${itemId}/write-back`)
    await fetchOrder()
  } catch (e) {
    console.error('确认回写失败', e)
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

@media (max-width: 768px) {
  .grid-3 {
    grid-template-columns: 1fr;
  }
}
</style>
