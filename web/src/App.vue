<script setup lang="ts">
import { ref, computed, watch, onMounted, reactive } from 'vue'
import { api } from './api'
import type { User, GridEvent, AuditLog, EventStatus, Role, BatchResult } from './types'
import { ROLE_LABEL, STATUS_LABEL, STATUS_COLOR, PRIORITY_LABEL, PRIORITY_COLOR } from './types'
import dayjs from 'dayjs'

const currentUser = ref<User | null>(null)
const userList = ref<User[]>([])
const eventList = ref<GridEvent[]>([])
const totalCount = ref(0)
const statusStats = ref<Record<string, number>>({ total: 0, pending_receipt: 0, abnormal_return: 0, receipt_completed: 0 })

const activeTab = ref<EventStatus>('pending_receipt')
const selectedIds = ref<string[]>([])
const selectedEvent = ref<GridEvent | null>(null)
const auditLogs = ref<AuditLog[]>([])

const keyword = ref('')
const priorityFilter = ref('')
const overdueOnly = ref(false)
const loading = ref(false)

const toasts = ref<{ id: number; type: 'success' | 'error' | 'warning' | 'info'; msg: string }[]>([])
let toastId = 0

const batchModal = ref(false)
const batchAction = ref<'sign' | 'return' | 'complete'>('sign')
const batchResult = ref<{ results: BatchResult[]; summary: string; allSuccess: boolean } | null>(null)
const batchForm = reactive({
  result: '',
  returnReason: '',
  auditRemark: ''
})

const processModal = ref(false)
const processAction = ref<'sign' | 'return' | 'complete' | 'dispatch'>('complete')
const processForm = reactive({
  result: '',
  returnReason: '',
  auditRemark: '',
  targetUserId: ''
})

const tabs: { key: EventStatus; label: string }[] = [
  { key: 'pending_receipt', label: '待签收' },
  { key: 'abnormal_return', label: '异常回传' },
  { key: 'receipt_completed', label: '签收完成' }
]

function showToast(type: 'success' | 'error' | 'warning' | 'info', msg: string) {
  const id = ++toastId
  toasts.value.push({ id, type, msg })
  setTimeout(() => {
    toasts.value = toasts.value.filter(t => t.id !== id)
  }, 3000)
}

function parseTags(raw: string): string[] {
  try { return JSON.parse(raw) as string[] } catch { return [] }
}

function parseAttach(raw: string): any[] {
  try { return JSON.parse(raw) as any[] } catch { return [] }
}

async function loadUsers() {
  try {
    const r = await api.getUsers()
    userList.value = r.data
  } catch (e: any) {
    showToast('error', e.message || '加载用户列表失败')
  }
}

async function loadEvents() {
  if (!currentUser.value) return
  loading.value = true
  try {
    const r = await api.getEvents({
      role: currentUser.value.role,
      userId: currentUser.value.id,
      status: activeTab.value,
      keyword: keyword.value || undefined,
      priority: priorityFilter.value || undefined,
      overdue: overdueOnly.value ? '1' : undefined
    })
    eventList.value = r.data.list
    totalCount.value = r.data.total
    statusStats.value = r.data.stats
    selectedIds.value = selectedIds.value.filter(id => eventList.value.some(e => e.id === id))
    if (selectedEvent.value) {
      const still = eventList.value.find(e => e.id === selectedEvent.value!.id)
      if (!still) {
        selectedEvent.value = null
        auditLogs.value = []
      }
    }
  } catch (e: any) {
    showToast('error', e.message || '加载事件列表失败')
  } finally {
    loading.value = false
  }
}

async function loadDetail(id: string) {
  try {
    const r = await api.getEventDetail(id)
    selectedEvent.value = r.data.event
    auditLogs.value = r.data.audits
  } catch (e: any) {
    showToast('error', e.message || '加载详情失败')
  }
}

function switchRole(userId: string) {
  const u = userList.value.find(x => x.id === userId)
  if (u) {
    currentUser.value = u
    selectedEvent.value = null
    auditLogs.value = []
    selectedIds.value = []
    activeTab.value = 'pending_receipt'
    showToast('info', `已切换为【${ROLE_LABEL[u.role]}】${u.name}`)
    loadEvents()
  }
}

async function login(username: string) {
  try {
    const r = await api.login(username)
    currentUser.value = r.data
    showToast('success', `登录成功，欢迎 ${ROLE_LABEL[r.data.role]} ${r.data.name}`)
    loadEvents()
  } catch (e: any) {
    showToast('error', e.message || '登录失败')
  }
}

function toggleSelect(id: string) {
  const idx = selectedIds.value.indexOf(id)
  if (idx >= 0) selectedIds.value.splice(idx, 1)
  else selectedIds.value.push(id)
}

function toggleSelectAll() {
  if (selectedIds.value.length === eventList.value.length && eventList.value.length > 0) {
    selectedIds.value = []
  } else {
    selectedIds.value = eventList.value.map(e => e.id)
  }
}

const allSelected = computed(() => eventList.value.length > 0 && selectedIds.value.length === eventList.value.length)
const overdueCountInBatch = computed(() =>
  selectedIds.value.filter(id => {
    const ev = eventList.value.find(e => e.id === id)
    return ev && ev.is_overdue
  }).length
)

function openBatch(action: 'sign' | 'return' | 'complete') {
  if (selectedIds.value.length === 0) {
    showToast('warning', '请先在列表中勾选事件单')
    return
  }
  batchAction.value = action
  batchResult.value = null
  batchForm.result = ''
  batchForm.returnReason = ''
  batchForm.auditRemark = ''
  batchModal.value = true
}

async function executeBatch() {
  if (batchAction.value === 'return' && !batchForm.returnReason.trim()) {
    showToast('warning', '批量异常回传需填写退回原因')
    return
  }
  if (batchAction.value === 'complete' && !batchForm.result.trim()) {
    showToast('warning', '批量补正提交需填写处置结果')
    return
  }
  if (!currentUser.value) return
  try {
    const r = await api.batchProcess({
      eventIds: [...selectedIds.value],
      operatorId: currentUser.value.id,
      action: batchAction.value,
      result: batchForm.result || undefined,
      returnReason: batchForm.returnReason || undefined,
      auditRemark: batchForm.auditRemark || undefined
    })
    batchResult.value = r.data
    if (r.data.allSuccess) showToast('success', r.data.summary)
    else showToast('warning', r.data.summary + '，请查看下方明细')
    loadEvents()
  } catch (e: any) {
    showToast('error', e.message || '批量操作失败')
  }
}

function openProcess(action: 'sign' | 'return' | 'complete' | 'dispatch') {
  if (!selectedEvent.value) return
  processAction.value = action
  processForm.result = selectedEvent.value.result || ''
  processForm.returnReason = ''
  processForm.auditRemark = ''
  processForm.targetUserId = ''
  processModal.value = true
}

async function executeProcess() {
  if (!selectedEvent.value || !currentUser.value) return
  if (processAction.value === 'return' && !processForm.returnReason.trim()) {
    showToast('warning', '请填写退回原因')
    return
  }
  if (processAction.value === 'complete' && !processForm.result.trim()) {
    showToast('warning', '请填写处置结果')
    return
  }
  if (processAction.value === 'dispatch' && !processForm.targetUserId) {
    showToast('warning', '请选择目标处理人')
    return
  }
  try {
    const r = await api.processEvent({
      eventId: selectedEvent.value.id,
      operatorId: currentUser.value.id,
      action: processAction.value,
      result: processForm.result || undefined,
      returnReason: processForm.returnReason || undefined,
      auditRemark: processForm.auditRemark || undefined,
      targetUserId: processForm.targetUserId || undefined
    })
    showToast('success', r.message)
    processModal.value = false
    loadEvents()
    loadDetail(selectedEvent.value.id)
  } catch (e: any) {
    showToast('error', e.message || '操作失败')
  }
}

function isOverdue(ev: GridEvent): boolean {
  return ev.is_overdue || dayjs(ev.deadline).isBefore(dayjs())
}

function formatDate(d: string): string {
  return dayjs(d).format('MM-DD HH:mm')
}

function roleUsersByRole(role: Role): User[] {
  return userList.value.filter(u => u.role === role)
}

watch([keyword, priorityFilter, overdueOnly, activeTab], () => {
  loadEvents()
})

onMounted(async () => {
  await loadUsers()
  if (userList.value.length > 0) {
    currentUser.value = userList.value[2] || userList.value[0]
    showToast('info', `当前身份：${ROLE_LABEL[currentUser.value.role]} ${currentUser.value.name}，可在右上角切换`)
    loadEvents()
  }
})
</script>

<template>
  <div v-if="!currentUser" class="login-screen">
    <div class="login-card">
      <h2>街道办事处</h2>
      <div class="sub">月底集中处理网格事件单系统 · 登录</div>
      <div class="form-group">
        <label>演示账号登录</label>
        <select class="form-input" @change="e => login((e.target as HTMLSelectElement).value)">
          <option value="">选择身份登录...</option>
          <option v-for="u in userList" :key="u.id" :value="u.username">
            {{ ROLE_LABEL[u.role] }} · {{ u.name }}（{{ u.department }}）
          </option>
        </select>
      </div>
      <div class="demo-tip">
        <h4>📋 演示账号说明（直接点击即可登录）</h4>
        <ul>
          <li v-for="u in userList" :key="u.id">
            <span class="demo-role">{{ ROLE_LABEL[u.role] }} · {{ u.name }}</span>
            <span class="demo-user" @click="login(u.username)">{{ u.username }}</span>
          </li>
        </ul>
      </div>
    </div>
  </div>

  <div v-else class="app-container">
    <header class="app-header">
      <h1>
        <span class="header-icon">🏢</span>
        街道办事处 · 月底集中处理网格事件单
      </h1>
      <div class="user-bar">
        <div class="role-switcher">
          <label>切换身份：</label>
          <select :value="currentUser.id" @change="e => switchRole((e.target as HTMLSelectElement).value)">
            <option v-for="u in userList" :key="u.id" :value="u.id">
              {{ ROLE_LABEL[u.role] }} · {{ u.name }}
            </option>
          </select>
        </div>
        <div class="user-info">
          <span class="user-avatar">{{ currentUser.name.slice(-1) }}</span>
          <span>
            <b>{{ currentUser.name }}</b>
            <span style="opacity:.8; margin-left:6px;">{{ ROLE_LABEL[currentUser.role] }}</span>
          </span>
        </div>
      </div>
    </header>

    <main class="app-main">
      <div class="stats-bar">
        <div class="stat-card">
          <div class="stat-label">队列总数</div>
          <div class="stat-value">{{ statusStats.total }}</div>
          <div class="stat-sub">{{ currentUser.department }} 当前视图</div>
        </div>
        <div class="stat-card warning" @click="activeTab = 'pending_receipt'" style="cursor:pointer;">
          <div class="stat-label">待签收</div>
          <div class="stat-value">{{ statusStats.pending_receipt || 0 }}</div>
          <div class="stat-sub">需在月底前完成</div>
        </div>
        <div class="stat-card danger" @click="activeTab = 'abnormal_return'" style="cursor:pointer;">
          <div class="stat-label">异常回传</div>
          <div class="stat-value">{{ statusStats.abnormal_return || 0 }}</div>
          <div class="stat-sub">需补正后重新提交</div>
        </div>
        <div class="stat-card success" @click="activeTab = 'receipt_completed'" style="cursor:pointer;">
          <div class="stat-label">签收完成</div>
          <div class="stat-value">{{ statusStats.receipt_completed || 0 }}</div>
          <div class="stat-sub">本月已闭环事件</div>
        </div>
      </div>

      <div class="tabs-bar">
        <div
          v-for="tab in tabs"
          :key="tab.key"
          :class="['tab-item', { active: activeTab === tab.key }]"
          @click="activeTab = tab.key"
        >
          {{ tab.label }}
          <span class="tab-count">{{ statusStats[tab.key] || 0 }}</span>
        </div>
      </div>

      <div class="workbench">
        <div class="list-panel">
          <div class="toolbar">
            <div class="search-input">
              <span class="search-icon">🔍</span>
              <input v-model="keyword" placeholder="搜索标题/编号/位置/责任人..." />
            </div>
            <select v-model="priorityFilter" class="filter-select">
              <option value="">全部优先级</option>
              <option value="high">高优先级</option>
              <option value="medium">中优先级</option>
              <option value="low">低优先级</option>
            </select>
            <label class="filter-checkbox" style="border-color:#fecaca; color:#991b1b;">
              <input type="checkbox" v-model="overdueOnly" />
              仅显示逾期
            </label>
            <div style="flex:1;"></div>
          </div>

          <div v-if="selectedIds.length > 0" class="batch-area">
            <span>已勾选 <strong>{{ selectedIds.length }}</strong> 条</span>
            <span v-if="overdueCountInBatch > 0" style="color:#991b1b;">
              （含 {{ overdueCountInBatch }} 条逾期单，批量签收将被拦截）
            </span>
            <div style="flex:1;"></div>
            <button class="btn btn-sm btn-success" @click="openBatch('sign')">批量签收</button>
            <button class="btn btn-sm btn-danger" @click="openBatch('return')">批量退回</button>
            <button v-if="currentUser.role !== 'leader'" class="btn btn-sm btn-primary" @click="openBatch('complete')">批量补正提交</button>
            <button class="btn btn-sm btn-default" @click="selectedIds = []">清空</button>
          </div>

          <div class="event-list">
            <div class="list-header">
              <div class="checkbox-col">
                <input type="checkbox" :checked="allSelected" @change="toggleSelectAll" />
              </div>
              <div>单据编号</div>
              <div>网格事件</div>
              <div>优先级</div>
              <div>责任人</div>
              <div>当前处理人</div>
              <div>截止时间</div>
              <div>状态</div>
            </div>
            <template v-if="eventList.length > 0">
              <div
                v-for="ev in eventList"
                :key="ev.id"
                :class="['list-row', { selected: selectedIds.includes(ev.id), overdue: isOverdue(ev) }]"
                @click="loadDetail(ev.id)"
              >
                <div class="checkbox-col" @click.stop>
                  <input type="checkbox" :checked="selectedIds.includes(ev.id)" @change="toggleSelect(ev.id)" />
                </div>
                <div class="event-no-cell">{{ ev.event_no.slice(-8) }}</div>
                <div class="title-cell">
                  <div class="title-main">{{ ev.title }}</div>
                  <div class="title-sub">
                    📍 {{ ev.location }}
                    <span style="margin: 0 6px;">·</span>
                    <span class="tag-wrap" style="display:inline-flex;">
                      <span v-if="isOverdue(ev)" class="abnormal-tag is-overdue">已逾期</span>
                      <span v-for="t in parseTags(ev.abnormal_tags)" :key="t" class="abnormal-tag">{{ t }}</span>
                    </span>
                  </div>
                </div>
                <div>
                  <span class="priority-badge" :style="{ background: PRIORITY_COLOR[ev.priority] }">
                    {{ PRIORITY_LABEL[ev.priority] }}
                  </span>
                </div>
                <div>{{ ev.responsible_person }}</div>
                <div>{{ ev.current_handler_name }}</div>
                <div :style="{ color: isOverdue(ev) ? '#991b1b' : '' }">
                  {{ formatDate(ev.deadline) }}
                </div>
                <div>
                  <span class="status-badge" :style="{ background: STATUS_COLOR[ev.status] }">
                    {{ STATUS_LABEL[ev.status] }}
                  </span>
                </div>
              </div>
            </template>
            <div v-else class="empty-state">
              {{ loading ? '加载中...' : '暂无数据，试试切换筛选条件或角色' }}
            </div>
          </div>
        </div>

        <div class="detail-panel">
          <template v-if="!selectedEvent">
            <div class="detail-empty">
              <div style="font-size:48px;">📄</div>
              <div>请在左侧列表中选择网格事件单</div>
              <div style="font-size:12px;">主工作区：网格事件 · 处置派单 · 复核关闭</div>
            </div>
          </template>
          <template v-else>
            <div class="detail-header">
              <div class="detail-title">
                <span style="color:#94a3b8; font-family:Menlo; font-size:12px; margin-right:8px;">
                  {{ selectedEvent.event_no }}
                </span>
                {{ selectedEvent.title }}
              </div>
              <span class="status-badge" :style="{ background: STATUS_COLOR[selectedEvent.status] }">
                {{ STATUS_LABEL[selectedEvent.status] }}
              </span>
            </div>
            <div class="detail-body">
              <div class="section-block">
                <div class="section-title">📍 网格事件</div>
                <div class="info-grid">
                  <div class="info-label">网格编号</div><div class="info-value">{{ selectedEvent.grid_code }}</div>
                  <div class="info-label">具体位置</div><div class="info-value">{{ selectedEvent.location }}</div>
                  <div class="info-label">问题描述</div><div class="info-value">{{ selectedEvent.description }}</div>
                  <div class="info-label">责任人</div><div class="info-value">{{ selectedEvent.responsible_person }}</div>
                  <div class="info-label">优先级</div>
                  <div class="info-value">
                    <span class="priority-badge" :style="{ background: PRIORITY_COLOR[selectedEvent.priority] }">
                      {{ PRIORITY_LABEL[selectedEvent.priority] }}
                    </span>
                  </div>
                  <div class="info-label">截止时间</div>
                  <div class="info-value" :style="{ color: isOverdue(selectedEvent) ? '#991b1b' : '' }">
                    {{ dayjs(selectedEvent.deadline).format('YYYY-MM-DD HH:mm') }}
                    <span v-if="isOverdue(selectedEvent)" style="margin-left:6px; font-weight:600;">⚠ 已逾期</span>
                  </div>
                  <div class="info-label">发起人</div><div class="info-value">{{ selectedEvent.submitter_name }}</div>
                  <div class="info-label">发起时间</div><div class="info-value">{{ dayjs(selectedEvent.created_at).format('YYYY-MM-DD HH:mm') }}</div>
                  <div class="info-label">当前处理人</div>
                  <div class="info-value">
                    {{ selectedEvent.current_handler_name }}
                    <span style="color:#94a3b8; margin-left:4px;">（{{ ROLE_LABEL[selectedEvent.current_handler_role] }}）</span>
                  </div>
                  <div class="info-label">异常标签</div>
                  <div class="info-value">
                    <span v-if="parseTags(selectedEvent.abnormal_tags).length === 0" style="color:#94a3b8;">无</span>
                    <span v-for="t in parseTags(selectedEvent.abnormal_tags)" :key="t" class="abnormal-tag" style="margin-right:4px;">{{ t }}</span>
                  </div>
                </div>
              </div>

              <div class="section-block">
                <div class="section-title">📎 附件材料</div>
                <div class="attach-list">
                  <div v-for="(a, i) in parseAttach(selectedEvent.attachments)" :key="i" class="attach-item">
                    <span class="attach-icon">📄</span>
                    <span style="flex:1;">{{ a.name }}</span>
                    <span style="color:#94a3b8; font-size:11px;">{{ a.size }} · {{ a.uploadTime }}</span>
                  </div>
                  <div v-if="parseAttach(selectedEvent.attachments).length === 0" style="color:#94a3b8; font-size:12px;">暂无附件</div>
                </div>
              </div>

              <div class="section-block">
                <div class="section-title">✅ 处置结果</div>
                <textarea class="text-box" readonly v-model="selectedEvent.result" placeholder="暂无处置结果"></textarea>
              </div>

              <div v-if="selectedEvent.return_reason" class="section-block">
                <div class="section-title" style="color:#dc2626;">⚠ 退回原因</div>
                <textarea class="text-box" readonly v-model="selectedEvent.return_reason" style="border-color:#fecaca; background:#fef2f2;"></textarea>
              </div>

              <div v-if="selectedEvent.audit_remark" class="section-block">
                <div class="section-title" style="color:#2563eb;">📝 审计备注</div>
                <textarea class="text-box" readonly v-model="selectedEvent.audit_remark" style="border-color:#bfdbfe; background:#eff6ff;"></textarea>
              </div>

              <div class="section-block">
                <div class="section-title">📜 审计轨迹（{{ auditLogs.length }}）</div>
                <div class="audit-list">
                  <div v-for="log in auditLogs" :key="log.id" class="audit-item">
                    <div>
                      <span class="audit-action">{{ log.action }}</span>
                      <span class="audit-op">{{ log.operator_name }}（{{ ROLE_LABEL[log.operator_role] }}）</span>
                    </div>
                    <div v-if="log.remark" class="audit-remark">{{ log.remark }}</div>
                    <div class="audit-time">
                      {{ dayjs(log.created_at).format('YYYY-MM-DD HH:mm:ss') }}
                      <span v-if="log.old_status || log.new_status" style="margin-left:10px;">
                        状态变更：{{ STATUS_LABEL[log.old_status as EventStatus] || '—' }}
                        <span style="margin: 0 4px;">→</span>
                        {{ STATUS_LABEL[log.new_status as EventStatus] || '—' }}
                      </span>
                    </div>
                  </div>
                  <div v-if="auditLogs.length === 0" style="color:#94a3b8; font-size:12px;">暂无审计记录</div>
                </div>
              </div>
            </div>

            <div class="detail-actions">
              <div style="font-size:12px; color:#64748b;">操作区：处置派单 / 复核关闭 / 异常回传</div>
              <div class="action-row">
                <template v-if="currentUser.role === 'leader'">
                  <button class="btn btn-success" :disabled="selectedEvent.status !== 'pending_receipt'" @click="openProcess('sign')">
                    ✓ 复核签收
                  </button>
                  <button class="btn btn-danger" :disabled="selectedEvent.status === 'receipt_completed'" @click="openProcess('return')">
                    ✕ 异常退回
                  </button>
                </template>
                <template v-else-if="currentUser.role === 'street_clerk'">
                  <button class="btn btn-primary" @click="openProcess('dispatch')">
                    📤 处置派单
                  </button>
                  <button class="btn btn-success" :disabled="selectedEvent.status !== 'pending_receipt'" @click="openProcess('sign')">
                    ✓ 签收
                  </button>
                  <button class="btn btn-danger" :disabled="selectedEvent.status === 'receipt_completed'" @click="openProcess('return')">
                    ✕ 异常回传
                  </button>
                </template>
                <template v-else>
                  <button class="btn btn-primary" @click="openProcess('complete')">
                    ✎ 补正提交
                  </button>
                  <button class="btn btn-danger" :disabled="selectedEvent.status === 'receipt_completed'" @click="openProcess('return')">
                    ✕ 发起退回
                  </button>
                </template>
                <div style="flex:1;"></div>
                <button class="btn btn-default btn-sm" @click="loadDetail(selectedEvent.id)">🔄 刷新</button>
              </div>
            </div>
          </template>
        </div>
      </div>
    </main>

    <div v-if="batchModal" class="modal-mask" @click.self="batchModal = false">
      <div class="modal-card">
        <div class="modal-header">
          <h3>
            批量操作 ·
            {{ batchAction === 'sign' ? '批量签收' : batchAction === 'return' ? '批量异常回传' : '批量补正提交' }}
            · 共 {{ selectedIds.length }} 条
          </h3>
          <button class="modal-close" @click="batchModal = false">✕</button>
        </div>
        <div class="modal-body">
          <div v-if="overdueCountInBatch > 0 && batchAction === 'sign'" class="result-summary fail">
            ⚠ 所选单据包含 <b>{{ overdueCountInBatch }}</b> 条逾期事件单，将被 <b>拒绝整批放行</b>，需单独处理并填写延期说明
          </div>
          <template v-if="!batchResult">
            <div v-if="batchAction === 'return'" class="form-group">
              <label>退回原因 <span class="required">*</span></label>
              <textarea v-model="batchForm.returnReason" class="form-input" rows="3"
                placeholder="请说明批量退回的异常原因（如：附件缺失、结果不详实等），此内容将留痕于审计轨迹"></textarea>
            </div>
            <div v-if="batchAction === 'complete'" class="form-group">
              <label>处置结果 <span class="required">*</span></label>
              <textarea v-model="batchForm.result" class="form-input" rows="4"
                placeholder="请填写处置结果简述，将同步到所选单据的结果字段"></textarea>
            </div>
            <div class="form-group">
              <label>审计备注（选填）</label>
              <textarea v-model="batchForm.auditRemark" class="form-input" rows="2"
                placeholder="审计备注将记入每条单据的审计轨迹，用于月底集中处理说明"></textarea>
            </div>
          </template>
          <template v-else>
            <div :class="['result-summary', batchResult.allSuccess ? 'ok' : 'fail']">
              {{ batchResult.summary }}
            </div>
            <div class="batch-result-list">
              <div
                v-for="(r, i) in batchResult.results"
                :key="i"
                :class="['batch-result-row', r.success ? 'success-row' : 'error-row']"
              >
                <span style="font-family:Menlo;">{{ r.event_no }}</span>
                <span>{{ r.message }}</span>
                <span style="text-align:center; font-weight:600; color: r.success ? '#166534' : '#991b1b';">
                  {{ r.success ? '✓' : '✕' }}
                </span>
              </div>
            </div>
            <div style="margin-top:10px; font-size:12px; color:#64748b;">
              💡 批量失败可在上方明细中定位每一条单据的具体原因
            </div>
          </template>
        </div>
        <div class="modal-footer">
          <template v-if="!batchResult">
            <button class="btn btn-default" @click="batchModal = false">取消</button>
            <button class="btn btn-primary" @click="executeBatch">
              确认{{ batchAction === 'sign' ? '签收' : batchAction === 'return' ? '退回' : '提交' }}
            </button>
          </template>
          <template v-else>
            <button class="btn btn-default" @click="batchResult = null">再操作一批</button>
            <button class="btn btn-primary" @click="batchModal = false">完成</button>
          </template>
        </div>
      </div>
    </div>

    <div v-if="processModal" class="modal-mask" @click.self="processModal = false">
      <div class="modal-card">
        <div class="modal-header">
          <h3>
            {{ processAction === 'sign' ? '复核签收' : processAction === 'return' ? '异常回传' : processAction === 'complete' ? '补正提交' : '处置派单' }}
            · {{ selectedEvent?.event_no }}
          </h3>
          <button class="modal-close" @click="processModal = false">✕</button>
        </div>
        <div class="modal-body">
          <div v-if="processAction === 'dispatch'" class="form-group">
            <label>派单至 <span class="required">*</span></label>
            <select v-model="processForm.targetUserId" class="form-input">
              <option value="">请选择目标处理人...</option>
              <optgroup label="社区专干">
                <option v-for="u in roleUsersByRole('community_worker')" :key="u.id" :value="u.id">
                  {{ u.name }}（{{ u.department }}）
                </option>
              </optgroup>
              <optgroup label="街道科员">
                <option v-for="u in roleUsersByRole('street_clerk')" :key="u.id" :value="u.id">
                  {{ u.name }}（{{ u.department }}）
                </option>
              </optgroup>
              <optgroup label="分管领导">
                <option v-for="u in roleUsersByRole('leader')" :key="u.id" :value="u.id">
                  {{ u.name }}（{{ u.department }}）
                </option>
              </optgroup>
            </select>
          </div>
          <div v-if="processAction === 'return'" class="form-group">
            <label>退回原因 <span class="required">*</span></label>
            <textarea v-model="processForm.returnReason" class="form-input" rows="4"
              placeholder="请详细说明异常原因与补正要求，将留痕于审计轨迹"></textarea>
          </div>
          <div v-if="processAction === 'complete'" class="form-group">
            <label>处置结果 <span class="required">*</span></label>
            <textarea v-model="processForm.result" class="form-input" rows="5"
              placeholder="请描述处置经过、完成情况、佐证材料清单"></textarea>
          </div>
          <div v-if="processAction === 'sign'" class="form-group">
            <label>复核结果（留痕）</label>
            <textarea v-model="processForm.result" class="form-input" rows="3"
              placeholder="请填写复核意见，将作为签收凭证记入审计"></textarea>
          </div>
          <div class="form-group">
            <label>审计备注</label>
            <textarea v-model="processForm.auditRemark" class="form-input" rows="2"
              placeholder="月底集中处理说明、特殊情况等（选填）"></textarea>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-default" @click="processModal = false">取消</button>
          <button class="btn btn-primary" @click="executeProcess">确认</button>
        </div>
      </div>
    </div>

    <div class="toast-wrap">
      <div
        v-for="t in toasts"
        :key="t.id"
        :class="['toast-item', t.type]"
      >
        <span>
          {{ t.type === 'success' ? '✓' : t.type === 'error' ? '✕' : t.type === 'warning' ? '⚠' : 'ℹ' }}
        </span>
        <span>{{ t.msg }}</span>
      </div>
    </div>
  </div>
</template>
