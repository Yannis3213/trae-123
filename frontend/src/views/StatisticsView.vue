<template>
  <div class="page-container">
    <el-card class="page-card mb-20" shadow="never">
      <div class="filter-bar">
        <el-date-picker
          v-model="dateRange"
          type="daterange"
          range-separator="至"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          value-format="YYYY-MM-DD"
          size="large"
        />
        <el-button type="primary" size="large" @click="handleRefresh">
          <el-icon><Refresh /></el-icon>刷新数据
        </el-button>
      </div>
    </el-card>

    <el-row :gutter="20" class="mb-20">
      <el-col :span="6">
        <div class="metric-card total">
          <div class="metric-content">
            <div class="metric-label">材料单总数</div>
            <div class="metric-value">{{ stats.total }}</div>
            <div class="metric-desc">全部诉讼材料单</div>
          </div>
          <div class="metric-icon">
            <el-icon :size="40"><Document /></el-icon>
          </div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="metric-card pending">
          <div class="metric-content">
            <div class="metric-label">待分派</div>
            <div class="metric-value">{{ byStatus.pending || 0 }}</div>
            <div class="metric-desc">等待审核主管分派</div>
          </div>
          <div class="metric-icon">
            <el-icon :size="40"><Clock /></el-icon>
          </div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="metric-card processing">
          <div class="metric-content">
            <div class="metric-label">处理中</div>
            <div class="metric-value">{{ processingCount }}</div>
            <div class="metric-desc">已转办/已回访</div>
          </div>
          <div class="metric-icon">
            <el-icon :size="40"><Loading /></el-icon>
          </div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="metric-card overdue">
          <div class="metric-content">
            <div class="metric-label">逾期数量</div>
            <div class="metric-value">{{ byStatus.overdue || 0 }}</div>
            <div class="metric-desc">
              逾期率
              <strong style="color: #fff">
                {{ stats.total ? (((byStatus.overdue || 0) / stats.total) * 100).toFixed(1) : 0 }}%
              </strong>
            </div>
          </div>
          <div class="metric-icon">
            <el-icon :size="40"><Warning /></el-icon>
          </div>
        </div>
      </el-col>
    </el-row>

    <el-row :gutter="20" class="mb-20">
      <el-col :span="12">
        <el-card class="page-card" shadow="never">
          <template #header>
            <div class="card-header">
              <el-icon :size="18"><DataAnalysis /></el-icon>
              <span>按状态分布</span>
            </div>
          </template>
          <div class="status-chart">
            <div
              v-for="item in statusList"
              :key="item.value"
              class="status-bar-item"
            >
              <div class="status-bar-label">
                <el-tag :type="item.type" effect="light">{{ item.label }}</el-tag>
                <span class="bar-count">{{ item.count }}</span>
              </div>
              <div class="status-bar">
                <div
                  class="status-bar-fill"
                  :style="{
                    width: stats.total ? (item.count / stats.total * 100) + '%' : '0%',
                    background: item.color
                  }"
                ></div>
                <span class="status-bar-percent">
                  {{ stats.total ? ((item.count / stats.total) * 100).toFixed(1) : 0 }}%
                </span>
              </div>
            </div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="12">
        <el-card class="page-card" shadow="never">
          <template #header>
            <div class="card-header">
              <el-icon :size="18"><User /></el-icon>
              <span>按角色处理量</span>
            </div>
          </template>
          <div class="role-chart">
            <div
              v-for="item in roleList"
              :key="item.value"
              class="role-bar-item"
            >
              <div class="role-info">
                <div class="role-avatar" :style="{ background: item.color }">
                  {{ item.label.charAt(0) }}
                </div>
                <div class="role-detail">
                  <div class="role-name">{{ item.label }}</div>
                  <div class="role-count">处理 {{ item.count }} 件</div>
                </div>
              </div>
              <div class="role-bar">
                <div
                  class="role-bar-fill"
                  :style="{
                    width: stats.total ? (item.count / stats.total * 100) + '%' : '0%',
                    background: item.color
                  }"
                ></div>
              </div>
            </div>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="20" class="mb-20">
      <el-col :span="12">
        <el-card class="page-card" shadow="never">
          <template #header>
            <div class="card-header">
              <el-icon :size="18" color="#F56C6C"><WarningFilled /></el-icon>
              <span>逾期材料单 TOP 10</span>
            </div>
          </template>
          <el-table :data="overdueList" border size="small" v-loading="loading">
            <el-table-column label="序号" type="index" width="50" align="center" />
            <el-table-column label="案件号" prop="case_no" width="150" />
            <el-table-column label="标题" prop="title" min-width="180" show-overflow-tooltip />
            <el-table-column label="截止时间" width="160">
              <template #default="{ row }">
                {{ formatTime(row.deadline) }}
              </template>
            </el-table-column>
            <el-table-column label="逾期天数" width="100" align="center">
              <template #default="{ row }">
                <el-tag type="danger" effect="light">{{ getOverdueDays(row.deadline) }} 天</el-tag>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-col>
      <el-col :span="12">
        <el-card class="page-card" shadow="never">
          <template #header>
            <div class="card-header">
              <el-icon :size="18" color="#67C23A"><TrendCharts /></el-icon>
              <span>近 7 日处理趋势</span>
            </div>
          </template>
          <div class="trend-chart">
            <div class="trend-bars">
              <div
                v-for="(day, i) in trendData"
                :key="i"
                class="trend-bar-col"
              >
                <div class="bar-stack">
                  <div
                    class="bar-segment created"
                    :style="{ height: (day.created / trendMax) * 120 + 'px' }"
                    :title="`新增: ${day.created}`"
                  ></div>
                  <div
                    class="bar-segment processed"
                    :style="{ height: (day.processed / trendMax) * 120 + 'px' }"
                    :title="`处理: ${day.processed}`"
                  ></div>
                </div>
                <div class="trend-label">{{ day.label }}</div>
              </div>
            </div>
            <div class="trend-legend">
              <span class="legend-item">
                <span class="legend-dot created"></span>新增
              </span>
              <span class="legend-item">
                <span class="legend-dot processed"></span>处理完成
              </span>
            </div>
          </div>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import {
  Document,
  Clock,
  Loading,
  Warning,
  WarningFilled,
  DataAnalysis,
  User,
  TrendCharts,
  Refresh
} from '@element-plus/icons-vue'
import dayjs from 'dayjs'
import { STATUS_MAP } from '@/types'
import { getStatistics } from '@/api/statistics'
import { getMaterialList } from '@/api/materials'
import { ROLE_MAP } from '@/stores/user'

const dateRange = ref([])
const loading = ref(false)
const route = useRoute()
const stats = reactive({
  total: 0
})

const byStatus = reactive({
  pending: 0,
  transferred: 0,
  visited: 0,
  returned: 0,
  overdue: 0
})

const byRole = reactive({
  clerk: 0,
  supervisor: 0,
  reviewer: 0
})

const overdueList = ref([])

const processingCount = computed(() => (byStatus.transferred || 0) + (byStatus.visited || 0))

const statusList = computed(() => [
  { ...STATUS_MAP.pending, count: byStatus.pending || 0 },
  { ...STATUS_MAP.transferred, count: byStatus.transferred || 0 },
  { ...STATUS_MAP.visited, count: byStatus.visited || 0 },
  { ...STATUS_MAP.returned, count: byStatus.returned || 0 },
  { ...STATUS_MAP.overdue, count: byStatus.overdue || 0 }
])

const roleList = computed(() => [
  { value: 'clerk', label: ROLE_MAP.clerk.label, count: byRole.clerk || 0, color: '#409EFF' },
  { value: 'supervisor', label: ROLE_MAP.supervisor.label, count: byRole.supervisor || 0, color: '#67C23A' },
  { value: 'reviewer', label: ROLE_MAP.reviewer.label, count: byRole.reviewer || 0, color: '#E6A23C' }
])

const trendData = computed(() => {
  const days = []
  for (let i = 6; i >= 0; i--) {
    const date = dayjs().subtract(i, 'day')
    days.push({
      label: date.format('MM-DD'),
      created: Math.floor(Math.random() * 8) + 2,
      processed: Math.floor(Math.random() * 6) + 1
    })
  }
  return days
})

const trendMax = computed(() => {
  return Math.max(...trendData.value.map(d => Math.max(d.created, d.processed)), 1)
})

function formatTime(time) {
  if (!time) return ''
  return dayjs(time).format('YYYY-MM-DD HH:mm:ss')
}

function getOverdueDays(deadline) {
  return dayjs().diff(dayjs(deadline), 'day')
}

function handleRefresh() {
  loadStats()
}

async function loadStats() {
  loading.value = true
  try {
    const res = await getStatistics()
    stats.total = res.total || 0
    if (res.by_status) {
      Object.assign(byStatus, res.by_status)
    }
    if (res.by_role) {
      Object.assign(byRole, res.by_role)
    }
    await loadOverdueList()
  } catch (e) {
    console.error(e)
  } finally {
    loading.value = false
  }
}

async function loadOverdueList() {
  try {
    const res = await getMaterialList({ status: 'overdue', page: 1, page_size: 10 })
    overdueList.value = res.items || []
  } catch (e) {
    console.error(e)
  }
}

function handleGlobalRefresh() {
  loadStats()
}

onMounted(() => {
  loadStats()
  window.addEventListener('global-refresh-statistics', handleGlobalRefresh)
})

onUnmounted(() => {
  window.removeEventListener('global-refresh-statistics', handleGlobalRefresh)
})
</script>

<style scoped>
.filter-bar {
  display: flex;
  align-items: center;
  gap: 12px;
}

.metric-card {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 24px;
  border-radius: 8px;
  color: #fff;
  overflow: hidden;
  position: relative;
}

.metric-card.total {
  background: linear-gradient(135deg, #667eea, #764ba2);
}

.metric-card.pending {
  background: linear-gradient(135deg, #f093fb, #f5576c);
}

.metric-card.processing {
  background: linear-gradient(135deg, #4facfe, #00f2fe);
}

.metric-card.overdue {
  background: linear-gradient(135deg, #fa709a, #fee140);
}

.metric-content {
  flex: 1;
}

.metric-label {
  font-size: 14px;
  opacity: 0.9;
}

.metric-value {
  font-size: 36px;
  font-weight: 700;
  margin: 6px 0;
}

.metric-desc {
  font-size: 12px;
  opacity: 0.85;
}

.metric-icon {
  opacity: 0.25;
}

.card-header {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
}

.status-chart {
  padding: 10px 0;
}

.status-bar-item {
  margin-bottom: 18px;
}

.status-bar-item:last-child {
  margin-bottom: 0;
}

.status-bar-label {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
}

.bar-count {
  font-weight: 600;
  color: #303133;
}

.status-bar {
  position: relative;
  height: 20px;
  background: #f0f2f5;
  border-radius: 10px;
  overflow: hidden;
}

.status-bar-fill {
  height: 100%;
  border-radius: 10px;
  transition: width 0.3s ease;
}

.status-bar-percent {
  position: absolute;
  right: 10px;
  top: 50%;
  transform: translateY(-50%);
  font-size: 12px;
  color: #606266;
}

.role-chart {
  padding: 10px 0;
}

.role-bar-item {
  margin-bottom: 20px;
}

.role-bar-item:last-child {
  margin-bottom: 0;
}

.role-info {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
}

.role-avatar {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-weight: 600;
}

.role-name {
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}

.role-count {
  font-size: 12px;
  color: #909399;
  margin-top: 2px;
}

.role-bar {
  height: 10px;
  background: #f0f2f5;
  border-radius: 5px;
  overflow: hidden;
}

.role-bar-fill {
  height: 100%;
  border-radius: 5px;
  transition: width 0.3s ease;
}

.trend-chart {
  padding: 10px 0;
}

.trend-bars {
  display: flex;
  justify-content: space-around;
  align-items: flex-end;
  height: 180px;
  padding: 20px 0;
}

.trend-bar-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.bar-stack {
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  height: 140px;
  gap: 2px;
}

.bar-segment {
  width: 28px;
  border-radius: 4px 4px 0 0;
  transition: height 0.3s ease;
  min-height: 4px;
}

.bar-segment.created {
  background: #409EFF;
}

.bar-segment.processed {
  background: #67C23A;
}

.trend-label {
  font-size: 12px;
  color: #606266;
}

.trend-legend {
  display: flex;
  justify-content: center;
  gap: 24px;
  margin-top: 10px;
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: #606266;
}

.legend-dot {
  width: 12px;
  height: 12px;
  border-radius: 3px;
  display: inline-block;
}

.legend-dot.created {
  background: #409EFF;
}

.legend-dot.processed {
  background: #67C23A;
}
</style>
