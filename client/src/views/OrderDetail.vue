<template>
  <div v-if="store.loading" class="loading">加载中...</div>
  <div v-else-if="!order" class="empty-state">
    <p>服务单不存在</p>
    <button class="btn btn-outline" @click="$router.push('/orders')">返回列表</button>
  </div>
  <div v-else>
    <div class="page-header">
      <h2>服务单详情 - {{ order.order_no }}</h2>
      <div style="display:flex;gap:8px;">
        <button class="btn btn-outline" @click="$router.push('/orders')">返回列表</button>
      </div>
    </div>

    <div class="stats-grid" style="margin-bottom:20px">
      <div class="stat-card">
        <div class="stat-value" style="font-size:18px">{{ statusLabel(order.status) }}</div>
        <div class="stat-label">当前状态</div>
      </div>
      <div class="stat-card">
        <div class="stat-value" style="font-size:18px">{{ sceneLabel(order.scene) }}</div>
        <div class="stat-label">场景</div>
      </div>
      <div class="stat-card">
        <div class="stat-value" style="font-size:18px">{{ order.fee_status === 'settled' ? '已结算' : '未结算' }}</div>
        <div class="stat-label">费用状态</div>
      </div>
      <div class="stat-card">
        <div class="stat-value" style="font-size:18px">{{ order.work_confirmed ? '已确认' : '未确认' }}</div>
        <div class="stat-label">作业确认</div>
      </div>
    </div>

    <div class="tab-bar">
      <div :class="['tab-item', { active: activeTab === 'reserve' }]" @click="activeTab = 'reserve'">农机预约</div>
      <div :class="['tab-item', { active: activeTab === 'work' }]" @click="activeTab = 'work'">作业核验</div>
      <div :class="['tab-item', { active: activeTab === 'fee' }]" @click="activeTab = 'fee'">费用结算</div>
      <div :class="['tab-item', { active: activeTab === 'audit' }]" @click="activeTab = 'audit'">审计追踪</div>
    </div>

    <div v-if="activeTab === 'reserve'" class="card">
      <div class="card-title">农机预约信息</div>
      <div class="detail-grid">
        <div class="detail-field">
          <span class="field-label">服务单号</span>
          <span class="field-value">{{ order.order_no }}</span>
        </div>
        <div class="detail-field">
          <span class="field-label">农机名称</span>
          <input class="field-value" v-model="editForm.machine_name" :disabled="!editing" />
        </div>
        <div class="detail-field">
          <span class="field-label">农机编号</span>
          <input class="field-value" v-model="editForm.machine_no" :disabled="!editing" />
        </div>
        <div class="detail-field">
          <span class="field-label">预约日期</span>
          <input type="date" class="field-value" v-model="editForm.reserve_date" :disabled="!editing" />
        </div>
        <div class="detail-field">
          <span class="field-label">作业类型</span>
          <select class="field-value" v-model="editForm.work_type" :disabled="!editing">
            <option value="收割">收割</option>
            <option value="插秧">插秧</option>
            <option value="翻耕">翻耕</option>
            <option value="播种">播种</option>
            <option value="植保">植保</option>
          </select>
        </div>
        <div class="detail-field">
          <span class="field-label">作业面积</span>
          <input class="field-value" v-model="editForm.work_area" :disabled="!editing" />
        </div>
        <div class="detail-field">
          <span class="field-label">操作员</span>
          <input class="field-value" v-model="editForm.operator_name" :disabled="!editing" />
        </div>
        <div class="detail-field">
          <span class="field-label">责任人</span>
          <select class="field-value" v-model="editForm.responsible_name" :disabled="!editing">
            <option value="李主任">李主任</option>
            <option value="赵主任">赵主任</option>
          </select>
        </div>
        <div class="detail-field">
          <span class="field-label">优先级</span>
          <select class="field-value" v-model="editForm.priority" :disabled="!editing">
            <option value="high">高</option>
            <option value="normal">普通</option>
            <option value="low">低</option>
          </select>
        </div>
        <div class="detail-field">
          <span class="field-label">截止时间</span>
          <input type="date" class="field-value" v-model="editForm.deadline" :disabled="!editing" />
        </div>
      </div>
      <div style="margin-top:16px;display:flex;gap:8px;">
        <button v-if="!editing" class="btn btn-primary" @click="editing = true">编辑</button>
        <template v-else>
          <button class="btn btn-primary" @click="saveEdit">保存</button>
          <button class="btn btn-outline" @click="cancelEdit">取消</button>
        </template>
      </div>
    </div>

    <div v-if="activeTab === 'work'" class="card">
      <div class="card-title">作业核验</div>

      <div class="detail-grid" style="margin-bottom:20px;">
        <div class="detail-field">
          <span class="field-label">作业确认状态</span>
          <span class="field-value">{{ order.work_confirmed ? '已确认' : '未确认' }}</span>
        </div>
        <div class="detail-field">
          <span class="field-label">确认时间</span>
          <span class="field-value">{{ order.work_confirm_at || '-' }}</span>
        </div>
      </div>

      <div class="card-title" style="font-size:14px;">核验补齐区</div>
      <div class="detail-grid">
        <div class="detail-field">
          <span class="field-label">证据路径</span>
          <input class="field-value" v-model="verifyForm.evidencePath" placeholder="/evidence/xxx.jpg" />
        </div>
        <div class="detail-field">
          <span class="field-label">异常原因</span>
          <input class="field-value" v-model="verifyForm.anomalyReason" placeholder="填写异常原因" />
        </div>
        <div class="detail-field">
          <span class="field-label">审计备注</span>
          <input class="field-value" v-model="verifyForm.auditRemark" placeholder="填写审计备注" />
        </div>
        <div class="detail-field">
          <span class="field-label">操作人角色</span>
          <select class="field-value" v-model="verifyForm.operator">
            <option value="田间管理员">田间管理员</option>
            <option value="农技员">农技员</option>
          </select>
        </div>
      </div>
      <div style="margin-top:16px;display:flex;gap:8px;">
        <button class="btn btn-primary" @click="doVerify">提交核验补齐</button>
        <button v-if="!order.work_confirmed" class="btn btn-warning" @click="doConfirm">确认作业完成（农技员）</button>
      </div>
    </div>

    <div v-if="activeTab === 'fee'" class="card">
      <div class="card-title">费用结算</div>

      <div class="detail-grid" style="margin-bottom:20px;">
        <div class="detail-field">
          <span class="field-label">当前费用金额</span>
          <span class="field-value">{{ order.fee_amount }} 元</span>
        </div>
        <div class="detail-field">
          <span class="field-label">当前费用状态</span>
          <span class="field-value">{{ order.fee_status === 'settled' ? '已结算' : '未结算' }}</span>
        </div>
      </div>

      <div class="card-title" style="font-size:14px;">费用结算操作（合作社主任）</div>
      <div class="detail-grid">
        <div class="detail-field">
          <span class="field-label">结算金额</span>
          <input type="number" class="field-value" v-model.number="feeForm.feeAmount" />
        </div>
        <div class="detail-field">
          <span class="field-label">结算状态</span>
          <select class="field-value" v-model="feeForm.feeStatus">
            <option value="unsettled">未结算</option>
            <option value="settled">已结算</option>
          </select>
        </div>
        <div class="detail-field">
          <span class="field-label">审计备注</span>
          <input class="field-value" v-model="feeForm.auditRemark" placeholder="填写结算备注" />
        </div>
        <div class="detail-field">
          <span class="field-label">操作人</span>
          <select class="field-value" v-model="feeForm.operator">
            <option value="合作社主任">合作社主任</option>
          </select>
        </div>
      </div>
      <div style="margin-top:16px;">
        <button class="btn btn-primary" @click="doSettleFee">执行费用结算</button>
      </div>
    </div>

    <div v-if="activeTab === 'audit'" class="card">
      <div class="card-title">审计追踪</div>
      <div class="detail-grid" style="margin-bottom:16px;">
        <div class="detail-field">
          <span class="field-label">当前状态</span>
          <span :class="['status-badge', `status-${order.status}`]">{{ statusLabel(order.status) }}</span>
        </div>
        <div class="detail-field">
          <span class="field-label">当前审计备注</span>
          <span class="field-value">{{ order.audit_remark || '无' }}</span>
        </div>
        <div class="detail-field">
          <span class="field-label">证据路径</span>
          <span class="field-value">{{ order.evidence_path || '无' }}</span>
        </div>
        <div class="detail-field">
          <span class="field-label">异常原因</span>
          <span class="field-value">{{ order.anomaly_reason || '无' }}</span>
        </div>
      </div>

      <div style="margin-bottom:16px;">
        <div class="form-group">
          <label>状态流转操作</label>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <select v-model="transitionForm.toStatus" style="padding:8px 12px;border:1px solid var(--border);border-radius:6px;">
              <option value="">请选择目标状态</option>
              <option v-if="order.status === 'pending_sign'" value="anomaly_return">→ 异常回传</option>
              <option v-if="order.status === 'pending_sign'" value="sign_completed">→ 签收完成</option>
              <option v-if="order.status === 'anomaly_return'" value="pending_sign">→ 待签收</option>
              <option v-if="order.status === 'anomaly_return'" value="sign_completed">→ 签收完成</option>
              <option v-if="order.status === 'sign_completed'" value="anomaly_return">→ 异常回传</option>
            </select>
            <button class="btn btn-warning btn-sm" @click="doTransition" :disabled="!transitionForm.toStatus">执行流转</button>
          </div>
        </div>
        <div class="form-group" v-if="transitionForm.toStatus === 'anomaly_return'">
          <label>异常原因</label>
          <input v-model="transitionForm.anomalyReason" placeholder="填写异常原因" />
        </div>
        <div class="form-group">
          <label>审计备注</label>
          <input v-model="transitionForm.auditRemark" placeholder="填写审计备注" />
        </div>
        <div class="form-group">
          <label>操作人</label>
          <select v-model="transitionForm.operator">
            <option value="田间管理员">田间管理员</option>
            <option value="农技员">农技员</option>
            <option value="合作社主任">合作社主任</option>
          </select>
        </div>
      </div>

      <div class="card-title" style="margin-top:16px;">操作日志</div>
      <div class="timeline" v-if="store.currentLogs.length > 0">
        <div class="timeline-item" v-for="log in store.currentLogs" :key="log.id">
          <div class="time">{{ log.created_at }}</div>
          <div class="action">
            {{ log.operator }}
            <span v-if="log.role" style="font-size:11px;color:var(--text-secondary)">[{{ log.role }}]</span>
            - {{ log.action }}
            <span v-if="log.from_status && log.to_status">({{ statusLabel(log.from_status) }} → {{ statusLabel(log.to_status) }})</span>
          </div>
          <div class="remark" v-if="log.remark">{{ log.remark }}</div>
        </div>
      </div>
      <div v-else class="empty-state"><p>暂无操作日志</p></div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useOrderStore } from '../stores/orders'

const store = useOrderStore()
const route = useRoute()
const activeTab = ref('reserve')
const editing = ref(false)

const order = computed(() => store.currentOrder)

const editForm = ref({})
const verifyForm = ref({
  evidencePath: '',
  anomalyReason: '',
  auditRemark: '',
  operator: '田间管理员',
})
const feeForm = ref({
  feeAmount: 0,
  feeStatus: 'unsettled',
  auditRemark: '',
  operator: '合作社主任',
})
const transitionForm = ref({
  toStatus: '',
  anomalyReason: '',
  auditRemark: '',
  operator: '田间管理员',
})

onMounted(() => {
  loadDetail()
})

watch(() => route.params.id, () => {
  if (route.params.id) loadDetail()
})

function loadDetail() {
  const id = parseInt(route.params.id)
  store.loadOrder(id).then(() => {
    if (order.value) {
      editForm.value = { ...order.value }
      verifyForm.value = {
        evidencePath: order.value.evidence_path || '',
        anomalyReason: order.value.anomaly_reason || '',
        auditRemark: '',
        operator: '田间管理员',
      }
      feeForm.value = {
        feeAmount: order.value.fee_amount || 0,
        feeStatus: order.value.fee_status || 'unsettled',
        auditRemark: '',
        operator: '合作社主任',
      }
    }
  })
}

function cancelEdit() {
  editing.value = false
  if (order.value) editForm.value = { ...order.value }
}

async function saveEdit() {
  try {
    await store.editOrder(order.value.id, editForm.value)
    editing.value = false
  } catch (e) {
    alert('保存失败: ' + (e.response?.data?.error || e.message))
  }
}

async function doConfirm() {
  try {
    await store.doConfirmWork(order.value.id, '农技员')
  } catch (e) {
    alert('确认失败: ' + (e.response?.data?.error || e.message))
  }
}

async function doVerify() {
  try {
    await store.doVerify(order.value.id, {
      order_id: order.value.id,
      evidence_path: verifyForm.value.evidencePath,
      anomaly_reason: verifyForm.value.anomalyReason,
      audit_remark: verifyForm.value.auditRemark,
      operator: verifyForm.value.operator,
    })
    verifyForm.value.auditRemark = ''
  } catch (e) {
    alert('核验失败: ' + (e.response?.data?.error || e.message))
  }
}

async function doSettleFee() {
  try {
    await store.doSettleFee(order.value.id, {
      order_id: order.value.id,
      fee_amount: feeForm.value.feeAmount,
      fee_status: feeForm.value.feeStatus,
      audit_remark: feeForm.value.auditRemark,
      operator: feeForm.value.operator,
    })
    feeForm.value.auditRemark = ''
  } catch (e) {
    alert('结算失败: ' + (e.response?.data?.error || e.message))
  }
}

async function doTransition() {
  if (!transitionForm.value.toStatus) return
  try {
    await store.doTransition({
      order_id: order.value.id,
      to_status: transitionForm.value.toStatus,
      anomaly_reason: transitionForm.value.anomalyReason,
      audit_remark: transitionForm.value.auditRemark,
      operator: transitionForm.value.operator,
    })
    transitionForm.value = { toStatus: '', anomalyReason: '', auditRemark: '', operator: '田间管理员' }
  } catch (e) {
    alert('流转失败: ' + (e.response?.data?.error || e.message))
  }
}

function statusLabel(s) {
  const m = { pending_sign: '待签收', anomaly_return: '异常回传', sign_completed: '签收完成' }
  return m[s] || s
}

function sceneLabel(s) {
  const m = { normal: '顺利', missing_evidence: '缺证据', overdue: '逾期', returned_correction: '退回补正', status_conflict: '状态冲突' }
  return m[s] || s
}
</script>
