<template>
  <div>
    <div class="page-header">
      <div>
        <h2 class="page-title">工作台</h2>
        <p class="text-muted">欢迎回来，{{ authStore.userName }}，今天是 {{ currentDate }}</p>
      </div>
      <div class="flex gap-10">
        <button v-if="authStore.userRole === 'advisor'" class="btn btn-primary" @click="goToCreate">
          + 新建投顾服务单
        </button>
      </div>
    </div>
    
    <div class="stats-grid mb-20">
      <div class="stat-card info">
        <div class="stat-value">{{ statistics.pending_supplement || 0 }}</div>
        <div class="stat-label">待补正</div>
      </div>
      <div class="stat-card warning">
        <div class="stat-value">{{ statistics.under_review || 0 }}</div>
        <div class="stat-label">复核中</div>
      </div>
      <div class="stat-card success">
        <div class="stat-value">{{ statistics.completed || 0 }}</div>
        <div class="stat-label">已办结</div>
      </div>
      <div class="stat-card danger">
        <div class="stat-value">{{ statistics.overdue || 0 }}</div>
        <div class="stat-label">已逾期</div>
      </div>
    </div>
    
    <div class="card">
      <div class="flex-between mb-20">
        <h3>到期预警队列</h3>
        <button class="btn btn-small" @click="goToWarnings">查看全部 →</button>
      </div>
      
      <div class="warning-sections">
        <div class="warning-section overdue">
          <div class="warning-header">
            <span class="warning-badge overdue">逾期</span>
            <span class="warning-count">{{ warnings.overdue_count || 0 }} 笔</span>
          </div>
          <div class="warning-list">
            <div v-if="!warnings.overdue?.length" class="empty">暂无逾期单据</div>
            <div 
              v-for="item in warnings.overdue?.slice(0, 3)" 
              :key="item.id" 
              class="warning-item"
              @click="goToDetail(item.id)"
            >
              <div class="warning-order-no">{{ item.order_no }}</div>
              <div class="warning-customer">{{ item.customer_name }}</div>
              <div class="warning-due text-danger">
                已逾期 {{ getDaysOverdue(item.due_date) }} 天
              </div>
            </div>
          </div>
        </div>
        
        <div class="warning-section approaching">
          <div class="warning-header">
            <span class="warning-badge approaching">临期</span>
            <span class="warning-count">{{ warnings.approaching_count || 0 }} 笔</span>
          </div>
          <div class="warning-list">
            <div v-if="!warnings.approaching?.length" class="empty">暂无临期单据</div>
            <div 
              v-for="item in warnings.approaching?.slice(0, 3)" 
              :key="item.id" 
              class="warning-item"
              @click="goToDetail(item.id)"
            >
              <div class="warning-order-no">{{ item.order_no }}</div>
              <div class="warning-customer">{{ item.customer_name }}</div>
              <div class="warning-due text-warning">
                还剩 {{ getDaysLeft(item.due_date) }} 天
              </div>
            </div>
          </div>
        </div>
        
        <div class="warning-section normal">
          <div class="warning-header">
            <span class="warning-badge normal">正常</span>
            <span class="warning-count">{{ warnings.normal_count || 0 }} 笔</span>
          </div>
          <div class="warning-list">
            <div v-if="!warnings.normal?.length" class="empty">暂无正常单据</div>
            <div 
              v-for="item in warnings.normal?.slice(0, 3)" 
              :key="item.id" 
              class="warning-item"
              @click="goToDetail(item.id)"
            >
              <div class="warning-order-no">{{ item.order_no }}</div>
              <div class="warning-customer">{{ item.customer_name }}</div>
              <div class="warning-due text-success">
                还剩 {{ getDaysLeft(item.due_date) }} 天
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
    
    <div class="card">
      <h3 class="mb-20">快速操作</h3>
      <div class="quick-actions">
        <div class="quick-action" @click="goToOrders('pending_supplement')">
          <div class="qa-icon pending">补</div>
          <div class="qa-text">待我补正</div>
        </div>
        <div class="quick-action" @click="goToOrders('under_review')">
          <div class="qa-icon review">审</div>
          <div class="qa-text">待我复核</div>
        </div>
        <div class="quick-action" @click="goToOrders()">
          <div class="qa-icon all">全</div>
          <div class="qa-text">全部单据</div>
        </div>
        <div class="quick-action" @click="goToWarnings">
          <div class="qa-icon warn">警</div>
          <div class="qa-text">到期预警</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '~/stores/auth'
import { apiGet } from '~/composables/useApi'
import dayjs from 'dayjs'

const router = useRouter()
const authStore = useAuthStore()

const statistics = ref<any>({})
const warnings = ref<any>({})

const currentDate = computed(() => {
  return dayjs().format('YYYY年MM月DD日')
})

onMounted(() => {
  loadStatistics()
  loadWarnings()
})

async function loadStatistics() {
  try {
    const data: any = await apiGet('/statistics')
    statistics.value = data
  } catch (error) {
    console.error('加载统计数据失败', error)
  }
}

async function loadWarnings() {
  try {
    const data: any = await apiGet('/warnings')
    warnings.value = data
  } catch (error) {
    console.error('加载预警数据失败', error)
  }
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

function goToCreate() {
  router.push('/orders/create')
}

function goToDetail(id: number) {
  router.push(`/orders/${id}`)
}

function goToOrders(status?: string) {
  if (status) {
    router.push(`/orders?status=${status}`)
  } else {
    router.push('/orders')
  }
}

function goToWarnings() {
  router.push('/warnings')
}
</script>

<style scoped>
.stats-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;
}

.warning-sections {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
}

.warning-section {
  padding: 16px;
  border-radius: 8px;
  background: #fafafa;
}

.warning-section.overdue {
  border-left: 4px solid #f56c6c;
}

.warning-section.approaching {
  border-left: 4px solid #e6a23c;
}

.warning-section.normal {
  border-left: 4px solid #67c23a;
}

.warning-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

.warning-badge {
  padding: 2px 10px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 500;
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

.warning-count {
  font-size: 13px;
  color: #909399;
}

.warning-list {
  min-height: 100px;
}

.warning-item {
  padding: 10px;
  background: #fff;
  border-radius: 6px;
  margin-bottom: 8px;
  cursor: pointer;
  transition: all 0.3s;
}

.warning-item:hover {
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.warning-order-no {
  font-size: 13px;
  font-weight: 600;
  color: #303133;
  margin-bottom: 4px;
}

.warning-customer {
  font-size: 12px;
  color: #606266;
  margin-bottom: 4px;
}

.warning-due {
  font-size: 12px;
}

.empty {
  text-align: center;
  padding: 20px;
  color: #c0c4cc;
  font-size: 13px;
}

.quick-actions {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;
}

.quick-action {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px;
  border: 1px solid #ebeef5;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.3s;
}

.quick-action:hover {
  border-color: #409eff;
  background: #ecf5ff;
}

.qa-icon {
  width: 40px;
  height: 40px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
  font-weight: 600;
  color: #fff;
}

.qa-icon.pending {
  background: #e6a23c;
}

.qa-icon.review {
  background: #409eff;
}

.qa-icon.all {
  background: #909399;
}

.qa-icon.warn {
  background: #f56c6c;
}

.qa-text {
  font-size: 14px;
  color: #303133;
  font-weight: 500;
}
</style>
