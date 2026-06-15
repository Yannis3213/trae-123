<template>
  <div v-if="order">
    <div class="page-header">
      <div class="flex gap-10 items-center">
        <button class="btn" @click="goBack">← 返回</button>
        <h2 class="page-title">服务单详情 - {{ order.order_no }}</h2>
        <span class="status-tag" :class="'status-' + order.status">
          {{ getStatusLabel(order.status) }}
        </span>
        <span class="warning-tag" :class="'warning-' + warningLevel">
          {{ getWarningLabel(warningLevel) }}
        </span>
      </div>
      <div class="flex gap-10">
        <button class="btn" @click="refreshDetail">
          ↻ 刷新
        </button>
      </div>
    </div>
    
    <div class="detail-layout">
      <div class="detail-main">
        <div class="card">
          <h3 class="mb-20">连续办理进度</h3>
          <div class="node-steps">
            <div class="node-step" :class="{ active: order.status !== 'completed', done: order.status === 'completed' }">
              <div class="node-icon">1</div>
              <div class="node-label">投顾服务</div>
              <div class="node-status">
                <span v-if="order.status === 'completed'" class="text-success">已完成</span>
                <span v-else class="text-warning">进行中</span>
              </div>
            </div>
            <div class="node-line" :class="{ done: order.status === 'completed' && (order.service_node === 'followup' || order.service_node === 'archive') }"></div>
            <div class="node-step" :class="{ active: order.service_node === 'followup' && order.status === 'completed', done: order.followup_status === 'completed' || order.service_node === 'archive' }">
              <div class="node-icon">2</div>
              <div class="node-label">回访确认</div>
              <div class="node-status">
                <span v-if="order.followup_status === 'completed'" class="text-success">已完成</span>
                <span v-else-if="order.service_node === 'followup' && order.status === 'completed'" class="text-warning">进行中</span>
                <span v-else class="text-muted">待办理</span>
              </div>
            </div>
            <div class="node-line" :class="{ done: order.service_node === 'archive' && order.archive_status === 'completed' }"></div>
            <div class="node-step" :class="{ active: order.service_node === 'archive' && order.status === 'completed', done: order.archive_status === 'completed' }">
              <div class="node-icon">3</div>
              <div class="node-label">留痕归档</div>
              <div class="node-status">
                <span v-if="order.archive_status === 'completed'" class="text-success">已完成</span>
                <span v-else-if="order.service_node === 'archive' && order.status === 'completed'" class="text-warning">进行中</span>
                <span v-else class="text-muted">待办理</span>
              </div>
            </div>
          </div>
          
          <div v-if="order.status === 'completed' && order.current_handler && order.service_node !== 'advisory'" class="mt-20 node-handler-hint">
            <span class="text-primary">当前节点：{{ getNodeName(order.service_node) }}｜当前处理人：{{ order.current_handler }}</span>
          </div>
          
          <div v-if="order.status === 'completed'" class="mt-20">
            <div v-if="order.followup_time" class="info-item mt-10">
              <div class="info-label">回访确认时间</div>
              <div class="info-value">{{ formatDateTime(order.followup_time) }}</div>
            </div>
            <div v-if="order.followup_operator" class="info-item mt-10">
              <div class="info-label">回访操作人</div>
              <div class="info-value">{{ order.followup_operator }}</div>
            </div>
            <div v-if="order.followup_result" class="info-item mt-10">
              <div class="info-label">回访结果</div>
              <div class="info-value">{{ order.followup_result }}</div>
            </div>
            <div v-if="order.archive_time" class="info-item mt-10">
              <div class="info-label">留痕归档时间</div>
              <div class="info-value">{{ formatDateTime(order.archive_time) }}</div>
            </div>
            <div v-if="order.archive_operator" class="info-item mt-10">
              <div class="info-label">归档操作人</div>
              <div class="info-value">{{ order.archive_operator }}</div>
            </div>
            <div v-if="order.archive_remark" class="info-item mt-10">
              <div class="info-label">归档备注</div>
              <div class="info-value">{{ order.archive_remark }}</div>
            </div>
          </div>
        </div>
        
        <div class="card">
          <div class="flex-between mb-20">
            <h3>基本信息</h3>
            <span class="text-muted">版本号：v{{ order.version }}</span>
          </div>
          
          <div class="info-grid">
            <div class="info-item">
              <div class="info-label">客户姓名</div>
              <div class="info-value">{{ order.customer_name }}</div>
            </div>
            <div class="info-item">
              <div class="info-label">客户账号</div>
              <div class="info-value">{{ order.customer_account }}</div>
            </div>
            <div class="info-item">
              <div class="info-label">产品名称</div>
              <div class="info-value">{{ order.product_name }}</div>
            </div>
            <div class="info-item">
              <div class="info-label">服务类型</div>
              <div class="info-value">{{ order.service_type }}</div>
            </div>
            <div class="info-item">
              <div class="info-label">到期日期</div>
              <div class="info-value" :class="{ 'text-danger': order.is_overdue }">
                {{ formatDate(order.due_date) }}
                <span v-if="order.is_overdue" class="text-danger">(已逾期)</span>
              </div>
            </div>
            <div class="info-item">
              <div class="info-label">材料状态</div>
              <div class="info-value">
                <span v-if="order.has_required_evidence" class="text-success">已齐全</span>
                <span v-else class="text-danger">待补正</span>
              </div>
            </div>
          </div>
          
          <div class="info-item mt-20">
            <div class="info-label">备注</div>
            <div class="info-value">{{ order.remark || '-' }}</div>
          </div>
        </div>
        
        <div class="card">
          <h3 class="mb-20">处理人员</h3>
          <div class="info-grid">
            <div class="info-item">
              <div class="info-label">理财顾问</div>
              <div class="info-value">{{ order.advisor || '-' }}</div>
            </div>
            <div class="info-item">
              <div class="info-label">合规专员</div>
              <div class="info-value">{{ order.compliance || '-' }}</div>
            </div>
            <div class="info-item">
              <div class="info-label">营业部经理</div>
              <div class="info-value">{{ order.manager || '-' }}</div>
            </div>
            <div class="info-item">
              <div class="info-label">当前处理人</div>
              <div class="info-value text-primary">{{ order.current_handler || '待分配' }}</div>
            </div>
          </div>
        </div>
        
        <div class="card">
          <h3 class="mb-20">附件材料</h3>
          <div v-if="attachments.length === 0" class="empty">暂无附件</div>
          <div v-else class="attachment-list">
            <div v-for="file in attachments" :key="file.id" class="attachment-item">
            <span class="attachment-icon">📄</span>
            <span class="attachment-name">{{ file.file_name }}</span>
            <span class="attachment-type">{{ formatFileSize(file.file_size) }}</span>
            <span v-if="file.is_evidence" class="badge text-success">证据材料</span>
            <span class="attachment-uploader">{{ file.uploaded_by }}</span>
            </div>
          </div>
        </div>
        
        <div class="tabs">
          <div 
            class="tab-item" 
            :class="{ active: activeTab === 'records' }"
            @click="activeTab = 'records'"
          >
            处理记录
          </div>
          <div 
            class="tab-item" 
            :class="{ active: activeTab === 'audit' }"
            @click="activeTab = 'audit'"
          >
            审计备注
          </div>
          <div 
            class="tab-item" 
            :class="{ active: activeTab === 'exceptions' }"
            @click="activeTab = 'exceptions'"
          >
            异常原因
            <span v-if="unresolvedExceptionCount > 0" class="text-danger"> ({{ unresolvedExceptionCount }})</span>
          </div>
        </div>
        
        <div v-show="activeTab === 'records'" class="card">
          <h3 class="mb-20">处理记录</h3>
          <div v-if="processRecords.length === 0" class="empty">暂无处理记录</div>
          <div v-else class="timeline">
            <div v-for="record in processRecords" :key="record.id" class="timeline-item">
              <div class="timeline-title">
                {{ record.action }}
                <span v-if="record.is_return" class="text-danger">（退回）</span>
                <span v-if="record.is_supplement" class="text-warning">（补正）</span>
              </div>
              <div class="timeline-time">
                {{ formatDateTime(record.created_at) }}
                <span class="text-muted"> | {{ record.operator }} ({{ getRoleLabel(record.operator_role) }})</span>
              </div>
              <div v-if="record.remark" class="timeline-content">{{ record.remark }}</div>
            </div>
          </div>
        </div>
        
        <div v-show="activeTab === 'audit'" class="card">
          <h3 class="mb-20">审计备注</h3>
          <div v-if="auditNotes.length === 0" class="empty">暂无审计记录</div>
          <div v-else class="audit-list">
            <div v-for="note in auditNotes" :key="note.id" class="audit-item">
              <div class="audit-header">
                <span class="audit-type">{{ note.exception_type }}</span>
                <span class="audit-time">{{ formatDateTime(note.created_at) }}</span>
              </div>
              <div class="audit-content">{{ note.content }}</div>
              <div class="audit-footer">
                <span>操作人：{{ note.operator || '系统' }}</span>
                <span>版本：v{{ note.version }}</span>
              </div>
            </div>
          </div>
        </div>
        
        <div v-show="activeTab === 'exceptions'" class="card">
          <h3 class="mb-20">异常原因</h3>
          <div v-if="exceptionReasons.length === 0" class="empty">暂无异常记录</div>
          <div v-else class="exception-list">
            <div v-for="exc in exceptionReasons" :key="exc.id" class="exception-item" :class="{ resolved: exc.is_resolved }">
              <div class="exception-header">
                <span class="exception-type">{{ getExceptionTypeLabel(exc.reason_type) }}</span>
                <span v-if="exc.is_resolved" class="text-success">已解决</span>
                <span v-else class="text-danger">未解决</span>
              </div>
              <div class="exception-reason">{{ exc.reason }}</div>
              <div class="exception-footer">
                <span>报告人：{{ exc.reported_by }}</span>
                <span>{{ formatDateTime(exc.created_at) }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
      
      <div class="detail-sidebar">
        <div class="card">
          <h3 class="mb-20">办理操作</h3>
          
          <div v-if="order.status !== 'completed' && !canProcess" class="alert alert-warning">
            您不是当前单据的处理人或无权操作此单据。
          </div>
          
          <template v-if="order.status !== 'completed' && canProcess">
            <div v-if="authStore.userRole === 'advisor' && order.status === 'pending_supplement'">
              <div class="form-item">
                <label class="form-label">操作</label>
                <select v-model="selectedAction" class="form-select">
                  <option value="">请选择操作</option>
                  <option value="supplement_evidence">补正材料（标记证据齐全）</option>
                  <option value="submit_review">提交复核</option>
                </select>
              </div>
              
              <div v-if="selectedAction === 'submit_review' && !order.has_required_evidence" class="alert alert-danger">
                缺少必填证据材料，无法提交复核，请先补正材料。
              </div>
            </div>
            
            <div v-else-if="authStore.userRole === 'compliance' && order.status === 'under_review'">
              <div class="form-item">
                <label class="form-label">操作</label>
                <select v-model="selectedAction" class="form-select">
                  <option value="">请选择操作</option>
                  <option value="compliance_pass">合规通过（提交经理复核）</option>
                  <option value="return_supplement">退回补正</option>
                </select>
              </div>
            </div>
            
            <div v-else-if="authStore.userRole === 'manager' && order.status === 'under_review'">
              <div v-if="!order.compliance" class="alert alert-warning">
                该单据尚未经过合规审查，无法直接办结。
              </div>
              <template v-else>
                <div class="form-item">
                  <label class="form-label">操作</label>
                  <select v-model="selectedAction" class="form-select">
                    <option value="">请选择操作</option>
                    <option value="manager_pass">经理办结</option>
                    <option value="manager_return">退回合规重审</option>
                  </select>
                </div>
              </template>
            </div>
            
            <div v-if="selectedAction" class="form-item mt-20">
              <label class="form-label">备注说明</label>
              <textarea v-model="actionRemark" class="form-input" rows="3" placeholder="请输入备注信息"></textarea>
            </div>
            
            <div v-if="selectedAction && order.status === 'pending_supplement'" class="form-item">
              <label class="form-label">
                <input type="checkbox" v-model="hasEvidence" />
                确认材料已齐全
              </label>
            </div>
            
            <button 
              v-if="selectedAction"
              class="btn btn-primary w-full mt-20" 
              @click="handleProcess"
              :disabled="processing || !canSubmit"
            >
              {{ processing ? '处理中...' : getActionLabel(selectedAction) }}
            </button>
            
            <div v-if="errorMsg" class="alert alert-danger mt-20">
              {{ errorMsg }}
            </div>
          </template>
          
          <template v-if="order.status === 'completed'">
            <div v-if="!canProcessNode" class="alert alert-warning">
              {{ getNodeAccessHint() }}
            </div>
            
            <template v-else>
              <div v-if="!order.followup_status || order.followup_status !== 'completed'">
                <h4 class="mb-10">回访确认</h4>
                <div class="form-item">
                  <label class="form-label">回访结果</label>
                  <select v-model="nodeForm.followup_result" class="form-select">
                    <option value="completed">回访完成（已确认）</option>
                  </select>
                </div>
                <div class="form-item">
                  <label class="form-label">回访备注</label>
                  <textarea v-model="nodeForm.followup_remark" class="form-input" rows="3" placeholder="请输入回访详情，如：客户对服务满意、确认了解产品风险等"></textarea>
                </div>
                <button 
                  class="btn btn-primary w-full mt-10" 
                  @click="handleNodeProcess('followup')"
                  :disabled="processingNode || !nodeForm.followup_result"
                >
                  {{ processingNode ? '提交中...' : '确认回访并交接给合规专员' }}
                </button>
              </div>
              
              <div v-if="order.followup_status === 'completed' && (!order.archive_status || order.archive_status !== 'completed')" class="mt-20">
                <h4 class="mb-10">留痕归档</h4>
                <template>
                  <div class="form-item">
                    <label class="form-label">归档状态</label>
                    <select v-model="nodeForm.archive_result" class="form-select">
                      <option value="completed">归档完成</option>
                    </select>
                  </div>
                  <div class="form-item">
                    <label class="form-label">归档备注</label>
                    <textarea v-model="nodeForm.archive_remark" class="form-input" rows="3" placeholder="请输入归档详情，如：档案编号、存放位置等"></textarea>
                  </div>
                  <button 
                    class="btn btn-primary w-full mt-10" 
                    @click="handleNodeProcess('archive')"
                    :disabled="processingNode || !nodeForm.archive_result"
                  >
                    {{ processingNode ? '提交中...' : '确认归档并完成办理闭环' }}
                  </button>
                </template>
              </div>
              
              <div v-if="order.followup_status === 'completed' && order.archive_status === 'completed'" class="alert alert-success">
                全部节点已完成，服务单已办结归档。
              </div>
            </template>
            
            <div v-if="nodeErrorMsg" class="alert alert-danger mt-20">
              {{ nodeErrorMsg }}
            </div>
          </template>
        </div>
        
        <div class="card">
          <h3 class="mb-20">补正动作</h3>
          <div class="supplement-actions">
            <div 
              v-for="action in supplementActions" 
              :key="action.key"
              class="supplement-item"
              :class="{ active: action.active }"
            >
              <div class="supplement-title">{{ action.title }}</div>
              <div class="supplement-desc">{{ action.desc }}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
  
  <div v-else class="loading">
    加载中...
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '~/stores/auth'
import { apiGet, apiPost } from '~/composables/useApi'
import dayjs from 'dayjs'

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()

const order = ref<any>(null)
const attachments = ref<any[]>([])
const processRecords = ref<any[]>([])
const auditNotes = ref<any[]>([])
const exceptionReasons = ref<any[]>([])
const warningLevel = ref('normal')
const activeTab = ref('records')
const selectedAction = ref('')
const actionRemark = ref('')
const hasEvidence = ref(false)
const processing = ref(false)
const errorMsg = ref('')
const processingNode = ref(false)
const nodeErrorMsg = ref('')
const nodeForm = ref({
  followup_result: 'completed',
  followup_remark: '',
  archive_result: 'completed',
  archive_remark: ''
})

const orderId = computed(() => parseInt(route.params.id as string))

const canProcess = computed(() => {
  if (!order.value) return false
  if (order.value.status === 'completed') return false
  
  const role = authStore.userRole
  const username = authStore.user?.username
  
  if (role === 'advisor') {
    return order.value.status === 'pending_supplement' && order.value.advisor === username
  }
  if (role === 'compliance') {
    if (order.value.status !== 'under_review') return false
    if (order.value.compliance && order.value.compliance !== username) return false
    return true
  }
  if (role === 'manager') {
    if (order.value.status !== 'under_review') return false
    if (order.value.manager && order.value.manager !== username) return false
    return true
  }
  
  return false
})

const canSubmit = computed(() => {
  if (!selectedAction.value) return false
  
  if (selectedAction.value === 'submit_review' && !order.value?.has_required_evidence && !hasEvidence.value) {
    return false
  }
  
  return true
})

const unresolvedExceptionCount = computed(() => {
  return exceptionReasons.value.filter(e => !e.is_resolved).length
})

const supplementActions = computed(() => {
  const actions = [
    { key: 'evidence', title: '上传证据材料', desc: '风险测评书、身份证明等', active: order.value?.has_required_evidence },
    { key: 'agreement', title: '签署服务协议', desc: '投顾服务协议签署', active: false },
    { key: 'asset', title: '资产证明文件', desc: '客户资产证明材料', active: false },
  ]
  return actions
})

const canProcessNode = computed(() => {
  if (!order.value || order.value.status !== 'completed') return false
  
  const role = authStore.userRole
  const username = authStore.user?.username
  
  const followupDone = order.value.followup_status === 'completed'
  const archiveDone = order.value.archive_status === 'completed'
  
  if (followupDone && archiveDone) return false
  
  if (role === 'advisor' && !followupDone) {
    if (order.value.service_node && order.value.service_node !== 'followup') return false
    if (order.value.current_handler && order.value.current_handler !== username) return false
    return true
  }
  
  if (role === 'compliance' && followupDone && !archiveDone) {
    if (order.value.service_node && order.value.service_node !== 'archive') return false
    if (order.value.current_handler && order.value.current_handler !== username) return false
    return true
  }
  
  return false
})

function getNodeAccessHint() {
  if (!order.value) return ''
  if (order.value.status !== 'completed') return ''
  
  const role = authStore.userRole
  const username = authStore.user?.username
  const followupDone = order.value.followup_status === 'completed'
  const archiveDone = order.value.archive_status === 'completed'
  
  if (followupDone && archiveDone) {
    return '全部节点已完成，服务单已办结归档。'
  }
  
  if (order.value.current_handler && order.value.current_handler !== username) {
    if (!followupDone) {
      return '当前节点（回访确认）的处理人是 ' + order.value.current_handler + '，请由该理财顾问进行操作。'
    } else {
      return '当前节点（留痕归档）的处理人是 ' + order.value.current_handler + '，请由该合规专员进行操作。'
    }
  }
  
  if (order.value.service_node === 'followup' && !followupDone) {
    if (role !== 'advisor') {
      return '当前处于回访确认节点，请切换到理财顾问角色（' + (order.value.advisor || '对应顾问') + '）进行操作。'
    }
  }
  
  if (order.value.service_node === 'archive' && followupDone && !archiveDone) {
    if (role !== 'compliance') {
      return '当前处于留痕归档节点，请切换到合规专员角色（' + (order.value.compliance || '对应专员') + '）进行操作。'
    }
  }
  
  if (!followupDone) {
    if (role === 'advisor') {
      if (order.value.service_node && order.value.service_node !== 'followup') {
        return '服务节点不匹配，当前节点不是回访确认。'
      }
    }
    if (role === 'compliance') return '请先由理财顾问完成回访确认后，再进行归档操作。'
    if (role === 'manager') return '经理角色无需参与节点办理操作。'
  }
  
  if (role === 'manager') return '经理角色无需参与节点办理操作。'
  
  return '您无权操作此服务单的节点办理。'
}

onMounted(() => {
  loadDetail()
})

async function loadDetail() {
  try {
    const data: any = await apiGet(`/orders/${orderId.value}`)
    order.value = data.order
    attachments.value = data.attachments
    processRecords.value = data.process_records
    auditNotes.value = data.audit_notes
    exceptionReasons.value = data.exception_reasons
    warningLevel.value = data.warning_level
    hasEvidence.value = data.order.has_required_evidence
  } catch (error) {
    console.error('加载详情失败', error)
  }
}

function refreshDetail() {
  errorMsg.value = ''
  loadDetail()
}

function goBack() {
  router.push('/orders')
}

async function handleProcess() {
  if (!selectedAction.value) return
  
  processing.value = true
  errorMsg.value = ''
  
  try {
    const body: any = {
      order_id: orderId.value,
      version: order.value.version,
      action: selectedAction.value,
      remark: actionRemark.value
    }
    
    if (hasEvidence.value !== order.value?.has_required_evidence) {
      body.has_evidence = hasEvidence.value
    }
    
    await apiPost('/orders/process', body)
    
    alert('操作成功')
    selectedAction.value = ''
    actionRemark.value = ''
    loadDetail()
  } catch (error: any) {
    errorMsg.value = error.data?.message || error.data?.error || '操作失败'
  } finally {
    processing.value = false
  }
}

async function handleNodeProcess(node: string) {
  processingNode.value = true
  nodeErrorMsg.value = ''
  
  try {
    const body: any = {
      order_id: orderId.value,
      node: node,
      version: order.value.version
    }
    
    if (node === 'followup') {
      body.result = nodeForm.value.followup_result
      body.remark = nodeForm.value.followup_remark
    } else if (node === 'archive') {
      body.result = nodeForm.value.archive_result
      body.remark = nodeForm.value.archive_remark
    }
    
    await apiPost('/orders/node', body)
    
    alert('操作成功')
    nodeForm.value.followup_result = ''
    nodeForm.value.followup_remark = ''
    nodeForm.value.archive_result = ''
    nodeForm.value.archive_remark = ''
    loadDetail()
  } catch (error: any) {
    nodeErrorMsg.value = error.data?.message || error.data?.error || '操作失败'
  } finally {
    processingNode.value = false
  }
}

function getNodeName(node: string) {
  const map: Record<string, string> = {
    'followup': '回访确认',
    'archive': '留痕归档',
    'advisory': '投顾服务'
  }
  return map[node] || node || '投顾服务'
}

function getStatusLabel(status: string) {
  const map: Record<string, string> = {
    pending_supplement: '待补正',
    under_review: '复核中',
    completed: '办结'
  }
  return map[status] || status
}

function getWarningLabel(level: string) {
  const map: Record<string, string> = {
    normal: '正常',
    approaching: '临期',
    overdue: '逾期'
  }
  return map[level] || level
}

function getRoleLabel(role: string) {
  const map: Record<string, string> = {
    advisor: '理财顾问',
    compliance: '合规专员',
    manager: '营业部经理'
  }
  return map[role] || role
}

function getExceptionTypeLabel(type: string) {
  const map: Record<string, string> = {
    missing_evidence: '缺少材料',
    overdue: '逾期',
    return_supplement: '退回补正',
    manager_return: '经理退回',
    version_conflict: '版本冲突',
    status_conflict: '状态冲突',
    unauthorized: '越权操作',
    handler_conflict: '处理人冲突'
  }
  return map[type] || type
}

function getActionLabel(action: string) {
  const map: Record<string, string> = {
    submit_review: '提交复核',
    return_supplement: '退回补正',
    compliance_pass: '合规通过',
    compliance_return: '退回补正',
    manager_pass: '经理办结',
    manager_return: '退回合规重审',
    supplement_evidence: '补正材料'
  }
  return map[action] || action
}

function formatDate(date: string) {
  return dayjs(date).format('YYYY-MM-DD')
}

function formatDateTime(date: string) {
  return dayjs(date).format('YYYY-MM-DD HH:mm:ss')
}

function formatFileSize(size: number) {
  if (size < 1024) return size + ' B'
  if (size < 1024 * 1024) return (size / 1024).toFixed(1) + ' KB'
  return (size / (1024 * 1024)).toFixed(1) + ' MB'
}
</script>

<style scoped>
.detail-layout {
  display: grid;
  grid-template-columns: 1fr 320px;
  gap: 20px;
}

.detail-main {
  min-width: 0;
}

.detail-sidebar {
  position: sticky;
  top: 80px;
  align-self: flex-start;
}

.info-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 16px;
}

.info-item {
  margin-bottom: 0;
}

.info-label {
  font-size: 13px;
  color: #909399;
  margin-bottom: 4px;
}

.info-value {
  font-size: 14px;
  color: #303133;
  font-weight: 500;
}

.attachment-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.attachment-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  background: #f5f7fa;
  border-radius: 6px;
  font-size: 13px;
}

.attachment-icon {
  font-size: 18px;
}

.attachment-name {
  flex: 1;
  color: #606266;
}

.attachment-type {
  color: #909399;
  font-size: 12px;
}

.attachment-uploader {
  color: #c0c4cc;
  font-size: 12px;
}

.audit-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.audit-item {
  padding: 12px 16px;
  background: #f5f7fa;
  border-radius: 6px;
  border-left: 3px solid #e4e7ed;
}

.audit-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.audit-type {
  font-weight: 600;
  color: #606266;
  font-size: 13px;
}

.audit-time {
  font-size: 12px;
  color: #909399;
}

.audit-content {
  font-size: 13px;
  color: #303133;
  margin-bottom: 8px;
}

.audit-footer {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: #909399;
}

.exception-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.exception-item {
  padding: 12px 16px;
  background: #fef0f0;
  border: 1px solid #fde2e2;
  border-radius: 6px;
}

.exception-item.resolved {
  background: #f0f9eb;
  border-color: #e1f3d8;
}

.exception-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.exception-type {
  font-weight: 600;
  color: #f56c6c;
  font-size: 13px;
}

.exception-item.resolved .exception-type {
  color: #67c23a;
}

.exception-reason {
  font-size: 13px;
  color: #606266;
  margin-bottom: 8px;
}

.exception-footer {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: #909399;
}

.supplement-actions {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.supplement-item {
  padding: 12px;
  border: 1px solid #ebeef5;
  border-radius: 6px;
  transition: all 0.3s;
}

.supplement-item.active {
  border-color: #67c23a;
  background: #f0f9eb;
}

.supplement-title {
  font-size: 13px;
  font-weight: 500;
  color: #303133;
  margin-bottom: 4px;
}

.supplement-desc {
  font-size: 12px;
  color: #909399;
}

.loading {
  text-align: center;
  padding: 60px;
  color: #909399;
}

.empty {
  text-align: center;
  padding: 30px;
  color: #c0c4cc;
  font-size: 13px;
}
</style>
