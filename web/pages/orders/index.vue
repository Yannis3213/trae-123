<template>
  <div>
    <div class="page-header">
      <h2 class="page-title">投顾服务单列表</h2>
      <div class="flex gap-10">
        <button v-if="canBatchProcess" class="btn btn-warning" @click="handleBatchProcess" :disabled="selectedIds.length === 0">
          批量处理 ({{ selectedIds.length }})
        </button>
        <button v-if="authStore.userRole === 'advisor'" class="btn btn-primary" @click="goToCreate">
          + 新建服务单
        </button>
      </div>
    </div>
    
    <div class="card">
      <div class="filter-bar">
        <div class="filter-item">
          <label>状态：</label>
          <select v-model="filters.status" class="form-select" style="width: 150px">
            <option value="">全部</option>
            <option value="pending_supplement">待补正</option>
            <option value="under_review">复核中</option>
            <option value="completed">办结</option>
          </select>
        </div>
        <div class="filter-item">
          <label>预警：</label>
          <select v-model="filters.warning" class="form-select" style="width: 150px">
            <option value="">全部</option>
            <option value="normal">正常</option>
            <option value="approaching">临期</option>
            <option value="overdue">逾期</option>
          </select>
        </div>
        <div class="filter-item">
          <label>搜索：</label>
          <input v-model="filters.keyword" type="text" class="form-input" placeholder="单据号/客户名/账号" style="width: 200px" />
        </div>
        <div class="filter-item">
          <button class="btn btn-primary" @click="loadOrders">查询</button>
          <button class="btn" @click="resetFilters">重置</button>
        </div>
        <div class="filter-item" style="margin-left: auto">
          <button class="btn" @click="refreshList">
            ↻ 刷新
          </button>
        </div>
      </div>
      
      <div v-if="batchResult.length > 0" class="alert" :class="batchAllSuccess ? 'alert-success' : 'alert-warning'">
        <div>
          <strong>批量处理结果：</strong>
          成功 {{ batchSuccessCount }} 条，失败 {{ batchFailCount }} 条
        </div>
        <button class="btn btn-small" @click="batchResult = []">关闭</button>
      </div>
      
      <table>
        <thead>
          <tr>
            <th style="width: 40px">
              <input 
                v-if="canBatchProcess" 
                type="checkbox" 
                :checked="isAllSelected"
                @change="toggleSelectAll"
              />
            </th>
            <th>单据编号</th>
            <th>客户姓名</th>
            <th>客户账号</th>
            <th>产品名称</th>
            <th>状态</th>
            <th>预警级别</th>
            <th>到期日期</th>
            <th>当前处理人</th>
            <th>材料</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="order in orders" :key="order.id" :class="{ 'row-selected': selectedIds.includes(order.id) }">
            <td>
              <input 
                v-if="canBatchProcessOrder(order)" 
                type="checkbox" 
                :checked="selectedIds.includes(order.id)"
                @change="toggleSelect(order.id)"
              />
            </td>
            <td class="text-primary" style="cursor: pointer" @click="goToDetail(order.id)">
              {{ order.order_no }}
            </td>
            <td>{{ order.customer_name }}</td>
            <td>{{ order.customer_account }}</td>
            <td>{{ order.product_name }}</td>
            <td>
              <span class="status-tag" :class="'status-' + order.status">
                {{ getStatusLabel(order.status) }}
              </span>
            </td>
            <td>
              <span class="warning-tag" :class="'warning-' + order.warning_level">
                {{ getWarningLabel(order.warning_level) }}
              </span>
            </td>
            <td :class="{ 'text-danger': order.is_overdue, 'text-warning': order.warning_level === 'approaching' }">
              {{ formatDate(order.due_date) }}
            </td>
            <td>{{ order.current_handler || '-' }}</td>
            <td>
              <span v-if="order.has_required_evidence" class="text-success">齐全</span>
              <span v-else class="text-danger">缺失</span>
            </td>
            <td>
              <div class="row-actions">
                <button class="btn btn-small btn-primary" @click="goToDetail(order.id)">详情</button>
              </div>
            </td>
          </tr>
          <tr v-if="orders.length === 0">
            <td colspan="11" style="text-align: center; padding: 40px; color: #c0c4cc">
              暂无数据
            </td>
          </tr>
        </tbody>
      </table>
      
      <div class="pagination">
        <button class="pagination-btn" :disabled="page <= 1" @click="changePage(page - 1)">上一页</button>
        <span class="page-info">第 {{ page }} 页 / 共 {{ totalPages }} 页</span>
        <button class="pagination-btn" :disabled="page >= totalPages" @click="changePage(page + 1)">下一页</button>
      </div>
    </div>
    
    <div v-if="showBatchModal" class="modal-overlay" @click.self="showBatchModal = false">
      <div class="modal">
        <div class="modal-header">
          <div class="modal-title">批量处理</div>
          <button class="modal-close" @click="showBatchModal = false">×</button>
        </div>
        <div class="modal-body">
          <p>已选择 <strong>{{ selectedIds.length }}</strong> 条单据</p>
          
          <div class="form-item mt-20">
            <label class="form-label">操作类型</label>
            <select v-model="batchAction" class="form-select">
              <option v-for="opt in batchActionOptions" :key="opt.value" :value="opt.value">
                {{ opt.label }}
              </option>
            </select>
          </div>
          
          <div class="form-item">
            <label class="form-label">备注</label>
            <textarea v-model="batchRemark" class="form-input" rows="3" placeholder="请输入备注信息"></textarea>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn" @click="showBatchModal = false">取消</button>
          <button class="btn btn-primary" @click="confirmBatchProcess" :disabled="!batchAction">
            确认处理
          </button>
        </div>
      </div>
    </div>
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

const orders = ref<any[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(20)
const selectedIds = ref<number[]>([])
const batchResult = ref<any[]>([])

const filters = ref({
  status: '',
  warning: '',
  keyword: ''
})

const showBatchModal = ref(false)
const batchAction = ref('')
const batchRemark = ref('')

const totalPages = computed(() => Math.ceil(total.value / pageSize.value) || 1)
const isAllSelected = computed(() => {
  const processable = orders.value.filter(o => canBatchProcessOrder(o))
  return processable.length > 0 && processable.every(o => selectedIds.value.includes(o.id))
})

const canBatchProcess = computed(() => {
  return true
})

const batchActionOptions = computed(() => {
  const role = authStore.userRole
  const options: any[] = []
  
  if (role === 'advisor') {
    options.push({ value: 'submit_review', label: '提交复核' })
    options.push({ value: 'supplement_evidence', label: '标记材料齐全' })
  }
  if (role === 'compliance') {
    options.push({ value: 'compliance_pass', label: '合规通过' })
    options.push({ value: 'return_supplement', label: '退回补正' })
  }
  if (role === 'manager') {
    options.push({ value: 'manager_pass', label: '经理办结' })
    options.push({ value: 'manager_return', label: '退回合规' })
  }
  
  return options
})

const batchAllSuccess = computed(() => {
  return batchResult.value.every((r: any) => r.success)
})

const batchSuccessCount = computed(() => {
  return batchResult.value.filter((r: any) => r.success).length
})

const batchFailCount = computed(() => {
  return batchResult.value.filter((r: any) => !r.success).length
})

onMounted(() => {
  if (route.query.status) {
    filters.value.status = route.query.status as string
  }
  loadOrders()
})

function canBatchProcessOrder(order: any) {
  if (order.status === 'completed') return false
  
  const role = authStore.userRole
  if (role === 'advisor' && order.status === 'pending_supplement' && order.advisor === authStore.user?.username) {
    return true
  }
  if (role === 'compliance' && order.status === 'under_review') {
    return true
  }
  if (role === 'manager' && order.status === 'under_review' && order.compliance) {
    return true
  }
  
  return false
}

async function loadOrders() {
  try {
    const params = {
      page: page.value,
      page_size: pageSize.value,
      status: filters.value.status,
      warning: filters.value.warning,
      keyword: filters.value.keyword
    }
    
    const data: any = await apiGet('/orders', params)
    orders.value = data.list
    total.value = data.total
  } catch (error) {
    console.error('加载订单列表失败', error)
  }
}

function resetFilters() {
  filters.value = {
    status: '',
    warning: '',
    keyword: ''
  }
  page.value = 1
  loadOrders()
}

function refreshList() {
  selectedIds.value = []
  batchResult.value = []
  loadOrders()
}

function changePage(newPage: number) {
  page.value = newPage
  loadOrders()
}

function toggleSelect(id: number) {
  const index = selectedIds.value.indexOf(id)
  if (index > -1) {
    selectedIds.value.splice(index, 1)
  } else {
    selectedIds.value.push(id)
  }
}

function toggleSelectAll() {
  if (isAllSelected.value) {
    selectedIds.value = []
  } else {
    orders.value.forEach(order => {
      if (canBatchProcessOrder(order) && !selectedIds.value.includes(order.id)) {
        selectedIds.value.push(order.id)
      }
    })
  }
}

function handleBatchProcess() {
  if (selectedIds.value.length === 0) return
  batchAction.value = ''
  batchRemark.value = ''
  showBatchModal.value = true
}

async function confirmBatchProcess() {
  if (!batchAction.value) return
  
  try {
    const data: any = await apiPost('/orders/batch', {
      order_ids: selectedIds.value,
      action: batchAction.value,
      remark: batchRemark.value
    })
    
    batchResult.value = data.results
    showBatchModal.value = false
    selectedIds.value = []
    loadOrders()
  } catch (error: any) {
    console.error('批量处理失败', error)
  }
}

function goToCreate() {
  router.push('/orders/create')
}

function goToDetail(id: number) {
  router.push(`/orders/${id}`)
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

function formatDate(date: string) {
  return dayjs(date).format('YYYY-MM-DD')
}
</script>

<style scoped>
.row-selected {
  background: #ecf5ff !important;
}
</style>
