<template>
  <div v-if="order">
    <div class="page-header">
      <div>
        <button class="btn btn-default btn-sm" @click="navigateTo('/')" style="margin-right: 12px;">
          ← 返回列表
        </button>
        <h2 class="page-title" style="display: inline;">素材审核单详情</h2>
      </div>
      <div>
        <button class="btn btn-default" @click="refreshData">刷新</button>
      </div>
    </div>

    <div class="detail-layout">
      <div>
        <div class="card">
          <h3 class="section-title">基本信息</h3>
          <div class="detail-row">
            <div class="detail-label">审核单号</div>
            <div class="detail-value">{{ order.order_no }}</div>
          </div>
          <div class="detail-row">
            <div class="detail-label">标题</div>
            <div class="detail-value">{{ order.title }}</div>
          </div>
          <div class="detail-row">
            <div class="detail-label">客户名称</div>
            <div class="detail-value">{{ order.client_name }}</div>
          </div>
          <div class="detail-row">
            <div class="detail-label">广告类型</div>
            <div class="detail-value">{{ order.ad_type }}</div>
          </div>
          <div class="detail-row">
            <div class="detail-label">当前状态</div>
            <div class="detail-value">
              <span 
                class="status-tag"
                :class="{
                  'status-pending': order.status === '待补正',
                  'status-reviewing': order.status === '复核中',
                  'status-completed': order.status === '办结'
                }"
              >
                {{ order.status }}
              </span>
              <span 
                class="status-tag"
                style="margin-left: 8px;"
                :class="{
                  'urgency-normal': order.urgency_status === '正常',
                  'urgency-approaching': order.urgency_status === '临期',
                  'urgency-overdue': order.urgency_status === '逾期'
                }"
              >
                {{ order.urgency_status }}
              </span>
            </div>
          </div>
          <div class="detail-row">
            <div class="detail-label">截止时间</div>
            <div class="detail-value">{{ formatDate(order.deadline) }}</div>
          </div>
          <div class="detail-row">
            <div class="detail-label">创建时间</div>
            <div class="detail-value">{{ formatDate(order.created_at) }}</div>
          </div>
          <div class="detail-row">
            <div class="detail-label">更新时间</div>
            <div class="detail-value">{{ formatDate(order.updated_at) }}</div>
          </div>
        </div>

        <div class="card">
          <h3 class="section-title">证据与异常</h3>
          <div class="detail-row">
            <div class="detail-label">证据材料</div>
            <div class="detail-value">{{ order.evidence || '暂无' }}</div>
          </div>
          <div class="detail-row">
            <div class="detail-label">异常原因</div>
            <div class="detail-value">
              <span :style="{ color: order.anomaly_reason ? '#f5222d' : '#999' }">
                {{ order.anomaly_reason || '暂无' }}
              </span>
            </div>
          </div>
        </div>

        <div class="card">
          <h3 class="section-title">可用操作</h3>
          
          <div v-if="canEdit" style="margin-bottom: 16px;">
            <button class="btn btn-default" @click="openEditModal">编辑基本信息</button>
          </div>

          <div v-if="canInitiateCorrection" style="margin-bottom: 12px;">
            <p style="margin-bottom: 8px; color: #666; font-size: 13px;">
              作为素材审核登记员，您可以发起补正，将审核单状态变为「待补正」
            </p>
            <button class="btn btn-warning" @click="initiateCorrection">发起补正</button>
          </div>

          <div v-if="canContinueCorrection" style="margin-bottom: 12px;">
            <p style="margin-bottom: 8px; color: #666; font-size: 13px;">
              作为素材审核登记员，您可以继续补正，更新证据材料和异常说明（状态不变）
            </p>
            <button class="btn btn-warning" @click="continueCorrection">继续补正</button>
          </div>

          <div v-if="canProcess" style="margin-bottom: 12px;">
            <p style="margin-bottom: 8px; color: #666; font-size: 13px;">
              作为素材审核主管，您可以办理审核单，将状态从「待补正」变为「复核中」
            </p>
            <button class="btn btn-primary" @click="processOrder">办理</button>
          </div>

          <div v-if="canReturnCorrection" style="margin-bottom: 12px;">
            <p style="margin-bottom: 8px; color: #666; font-size: 13px;">
              作为素材审核主管，您可以将复核中的审核单退回补正，状态变为「待补正」
            </p>
            <button class="btn btn-warning" @click="returnCorrection">退回补正</button>
          </div>

          <div v-if="canArchive" style="margin-bottom: 12px;">
            <p style="margin-bottom: 8px; color: #666; font-size: 13px;">
              作为广告代理公司复核负责人，您可以归档审核单，将状态变为「办结」
            </p>
            <button class="btn btn-success" @click="archiveOrder">归档</button>
          </div>

          <div v-if="hasNoActions" class="empty-state">
            当前状态下仅可查看，无可用操作
          </div>
        </div>
      </div>

      <div>
        <div class="card">
          <h3 class="section-title">操作记录（审计轨迹）</h3>
          <div v-if="auditLogs.length > 0">
            <div v-for="log in auditLogs" :key="log.id" class="audit-log-item">
              <div class="audit-log-header">
                <span class="audit-log-action">{{ log.action }}</span>
                <span class="audit-log-time">{{ formatDate(log.created_at) }}</span>
              </div>
              <div class="audit-log-detail">{{ log.detail }}</div>
              <div class="audit-log-operator">
                {{ log.operator }}（{{ log.role }}）
                <span v-if="log.previous_status || log.new_status">
                  「{{ log.previous_status || '-' }}」 → 「{{ log.new_status || '-' }}」
                </span>
              </div>
              <div v-if="log.changed_fields" class="audit-log-changed">
                变更字段: {{ formatChangedFields(log.changed_fields) }}
              </div>
            </div>
          </div>
          <div v-else class="empty-state">暂无操作记录</div>
        </div>
      </div>
    </div>

    <div v-if="showEditModal" class="modal-overlay" @click.self="showEditModal = false">
      <div class="modal-content">
        <div class="modal-header">编辑审核单</div>
        <div class="modal-body">
          <div class="form-group">
            <label class="form-label">标题</label>
            <input v-model="editForm.title" class="form-input" />
          </div>
          <div class="form-group">
            <label class="form-label">客户名称</label>
            <input v-model="editForm.client_name" class="form-input" />
          </div>
          <div class="form-group">
            <label class="form-label">广告类型</label>
            <select v-model="editForm.ad_type" class="form-select">
              <option value="信息流广告">信息流广告</option>
              <option value="视频广告">视频广告</option>
              <option value="横幅广告">横幅广告</option>
              <option value="品牌广告">品牌广告</option>
              <option value="本地推广">本地推广</option>
              <option value="其他">其他</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">截止时间</label>
            <input v-model="editForm.deadline" type="datetime-local" class="form-input" />
          </div>
          <div class="form-group">
            <label class="form-label">证据材料</label>
            <textarea v-model="editForm.evidence" class="form-textarea"></textarea>
          </div>
          <div class="form-group">
            <label class="form-label">异常原因</label>
            <textarea v-model="editForm.anomaly_reason" class="form-textarea"></textarea>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-default" @click="showEditModal = false">取消</button>
          <button class="btn btn-primary" @click="updateOrder" :disabled="updating">
            {{ updating ? '保存中...' : '保存' }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="showStatusModal" class="modal-overlay" @click.self="closeStatusModal">
      <div class="modal-content">
        <div class="modal-header">{{ statusModalTitle }}</div>
        <div class="modal-body">
          <p v-if="statusAction !== 'continue'" style="margin-bottom: 16px;">
            状态将从「{{ order.status }}」变为「{{ targetStatus }}」
          </p>
          <p v-else style="margin-bottom: 16px;">
            继续补正：更新证据材料和异常说明，状态保持「待补正」不变
          </p>
          <div class="form-group">
            <label class="form-label">证据材料</label>
            <textarea v-model="statusForm.evidence" class="form-textarea" placeholder="请输入证据材料说明"></textarea>
          </div>
          <div v-if="statusAction === 'correct' || statusAction === 'return' || statusAction === 'continue'" class="form-group">
            <label class="form-label">异常/补正原因</label>
            <textarea v-model="statusForm.anomaly_reason" class="form-textarea" :placeholder="statusAction === 'return' ? '请输入退回补正原因' : '请输入异常/补正原因'"></textarea>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-default" @click="closeStatusModal">取消</button>
          <button class="btn btn-primary" @click="executeStatusChange" :disabled="statusLoading">
            {{ statusLoading ? '处理中...' : '确认' }}
          </button>
        </div>
      </div>
    </div>
  </div>
  <div v-else class="empty-state" style="padding-top: 100px;">
    加载中...
  </div>
</template>

<script setup lang="ts">
const { user } = useAuth()
const { get, put, post } = useApi()

const route = useRoute()
const orderId = computed(() => Number(route.params.id))

const order = ref<any>(null)
const auditLogs = ref<any[]>([])
const allowedActions = ref<string[]>([])

const showEditModal = ref(false)
const showStatusModal = ref(false)
const updating = ref(false)
const statusLoading = ref(false)
const statusAction = ref('')
const targetStatus = ref('')

const editForm = ref({
  title: '',
  client_name: '',
  ad_type: '',
  deadline: '',
  evidence: '',
  anomaly_reason: ''
})

const statusForm = ref({
  evidence: '',
  anomaly_reason: ''
})

const statusModalTitle = computed(() => {
  switch (statusAction.value) {
    case 'correct': return '发起补正'
    case 'process': return '办理'
    case 'return': return '退回补正'
    case 'archive': return '归档'
    case 'continue': return '继续补正'
    default: return '状态变更'
  }
})

const canEdit = computed(() => {
  if (user.value?.role === '素材审核登记员') {
    return order.value?.status === '复核中' || order.value?.status === '待补正'
  }
  return false
})

const canInitiateCorrection = computed(() => {
  return user.value?.role === '素材审核登记员' && order.value?.status === '复核中'
})

const canContinueCorrection = computed(() => {
  return user.value?.role === '素材审核登记员' && order.value?.status === '待补正'
})

const canProcess = computed(() => {
  return user.value?.role === '素材审核主管' && order.value?.status === '待补正'
})

const canReturnCorrection = computed(() => {
  return user.value?.role === '素材审核主管' && order.value?.status === '复核中'
})

const canArchive = computed(() => {
  return user.value?.role === '广告代理公司复核负责人' && order.value?.status === '复核中'
})

const hasNoActions = computed(() => {
  return !canEdit.value && !canInitiateCorrection.value && !canContinueCorrection.value && !canProcess.value && !canReturnCorrection.value && !canArchive.value
})

const formatDate = (dateStr: string) => {
  if (!dateStr) return '-'
  const d = new Date(dateStr)
  return d.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

const formatChangedFields = (fields: string) => {
  if (!fields) return ''
  const fieldMap: Record<string, string> = {
    status: '状态',
    evidence: '证据',
    anomaly_reason: '异常原因',
    title: '标题',
    client_name: '客户名称',
    ad_type: '广告类型',
    deadline: '截止时间'
  }
  return fields.split(',').map(f => fieldMap[f] || f).join('、')
}

const loadOrder = async () => {
  try {
    const data: any = await get(`/api/orders/${orderId.value}`)
    order.value = data
    loadPermissions()
  } catch (e: any) {
    console.error('加载审核单失败', e)
  }
}

const loadAuditLogs = async () => {
  try {
    const data: any = await get(`/api/orders/${orderId.value}/audit-logs`)
    auditLogs.value = data
  } catch (e) {
    console.error('加载审计日志失败', e)
  }
}

const loadPermissions = async () => {
  if (!order.value) return
  try {
    const data: any = await get('/api/permissions', {
      role: user.value?.role,
      status: order.value.status
    })
    allowedActions.value = data.allowed_actions || []
  } catch (e) {
    console.error('加载权限失败', e)
  }
}

const refreshData = () => {
  loadOrder()
  loadAuditLogs()
}

const updateOrder = async () => {
  if (!order.value) return

  updating.value = true
  try {
    const body: any = {
      title: editForm.value.title,
      client_name: editForm.value.client_name,
      ad_type: editForm.value.ad_type,
      deadline: new Date(editForm.value.deadline).toISOString(),
      evidence: editForm.value.evidence,
      anomaly_reason: editForm.value.anomaly_reason
    }
    
    await put(`/api/orders/${orderId.value}`, body, {
      operator: user.value?.name,
      role: user.value?.role
    })
    
    showEditModal.value = false
    refreshData()
  } catch (e: any) {
    alert(e.data?.detail || '更新失败')
  }
  updating.value = false
}

const openEditModal = () => {
  if (!order.value) return
  editForm.value = {
    title: order.value.title,
    client_name: order.value.client_name,
    ad_type: order.value.ad_type,
    deadline: new Date(order.value.deadline).toISOString().slice(0, 16),
    evidence: order.value.evidence || '',
    anomaly_reason: order.value.anomaly_reason || ''
  }
  showEditModal.value = true
}

const initiateCorrection = () => {
  statusAction.value = 'correct'
  targetStatus.value = '待补正'
  statusForm.value = { evidence: order.value?.evidence || '', anomaly_reason: '' }
  showStatusModal.value = true
}

const processOrder = () => {
  statusAction.value = 'process'
  targetStatus.value = '复核中'
  statusForm.value = { evidence: order.value?.evidence || '', anomaly_reason: '' }
  showStatusModal.value = true
}

const returnCorrection = () => {
  statusAction.value = 'return'
  targetStatus.value = '待补正'
  statusForm.value = { evidence: order.value?.evidence || '', anomaly_reason: '' }
  showStatusModal.value = true
}

const continueCorrection = () => {
  statusAction.value = 'continue'
  targetStatus.value = '待补正'
  statusForm.value = { evidence: order.value?.evidence || '', anomaly_reason: order.value?.anomaly_reason || '' }
  showStatusModal.value = true
}

const archiveOrder = () => {
  statusAction.value = 'archive'
  targetStatus.value = '办结'
  statusForm.value = { evidence: order.value?.evidence || '', anomaly_reason: '' }
  showStatusModal.value = true
}

const closeStatusModal = () => {
  showStatusModal.value = false
  statusAction.value = ''
  targetStatus.value = ''
}

const executeStatusChange = async () => {
  statusLoading.value = true
  try {
    if (statusAction.value === 'continue') {
      await post(`/api/orders/${orderId.value}/continue-correction`, {
        evidence: statusForm.value.evidence,
        anomaly_reason: statusForm.value.anomaly_reason,
        operator: user.value?.name,
        role: user.value?.role
      })
    } else {
      await post(`/api/orders/${orderId.value}/status`, {
        new_status: targetStatus.value,
        evidence: statusForm.value.evidence,
        anomaly_reason: statusForm.value.anomaly_reason,
        operator: user.value?.name,
        role: user.value?.role
      })
    }
    
    closeStatusModal()
    refreshData()
  } catch (e: any) {
    alert(e.data?.detail || '操作失败')
  }
  statusLoading.value = false
}

definePageMeta({
  layout: 'default',
  middleware: ['auth']
})

watch(() => route.params.id, () => {
  if (orderId.value) {
    refreshData()
  }
})

onMounted(() => {
  if (orderId.value) {
    refreshData()
  }
})
</script>
