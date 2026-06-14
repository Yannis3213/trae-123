<template>
  <div class="order-list-page">
    <h2 class="page-title">退货处理单</h2>

    <div class="filter-bar">
      <el-form :inline="true" :model="filters" class="filter-form">
        <el-form-item label="状态">
          <el-select v-model="filters.status" placeholder="全部状态" clearable style="width: 140px">
            <el-option label="待分派" value="pending_assign" />
            <el-option label="已转办" value="assigned" />
            <el-option label="已回访" value="visited" />
          </el-select>
        </el-form-item>
        <el-form-item label="优先级">
          <el-select v-model="filters.priority" placeholder="全部优先级" clearable style="width: 120px">
            <el-option label="高" value="high" />
            <el-option label="中" value="medium" />
            <el-option label="低" value="low" />
          </el-select>
        </el-form-item>
        <el-form-item label="异常">
          <el-select v-model="filters.exception" placeholder="全部" clearable style="width: 120px">
            <el-option label="仅异常" value="1" />
          </el-select>
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="filters.keyword"
            placeholder="单据编号/客户/商品"
            clearable
            style="width: 240px"
            @keyup.enter="handleSearch"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">
            <el-icon><Search /></el-icon>
            查询
          </el-button>
          <el-button @click="handleReset">
            <el-icon><Refresh /></el-icon>
            重置
          </el-button>
        </el-form-item>
      </el-form>
    </div>

    <div class="table-wrapper">
      <div class="batch-actions" v-if="selectedIds.length > 0">
        <span class="selected-count">已选择 <strong>{{ selectedIds.length }}</strong> 项</span>
        <el-button type="primary" @click="openAssignDialog" :disabled="!canAssign">
          <el-icon><Switch /></el-icon>
          批量分派/转办
        </el-button>
        <el-button @click="clearSelection">取消选择</el-button>
      </div>

      <div class="deadline-group-tags">
        <el-tag
          :class="activeGroup === '' ? 'active' : ''"
          class="group-tag"
          @click="setActiveGroup('')"
        >
          全部
        </el-tag>
        <el-tag
          type="success"
          effect="dark"
          :class="activeGroup === 'normal' ? 'active' : ''"
          class="group-tag"
          @click="setActiveGroup('normal')"
        >
          正常 ({{ groupCount.normal }})
        </el-tag>
        <el-tag
          type="warning"
          effect="dark"
          :class="activeGroup === 'warning' ? 'active' : ''"
          class="group-tag"
          @click="setActiveGroup('warning')"
        >
          临期 ({{ groupCount.warning }}) - 3天内
        </el-tag>
        <el-tag
          type="danger"
          effect="dark"
          :class="activeGroup === 'overdue' ? 'active' : ''"
          class="group-tag"
          @click="setActiveGroup('overdue')"
        >
          逾期 ({{ groupCount.overdue }})
        </el-tag>
      </div>

      <el-table
        ref="tableRef"
        :data="displayOrders"
        stripe
        border
        style="width: 100%; margin-top: 16px"
        v-loading="loading"
        @selection-change="handleSelectionChange"
      >
        <el-table-column type="selection" width="50" align="center" />
        <el-table-column prop="orderNo" label="单据编号" width="160" fixed="left">
          <template #default="{ row }">
            <el-button type="primary" link @click="viewDetail(row.id)">{{ row.orderNo }}</el-button>
          </template>
        </el-table-column>
        <el-table-column prop="customer" label="客户" width="140" />
        <el-table-column prop="product" label="商品" min-width="140" show-overflow-tooltip />
        <el-table-column prop="amount" label="金额" width="100" align="right">
          <template #default="{ row }">
            ¥{{ Number(row.amount).toLocaleString() }}
          </template>
        </el-table-column>
        <el-table-column label="优先级" width="80" align="center">
          <template #default="{ row }">
            <el-tag :type="getPriorityType(row.priority)" effect="dark">{{ row.priorityText }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="getStatusType(row.status)">{{ row.statusText }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="currentHandlerText" label="处理角色" width="110" />
        <el-table-column prop="handler" label="当前处理人" width="110" />
        <el-table-column label="截止时间" width="140" align="center">
          <template #default="{ row }">
            <div>
              <el-tag :type="getDeadlineType(row.deadline)" effect="dark" size="small">
                {{ getDeadlineText(row.deadline) }}
              </el-tag>
              <div style="margin-top: 4px; font-size: 12px; color: #909399">{{ formatDate(row.deadline) }}</div>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="异常标签" width="110" align="center">
          <template #default="{ row }">
            <el-tag v-if="row.exception_tag" type="danger" size="small">{{ row.exception_tag }}</el-tag>
            <span v-else style="color: #c0c4cc">-</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="160" fixed="right" align="center">
          <template #default="{ row }">
            <el-button type="primary" link size="small" @click="viewDetail(row.id)">详情</el-button>
            <el-button
              v-if="row.status === 'pending_assign'"
              type="warning"
              link
              size="small"
              @click="openSingleAssign(row)"
            >
              分派
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <el-dialog
      v-model="assignDialogVisible"
      :title="assignDialogTitle"
      width="480px"
    >
      <el-alert
        v-if="assignDialogMode === 'batch'"
        :title="`将对 ${selectedIds.length} 条单据执行分派操作`"
        type="warning"
        :closable="false"
        show-icon
        style="margin-bottom: 20px"
      />
      <el-form :model="assignForm" label-width="100px">
        <el-form-item label="转办给">
          <el-input v-model="assignForm.handler" placeholder="请输入处理人姓名" style="width: 100%" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="assignDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="assignLoading" @click="handleAssign">确认分派</el-button>
      </template>
    </el-dialog>

    <BatchResultDialog
      v-model="resultDialogVisible"
      :results="batchResults"
      :operation-title="'批量分派结果'"
    />
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useOrderStore } from '@/stores/order'
import { getDeadlineStatus, getDeadlineStatusText, getDeadlineStatusType } from '@/utils/date'
import { formatDate } from '@/utils/date'
import BatchResultDialog from '@/components/BatchResultDialog.vue'

const router = useRouter()
const orderStore = useOrderStore()

const tableRef = ref(null)
const loading = ref(false)
const filters = reactive({
  status: '',
  priority: '',
  exception: '',
  keyword: ''
})
const selectedIds = ref([])
const activeGroup = ref('')

const assignDialogVisible = ref(false)
const assignDialogMode = ref('batch')
const assignLoading = ref(false)
const assignForm = reactive({
  handler: ''
})
const singleAssignRow = ref(null)

const resultDialogVisible = ref(false)
const batchResults = ref([])

const assignDialogTitle = computed(() => {
  return assignDialogMode.value === 'batch' ? '批量分派/转办' : '分派单据'
})

const adaptedOrders = computed(() => orderStore.adaptedOrders)

const canAssign = computed(() => {
  return selectedIds.value.some((id) => {
    const order = adaptedOrders.value.find((o) => o.id === id)
    return order && order.status === 'pending_assign'
  })
})

const filteredOrders = computed(() => {
  return adaptedOrders.value.filter((order) => {
    if (filters.status && order.status !== filters.status) return false
    if (filters.priority && order.priority !== filters.priority) return false
    if (filters.exception === '1' && !order.exception_tag) return false
    if (filters.keyword) {
      const kw = filters.keyword.toLowerCase()
      if (
        !order.orderNo.toLowerCase().includes(kw) &&
        !order.customer.toLowerCase().includes(kw) &&
        !order.product.toLowerCase().includes(kw)
      ) {
        return false
      }
    }
    return true
  })
})

const groupCount = computed(() => {
  const counts = { normal: 0, warning: 0, overdue: 0 }
  for (const order of filteredOrders.value) {
    const status = getDeadlineStatus(order.deadline)
    if (counts[status] !== undefined) counts[status]++
  }
  return counts
})

const displayOrders = computed(() => {
  if (!activeGroup.value) return filteredOrders.value
  return filteredOrders.value.filter((o) => getDeadlineStatus(o.deadline) === activeGroup.value)
})

const getPriorityType = (priority) => {
  const map = { high: 'danger', medium: 'warning', low: 'info' }
  return map[priority] || 'info'
}

const getStatusType = (status) => {
  const map = { pending_assign: 'info', assigned: 'warning', visited: 'success' }
  return map[status] || 'info'
}

const getDeadlineType = (date) => getDeadlineStatusType(date)
const getDeadlineText = (date) => getDeadlineStatusText(date)

const handleSearch = async () => {
  orderStore.setFilters(filters)
  loading.value = true
  try {
    await orderStore.fetchOrders(filters)
  } finally {
    loading.value = false
  }
}

const handleReset = async () => {
  filters.status = ''
  filters.priority = ''
  filters.exception = ''
  filters.keyword = ''
  orderStore.resetFilters()
  loading.value = true
  try {
    await orderStore.fetchOrders()
  } finally {
    loading.value = false
  }
}

const handleSelectionChange = (selection) => {
  selectedIds.value = selection.map((item) => item.id)
  orderStore.setSelectedIds(selectedIds.value)
}

const clearSelection = () => {
  if (tableRef.value) tableRef.value.clearSelection()
}

const setActiveGroup = (group) => {
  activeGroup.value = group
}

const viewDetail = (id) => {
  router.push(`/orders/${id}`)
}

const openAssignDialog = () => {
  assignDialogMode.value = 'batch'
  assignForm.handler = ''
  assignDialogVisible.value = true
}

const openSingleAssign = (row) => {
  assignDialogMode.value = 'single'
  singleAssignRow.value = row
  assignForm.handler = ''
  assignDialogVisible.value = true
}

const handleAssign = async () => {
  if (!assignForm.handler) {
    ElMessage.warning('请输入处理人')
    return
  }
  let ids = []
  if (assignDialogMode.value === 'batch') {
    ids = selectedIds.value
  } else {
    ids = [singleAssignRow.value.id]
  }
  assignLoading.value = true
  try {
    const results = await orderStore.assignOrders(ids, assignForm.handler)
    batchResults.value = results
    resultDialogVisible.value = true
    assignDialogVisible.value = false
    clearSelection()
  } catch (e) {
    ElMessage.error(e?.message || '操作失败')
  } finally {
    assignLoading.value = false
  }
}

onMounted(async () => {
  loading.value = true
  try {
    await orderStore.fetchOrders()
    await orderStore.fetchStatistics()
  } finally {
    loading.value = false
  }
})
</script>

<style scoped>
.order-list-page {
  padding-bottom: 20px;
}

.page-title {
  font-size: 20px;
  font-weight: 600;
  margin-bottom: 20px;
  color: #303133;
}

.filter-bar {
  background: #fff;
  border-radius: 8px;
  padding: 20px;
  margin-bottom: 16px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
}

.filter-form {
  margin: 0;
}

.table-wrapper {
  background: #fff;
  border-radius: 8px;
  padding: 20px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
}

.batch-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  background-color: #ecf5ff;
  border-radius: 4px;
  margin-bottom: 16px;
}

.selected-count {
  color: #409eff;
  font-size: 14px;
}

.selected-count strong {
  font-size: 16px;
  margin: 0 4px;
}

.deadline-group-tags {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}

.group-tag {
  cursor: pointer;
  user-select: none;
  transition: all 0.2s;
}

.group-tag.active {
  transform: scale(1.05);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
}
</style>
