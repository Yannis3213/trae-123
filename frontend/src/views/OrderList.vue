<template>
  <div class="order-list">
    <div class="stats-row">
      <div class="stat-card" v-for="s in statCards" :key="s.key" :class="'stat-' + s.key">
        <div class="stat-label">{{ s.label }}</div>
        <div class="stat-value">{{ stats[s.key] || 0 }}</div>
      </div>
    </div>

    <div class="card filter-card">
      <div class="filter-row">
        <div class="filter-item">
          <label>状态：</label>
          <select v-model="filters.status" @change="loadOrders">
            <option value="">全部</option>
            <option value="pending_submit">待提交</option>
            <option value="returned">已退回</option>
            <option value="resubmitted">重新提交</option>
          </select>
        </div>
        <div class="filter-item">
          <label>环节：</label>
          <select v-model="filters.stage" @change="loadOrders">
            <option value="">全部</option>
            <option value="picking">拣货任务</option>
            <option value="review_packing">复核打包</option>
            <option value="outbound_handover">出库交接</option>
          </select>
        </div>
        <div class="filter-item">
          <label>预警：</label>
          <select v-model="filters.warning_level" @change="loadOrders">
            <option value="">全部</option>
            <option value="normal">正常</option>
            <option value="warning">预警</option>
            <option value="urgent">紧急</option>
            <option value="overdue">逾期</option>
          </select>
        </div>
        <div class="filter-item">
          <label>责任人：</label>
          <select v-model="filters.responsible" @change="loadOrders">
            <option value="">全部</option>
            <option v-for="u in users" :key="u.username" :value="u.name">{{ u.name }}</option>
          </select>
        </div>
        <div class="filter-item filter-search">
          <input type="text" v-model="filters.keyword" placeholder="搜索单号/客户" @keyup.enter="loadOrders" />
          <button class="btn btn-primary btn-sm" @click="loadOrders">搜索</button>
        </div>
        <div class="filter-item">
          <button class="btn btn-sm" @click="refresh">
            刷新
          </button>
        </div>
      </div>
    </div>

    <div class="batch-bar" v-if="canUseBatchReturn && selectedIds.length > 0">
      <span class="batch-text">
        已选 {{ validSelectedIds.length }} 项
        <span v-if="invalidSelectedIds.length > 0" style="color: #9ca3af; margin-left: 8px;">
          ({{ invalidSelectedIds.length }} 项不可退回已自动过滤)
        </span>
      </span>
      <button 
        class="btn btn-danger btn-sm" 
        @click="showBatchReturn = true"
        :disabled="validSelectedIds.length === 0"
      >批量退回</button>
      <button class="btn btn-sm" @click="clearSelection">取消选择</button>
    </div>

    <div class="card table-card">
      <div class="table-header">
        <h2 class="section-title">月底出库单队列</h2>
        <div class="table-tip">共 {{ orders.length }} 条</div>
      </div>
      <table>
        <thead>
          <tr>
            <th style="width: 40px;" v-if="canUseBatchReturn">
              <input type="checkbox" v-model="selectAll" @change="toggleSelectAll" />
            </th>
            <th>出库单号</th>
            <th>客户名称</th>
            <th>状态</th>
            <th>当前环节</th>
            <th>责任人</th>
            <th>截止时间</th>
            <th>预警等级</th>
            <th style="width: 200px;">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="order in orders" :key="order.id">
            <td v-if="canUseBatchReturn">
              <input 
                type="checkbox" 
                :value="order.id" 
                v-model="selectedIds" 
                :disabled="!canReturnOrder(order)"
                :title="canReturnOrder(order) ? '' : '当前角色无权退回此单据'"
              />
            </td>
            <td>
              <router-link :to="'/orders/' + order.id" class="order-no">
                {{ order.order_no }}
              </router-link>
            </td>
            <td>{{ order.customer_name }}</td>
            <td>
              <span :class="['tag', 'tag-' + order.status]">{{ order.status_label }}</span>
            </td>
            <td>
              <span :class="['tag', 'tag-stage-' + stageClass(order.current_stage)]">
                {{ order.current_stage_label }}
              </span>
            </td>
            <td>{{ order.responsible_person }}</td>
            <td>
              <span :class="{ 'text-danger': order.warning_level === 'overdue' }">
                {{ order.deadline }}
              </span>
            </td>
            <td>
              <span :class="['tag', 'tag-' + order.warning_level]">
                {{ order.warning_level_label }}
              </span>
            </td>
            <td>
              <button class="btn btn-sm btn-primary" @click="goDetail(order.id)">详情</button>
              <button 
                v-if="canOperate(order)" 
                class="btn btn-sm btn-warning" 
                style="margin-left: 4px;"
                @click="goOperate(order)"
              >
                处理
              </button>
            </td>
          </tr>
          <tr v-if="orders.length === 0">
            <td colspan="9" class="empty">暂无数据</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="modal-mask" v-if="showBatchReturn" @click.self="showBatchReturn = false">
      <div class="modal-box">
        <div class="modal-header">批量退回出库单</div>
        <div class="modal-body">
          <p style="margin-bottom: 16px; color: #6b7280;">
            确认退回选中的 <strong>{{ validSelectedIds.length }}</strong> 张出库单？
            <span v-if="invalidSelectedIds.length > 0" style="color: #ef4444; display: block; margin-top: 8px;">
              ⚠️ {{ invalidSelectedIds.length }} 张单据因状态或环节限制，将被自动跳过
            </span>
          </p>
          <div class="form-item">
            <label>退回环节</label>
            <select v-model="batchReturnData.current_stage">
              <option value="picking">拣货任务</option>
              <option value="review_packing">复核打包</option>
              <option value="outbound_handover">出库交接</option>
            </select>
          </div>
          <div class="form-item">
            <label>退回原因 *</label>
            <textarea v-model="batchReturnData.return_reason" placeholder="请输入退回原因"></textarea>
          </div>
          <div class="form-item">
            <label>异常原因</label>
            <textarea v-model="batchReturnData.exception_reason" placeholder="请输入异常原因（可选）"></textarea>
          </div>
          <div class="form-item">
            <label>证据类型</label>
            <select v-model="batchReturnData.evidence_type">
              <option value="remark">备注说明</option>
              <option value="photo">照片</option>
              <option value="document">文档</option>
            </select>
          </div>
          <div class="form-item">
            <label>证据内容</label>
            <input type="text" v-model="batchReturnData.evidence_value" placeholder="请输入证据值（可选）" />
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn" @click="showBatchReturn = false">取消</button>
          <button 
            class="btn btn-danger" 
            @click="confirmBatchReturn"
            :disabled="validSelectedIds.length === 0 || !batchReturnData.return_reason.trim()"
          >确认退回</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, inject } from 'vue'
import { useRouter } from 'vue-router'
import { orderApi, statsApi, userApi } from '../api'

const router = useRouter()
const currentUser = inject('currentUser')

const orders = ref([])
const stats = ref({})
const users = ref([])
const selectedIds = ref([])
const showBatchReturn = ref(false)

const filters = reactive({
  status: '',
  stage: '',
  warning_level: '',
  responsible: '',
  keyword: '',
})

const batchReturnData = reactive({
  return_reason: '',
  current_stage: 'picking',
  exception_reason: '',
  evidence_type: 'remark',
  evidence_value: '',
})

const validSelectedIds = computed(() => {
  if (!orders.value.length) return []
  const orderMap = new Map(orders.value.map(o => [o.id, o]))
  return selectedIds.value.filter(id => {
    const order = orderMap.get(id)
    return order && canReturnOrder(order)
  })
})

const invalidSelectedIds = computed(() => {
  if (!orders.value.length) return []
  const orderMap = new Map(orders.value.map(o => [o.id, o]))
  return selectedIds.value.filter(id => {
    const order = orderMap.get(id)
    return !order || !canReturnOrder(order)
  })
})

const statCards = [
  { key: 'total', label: '全部单据' },
  { key: 'pending_submit', label: '待提交' },
  { key: 'returned', label: '已退回' },
  { key: 'resubmitted', label: '重新提交' },
  { key: 'warning_urgent', label: '紧急预警' },
  { key: 'warning_overdue', label: '已逾期' },
]

const canReturnOrder = (order) => {
  if (!currentUser.value) return false
  if (order.status === 'returned') return false
  const role = currentUser.value.role
  if (role === 'warehouse_keeper') return false
  if (role === 'warehouse_supervisor') {
    return order.current_stage !== 'outbound_handover'
  }
  if (role === 'operation_manager') return true
  return false
}

const canUseBatchReturn = computed(() => {
  if (!currentUser.value) return false
  const role = currentUser.value.role
  return role === 'warehouse_supervisor' || role === 'operation_manager'
})

const selectableOrders = computed(() => {
  return orders.value.filter(o => canReturnOrder(o))
})

const selectAll = computed({
  get: () => selectableOrders.value.length > 0 && selectedIds.value.length === selectableOrders.value.length,
  set: (val) => {
    if (val) {
      selectedIds.value = selectableOrders.value.map(o => o.id)
    } else {
      selectedIds.value = []
    }
  }
})

const stageClass = (stage) => {
  const map = {
    picking: 'picking',
    review_packing: 'review',
    outbound_handover: 'handover',
  }
  return map[stage] || 'picking'
}

const canOperate = (order) => {
  if (!currentUser.value) return false
  const role = currentUser.value.role

  if (role === 'warehouse_keeper') {
    if (order.status === 'returned') return false
    const currentStage = order.current_stage
    const isPickingDone = order.is_picking_done
    const isReviewDone = order.is_review_done
    const isHandoverDone = order.is_handover_done

    if (currentStage === 'picking' && !isPickingDone) return true
    if (currentStage === 'review_packing' && isPickingDone && !isReviewDone) return true
    if (currentStage === 'outbound_handover' && isReviewDone && !isHandoverDone) return true
    return false
  }

  if (role === 'warehouse_supervisor') {
    if (order.status === 'returned') return false
    return order.current_stage !== 'outbound_handover'
  }

  if (role === 'operation_manager') {
    return order.status !== 'returned'
  }

  return false
}

const loadOrders = async () => {
  try {
    const params = {
      status: filters.status || undefined,
      stage: filters.stage || undefined,
      warning_level: filters.warning_level || undefined,
      responsible: filters.responsible || undefined,
      keyword: filters.keyword || undefined,
    }
    orders.value = await orderApi.list(params)
    if (selectedIds.value.length > 0 && orders.value.length > 0) {
      const validIds = validSelectedIds.value
      if (validIds.length !== selectedIds.value.length) {
        selectedIds.value = validIds
      }
    }
  } catch (e) {
    console.error('加载出库单失败', e)
  }
}

const loadStats = async () => {
  try {
    stats.value = await statsApi.get()
  } catch (e) {
    console.error('加载统计失败', e)
  }
}

const loadUsers = async () => {
  try {
    users.value = await userApi.list()
  } catch (e) {
    console.error('加载用户失败', e)
  }
}

const refresh = () => {
  loadOrders()
  loadStats()
}

const toggleSelectAll = () => {
  if (selectAll.value) {
    selectedIds.value = []
  } else {
    selectedIds.value = selectableOrders.value.map(o => o.id)
  }
}

const clearSelection = () => {
  selectedIds.value = []
}

const goDetail = (id) => {
  router.push('/orders/' + id)
}

const goOperate = (order) => {
  router.push('/orders/' + order.id + '?action=operate')
}

const confirmBatchReturn = async () => {
  if (validSelectedIds.value.length === 0) {
    alert('没有可退回的单据')
    return
  }
  if (!batchReturnData.return_reason.trim()) {
    alert('请输入退回原因')
    return
  }
  try {
    const operator = currentUser.value?.username || 'warehouse_keeper_01'
    const res = await orderApi.batchReturn({
      operator,
      order_ids: validSelectedIds.value,
      return_reason: batchReturnData.return_reason,
      current_stage: batchReturnData.current_stage,
      exception_reason: batchReturnData.exception_reason,
      evidence_type: batchReturnData.evidence_type,
      evidence_value: batchReturnData.evidence_value,
    })
    if (res.results) {
      const success = res.results.filter(r => r.success).length
      const failed = res.results.filter(r => !r.success).length
      alert(res.message || `批量退回完成：成功 ${success} 张，失败 ${failed} 张`)
    } else if (res.success) {
      alert('批量退回成功')
    } else {
      alert(res.message || '批量退回失败')
    }
    showBatchReturn.value = false
    clearSelection()
    refresh()
    batchReturnData.return_reason = ''
    batchReturnData.exception_reason = ''
    batchReturnData.evidence_value = ''
  } catch (e) {
    console.error('批量退回失败', e)
    alert('批量退回失败')
  }
}

onMounted(() => {
  loadOrders()
  loadStats()
  loadUsers()

  window.addEventListener('user-changed', refresh)
})
</script>

<style scoped>
.order-list {
  max-width: 1400px;
  margin: 0 auto;
}

.stats-row {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 12px;
  margin-bottom: 16px;
}

.stat-card {
  background: #fff;
  border-radius: 8px;
  padding: 16px;
  box-shadow: 0 1px 3px rgba(0,0,0,0.1);
  border-left: 4px solid #2563eb;
}

.stat-total { border-left-color: #1f2937; }
.stat-pending_submit { border-left-color: #2563eb; }
.stat-returned { border-left-color: #dc2626; }
.stat-resubmitted { border-left-color: #f59e0b; }
.stat-warning_urgent { border-left-color: #ea580c; }
.stat-warning_overdue { border-left-color: #dc2626; }

.stat-label {
  font-size: 13px;
  color: #6b7280;
  margin-bottom: 6px;
}

.stat-value {
  font-size: 28px;
  font-weight: 700;
  color: #1f2937;
}

.filter-card {
  margin-bottom: 16px;
}

.filter-row {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
}

.filter-item {
  display: flex;
  align-items: center;
  gap: 6px;
}

.filter-item label {
  font-size: 13px;
  color: #6b7280;
  white-space: nowrap;
}

.filter-item select,
.filter-item input {
  padding: 5px 10px;
  border: 1px solid #d1d5db;
  border-radius: 4px;
  font-size: 13px;
}

.filter-search {
  flex: 1;
  min-width: 240px;
}

.filter-search input {
  flex: 1;
}

.batch-bar {
  background: #eff6ff;
  border: 1px solid #bfdbfe;
  border-radius: 6px;
  padding: 10px 14px;
  margin-bottom: 12px;
  display: flex;
  align-items: center;
  gap: 12px;
}

.batch-text {
  font-size: 13px;
  color: #1d4ed8;
  font-weight: 500;
}

.table-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

.table-tip {
  font-size: 12px;
  color: #9ca3af;
}

.order-no {
  font-weight: 600;
  color: #2563eb;
}

.text-danger {
  color: #dc2626;
  font-weight: 500;
}

.empty {
  text-align: center;
  padding: 40px;
  color: #9ca3af;
}
</style>
