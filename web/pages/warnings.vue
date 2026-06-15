<template>
  <div>
    <div class="page-header">
      <h2 class="page-title">到期预警队列</h2>
      <div class="flex gap-10">
        <button class="btn" @click="loadData">
          ↻ 刷新
        </button>
        <button 
          v-if="canBatchProcess" 
          class="btn btn-warning" 
          @click="handleBatchPush"
          :disabled="overdueCount === 0"
        >
          逾期批量推进 ({{ overdueCount }})
        </button>
      </div>
    </div>
    
    <div class="stats-grid mb-20">
      <div class="stat-card danger">
        <div class="stat-value">{{ warnings.overdue_count || 0 }}</div>
        <div class="stat-label">已逾期</div>
      </div>
      <div class="stat-card warning">
        <div class="stat-value">{{ warnings.approaching_count || 0 }}</div>
        <div class="stat-label">临期（3天内）</div>
      </div>
      <div class="stat-card success">
        <div class="stat-value">{{ warnings.normal_count || 0 }}</div>
        <div class="stat-label">正常</div>
      </div>
    </div>
    
    <div v-if="batchResult.length > 0" class="card">
      <div class="alert" :class="batchAllSuccess ? 'alert-success' : 'alert-warning'">
        <div class="flex-between">
          <div>
            <strong>批量推进结果：</strong>
            成功 {{ batchSuccessCount }} 条，失败 {{ batchFailCount }} 条
          </div>
          <button class="btn btn-small" @click="batchResult = []">关闭</button>
        </div>
      </div>
      
      <div class="batch-result-list mt-20">
        <div v-for="item in batchResult" :key="item.order_id" class="batch-result-item">
          <span class="result-order">单据#{{ item.order_id }}</span>
          <span v-if="item.success" class="text-success">{{ item.message }}</span>
          <span v-else class="text-danger">{{ item.message }}</span>
        </div>
      </div>
    </div>
    
    <div class="warning-groups">
      <div class="card warning-group group-overdue">
        <div class="flex-between mb-20">
          <h3>
            <span class="warning-badge overdue">逾期</span>
            已逾期单据 ({{ warnings.overdue_count || 0 }})
          </h3>
          <button v-if="canBatchProcess && warnings.overdue?.length > 0" class="btn btn-small btn-danger" @click="batchPushOverdue">
            批量推进
          </button>
        </div>
        
        <table>
          <thead>
            <tr>
              <th>单据编号</th>
              <th>客户姓名</th>
              <th>产品名称</th>
              <th>状态</th>
              <th>当前处理人</th>
              <th>到期日期</th>
              <th>逾期天数</th>
              <th>材料</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in warnings.overdue" :key="item.id">
              <td class="text-primary" style="cursor: pointer" @click="goToDetail(item.id)">
                {{ item.order_no }}
              </td>
              <td>{{ item.customer_name }}</td>
              <td>{{ item.product_name }}</td>
              <td>
                <span class="status-tag" :class="'status-' + item.status">
                  {{ getStatusLabel(item.status) }}
                </span>
              </td>
              <td>{{ item.current_handler || '-' }}</td>
              <td class="text-danger">{{ formatDate(item.due_date) }}</td>
              <td class="text-danger">{{ getDaysOverdue(item.due_date) }} 天</td>
              <td>
                <span v-if="item.has_required_evidence" class="text-success">齐全</span>
                <span v-else class="text-danger">缺失</span>
              </td>
              <td>
                <button class="btn btn-small btn-primary" @click="goToDetail(item.id)">办理</button>
              </td>
            </tr>
            <tr v-if="!warnings.overdue?.length">
              <td colspan="9" style="text-align: center; padding: 30px; color: #c0c4cc">
                暂无逾期单据
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      
      <div class="card warning-group group-approaching">
        <div class="flex-between mb-20">
          <h3>
            <span class="warning-badge approaching">临期</span>
            临期单据 - 3天内到期 ({{ warnings.approaching_count || 0 }})
          </h3>
        </div>
        
        <table>
          <thead>
            <tr>
              <th>单据编号</th>
              <th>客户姓名</th>
              <th>产品名称</th>
              <th>状态</th>
              <th>当前处理人</th>
              <th>到期日期</th>
              <th>剩余天数</th>
              <th>材料</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in warnings.approaching" :key="item.id">
              <td class="text-primary" style="cursor: pointer" @click="goToDetail(item.id)">
                {{ item.order_no }}
              </td>
              <td>{{ item.customer_name }}</td>
              <td>{{ item.product_name }}</td>
              <td>
                <span class="status-tag" :class="'status-' + item.status">
                  {{ getStatusLabel(item.status) }}
                </span>
              </td>
              <td>{{ item.current_handler || '-' }}</td>
              <td class="text-warning">{{ formatDate(item.due_date) }}</td>
              <td class="text-warning">{{ getDaysLeft(item.due_date) }} 天</td>
              <td>
                <span v-if="item.has_required_evidence" class="text-success">齐全</span>
                <span v-else class="text-danger">缺失</span>
              </td>
              <td>
                <button class="btn btn-small btn-primary" @click="goToDetail(item.id)">办理</button>
              </td>
            </tr>
            <tr v-if="!warnings.approaching?.length">
              <td colspan="9" style="text-align: center; padding: 30px; color: #c0c4cc">
                暂无临期单据
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      
      <div class="card warning-group group-normal">
        <div class="flex-between mb-20">
          <h3>
            <span class="warning-badge normal">正常</span>
            正常单据 ({{ warnings.normal_count || 0 }})
          </h3>
        </div>
        
        <table>
          <thead>
            <tr>
              <th>单据编号</th>
              <th>客户姓名</th>
              <th>产品名称</th>
              <th>状态</th>
              <th>当前处理人</th>
              <th>到期日期</th>
              <th>剩余天数</th>
              <th>材料</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in warnings.normal?.slice(0, 10)" :key="item.id">
              <td class="text-primary" style="cursor: pointer" @click="goToDetail(item.id)">
                {{ item.order_no }}
              </td>
              <td>{{ item.customer_name }}</td>
              <td>{{ item.product_name }}</td>
              <td>
                <span class="status-tag" :class="'status-' + item.status">
                  {{ getStatusLabel(item.status) }}
                </span>
              </td>
              <td>{{ item.current_handler || '-' }}</td>
              <td>{{ formatDate(item.due_date) }}</td>
              <td>{{ getDaysLeft(item.due_date) }} 天</td>
              <td>
                <span v-if="item.has_required_evidence" class="text-success">齐全</span>
                <span v-else class="text-danger">缺失</span>
              </td>
              <td>
                <button class="btn btn-small btn-primary" @click="goToDetail(item.id)">办理</button>
              </td>
            </tr>
            <tr v-if="!warnings.normal?.length">
              <td colspan="9" style="text-align: center; padding: 30px; color: #c0c4cc">
                暂无正常单据
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '~/stores/auth'
import { apiGet, apiPost } from '~/composables/useApi'
import dayjs from 'dayjs'

const router = useRouter()
const authStore = useAuthStore()

const warnings = ref<any>({})
const batchResult = ref<any[]>([])

const overdueCount = computed(() => warnings.value.overdue_count || 0)

const canBatchProcess = computed(() => {
  const role = authStore.userRole
  return role === 'compliance' || role === 'manager'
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
  loadData()
})

async function loadData() {
  try {
    const data: any = await apiGet('/warnings')
    warnings.value = data
  } catch (error) {
    console.error('加载预警数据失败', error)
  }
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

function formatDate(date: string) {
  return dayjs(date).format('YYYY-MM-DD')
}

function getDaysLeft(dueDate: string) {
  const now = dayjs()
  const due = dayjs(dueDate)
  return due.diff(now, 'day') + 1
}

function getDaysOverdue(dueDate: string) {
  const now = dayjs()
  const due = dayjs(dueDate)
  return now.diff(due, 'day')
}

function handleBatchPush() {
  const overdueIds = warnings.value.overdue?.map((o: any) => o.id) || []
  if (overdueIds.length === 0) return
  batchPush(overdueIds)
}

function batchPushOverdue() {
  const overdueIds = warnings.value.overdue?.map((o: any) => o.id) || []
  if (overdueIds.length === 0) return
  batchPush(overdueIds)
}

async function batchPush(orderIds: number[]) {
  const action = authStore.userRole === 'compliance' ? 'compliance_pass' : 'manager_pass'
  
  try {
    const data: any = await apiPost('/orders/batch', {
      order_ids: orderIds,
      action,
      remark: '逾期批量推进'
    })
    
    batchResult.value = data.results
    loadData()
  } catch (error: any) {
    console.error('批量推进失败', error)
  }
}
</script>

<style scoped>
.warning-badge {
  display: inline-block;
  padding: 2px 10px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 500;
  margin-right: 8px;
}

.warning-badge.overdue {
  background: #fef0f0;
  color: #f56c6c;
}

.warning-badge.approaching {
  background: #fdf6ec;
  color: #e6a23c;
}

.warning-badge.normal {
  background: #f0f9eb;
  color: #67c23a;
}

.warning-group.group-overdue {
  border-left: 4px solid #f56c6c;
}

.warning-group.group-approaching {
  border-left: 4px solid #e6a23c;
}

.warning-group.group-normal {
  border-left: 4px solid #67c23a;
}

.batch-result-list {
  max-height: 200px;
  overflow-y: auto;
}

.batch-result-item {
  display: flex;
  justify-content: space-between;
  padding: 8px 12px;
  background: #f5f7fa;
  border-radius: 4px;
  margin-bottom: 6px;
  font-size: 13px;
}

.result-order {
  font-weight: 500;
  color: #606266;
}
</style>
