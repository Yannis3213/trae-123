<template>
  <div class="dashboard-page">
    <h2 class="page-title">工作台</h2>

    <el-row :gutter="20" class="stat-cards">
      <el-col :xs="12" :sm="12" :md="6">
        <div class="stat-card card-pending">
          <div class="stat-icon">
            <el-icon :size="32"><Clock /></el-icon>
          </div>
          <div class="stat-content">
            <div class="stat-num">{{ orderStore.pendingCount }}</div>
            <div class="stat-label">待分派</div>
          </div>
        </div>
      </el-col>
      <el-col :xs="12" :sm="12" :md="6">
        <div class="stat-card card-transferred">
          <div class="stat-icon">
            <el-icon :size="32"><Switch /></el-icon>
          </div>
          <div class="stat-content">
            <div class="stat-num">{{ orderStore.assignedCount }}</div>
            <div class="stat-label">已转办</div>
          </div>
        </div>
      </el-col>
      <el-col :xs="12" :sm="12" :md="6">
        <div class="stat-card card-reviewed">
          <div class="stat-icon">
            <el-icon :size="32"><CircleCheck /></el-icon>
          </div>
          <div class="stat-content">
            <div class="stat-num">{{ orderStore.visitedCount }}</div>
            <div class="stat-label">已回访</div>
          </div>
        </div>
      </el-col>
      <el-col :xs="12" :sm="12" :md="6">
        <div class="stat-card card-warning">
          <div class="stat-icon">
            <el-icon :size="32"><Warning /></el-icon>
          </div>
          <div class="stat-content">
            <div class="stat-num">
              <span class="num-warning">{{ orderStore.warningCount }}</span>
              <span class="num-sep">/</span>
              <span class="num-danger">{{ orderStore.overdueCount }}</span>
            </div>
            <div class="stat-label">临期 / 逾期</div>
          </div>
        </div>
      </el-col>
    </el-row>

    <el-row :gutter="20" class="dashboard-content">
      <el-col :xs="24" :md="14">
        <div class="card">
          <div class="section-title">处理进度概览</div>
          <el-alert
            type="info"
            :closable="false"
            show-icon
            style="margin-bottom: 20px"
          >
            <template #title>
              <strong>状态流转说明</strong>
            </template>
            <p style="margin: 8px 0 0 0; line-height: 1.8">
              <el-tag type="info" size="small" style="margin-right: 8px">待分派</el-tag>
              运营专员初始队列 → 分派给仓配主管 →
              <el-tag type="warning" size="small" style="margin: 0 8px">已转办</el-tag>
              仓配主管处理中段（质检入库等）→ 交店铺负责人 →
              <el-tag type="success" size="small" style="margin-left: 8px">已回访</el-tag>
              店铺负责人给出最终意见，流程结束
            </p>
          </el-alert>
          <el-steps :active="3" finish-status="success" align-center>
            <el-step title="待分派" description="运营专员初始队列" />
            <el-step title="已转办" description="仓配主管处理中段" />
            <el-step title="已回访" description="店铺负责人最终确认" />
          </el-steps>
        </div>
      </el-col>
      <el-col :xs="24" :md="10">
        <div class="card">
          <div class="section-title">角色权限说明</div>
          <el-table :data="roleList" size="small" style="width: 100%">
            <el-table-column prop="role" label="角色" width="100" />
            <el-table-column prop="permission" label="权限说明" />
          </el-table>
        </div>
      </el-col>
    </el-row>

    <el-row :gutter="20" class="dashboard-content">
      <el-col :span="24">
        <div class="card">
          <div class="section-title">
            <span>临期/逾期预警列表</span>
            <el-button type="primary" link style="float: right" @click="goToOrders">查看全部</el-button>
          </div>
          <el-table :data="warningOrders" stripe style="width: 100%" v-loading="loading">
            <el-table-column prop="orderNo" label="单据编号" width="160" />
            <el-table-column prop="customer" label="客户" width="140" />
            <el-table-column prop="product" label="商品" />
            <el-table-column label="到期预警" width="100">
              <template #default="{ row }">
                <el-tag :type="getDeadlineType(row.deadline)" effect="dark">
                  {{ getDeadlineText(row.deadline) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="截止时间" width="180">
              <template #default="{ row }">
                {{ formatDate(row.deadline) }}
              </template>
            </el-table-column>
            <el-table-column label="操作" width="100">
              <template #default="{ row }">
                <el-button type="primary" link @click="viewDetail(row.id)">查看</el-button>
              </template>
            </el-table-column>
          </el-table>
        </div>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useOrderStore } from '@/stores/order'
import { getDeadlineStatus, getDeadlineStatusText, getDeadlineStatusType, formatDate } from '@/utils/date'
import dayjs from 'dayjs'

const router = useRouter()
const orderStore = useOrderStore()

const loading = ref(false)

const roleList = [
  { role: '运营专员', permission: '查看待分派列表，可分派单据' },
  { role: '仓配主管', permission: '查看已转办列表，处理中段流程' },
  { role: '店铺负责人', permission: '查看已回访列表，最终确认' }
]

const warningOrders = computed(() => {
  return orderStore.adaptedOrders
    .filter((o) => {
      const status = getDeadlineStatus(o.deadline)
      return status === 'warning' || status === 'overdue'
    })
    .sort((a, b) => dayjs(a.deadline).valueOf() - dayjs(b.deadline).valueOf())
    .slice(0, 10)
})

const getDeadlineType = (date) => getDeadlineStatusType(date)
const getDeadlineText = (date) => getDeadlineStatusText(date)

const goToOrders = () => {
  router.push('/orders')
}

const viewDetail = (id) => {
  router.push(`/orders/${id}`)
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
.dashboard-page {
  padding-bottom: 20px;
}

.page-title {
  font-size: 20px;
  font-weight: 600;
  margin-bottom: 20px;
  color: #303133;
}

.stat-cards {
  margin-bottom: 20px;
}

.stat-card {
  display: flex;
  align-items: center;
  padding: 24px;
  border-radius: 8px;
  color: #fff;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.08);
}

.card-pending {
  background: linear-gradient(135deg, #409eff 0%, #1890ff 100%);
}

.card-transferred {
  background: linear-gradient(135deg, #e6a23c 0%, #fa8c16 100%);
}

.card-reviewed {
  background: linear-gradient(135deg, #67c23a 0%, #52c41a 100%);
}

.card-warning {
  background: linear-gradient(135deg, #f56c6c 0%, #ff4d4f 100%);
}

.stat-icon {
  width: 64px;
  height: 64px;
  background: rgba(255, 255, 255, 0.2);
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-right: 20px;
}

.stat-content {
  flex: 1;
}

.stat-num {
  font-size: 32px;
  font-weight: 600;
  line-height: 1.2;
}

.stat-num .num-warning {
  color: #ffe58f;
}

.stat-num .num-sep {
  margin: 0 6px;
  opacity: 0.6;
}

.stat-num .num-danger {
  color: #fff1f0;
}

.stat-label {
  font-size: 14px;
  opacity: 0.9;
  margin-top: 4px;
}

.dashboard-content {
  margin-bottom: 20px;
}

.card {
  background: #fff;
  border-radius: 8px;
  padding: 20px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
  height: 100%;
}

.section-title {
  font-size: 16px;
  font-weight: 600;
  margin-bottom: 16px;
  color: #303133;
  padding-left: 10px;
  border-left: 3px solid #409eff;
}
</style>
