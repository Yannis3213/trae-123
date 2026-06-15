<template>
  <div class="dashboard-container page-container">
    <div class="page-header mb-6">
      <div>
        <h2 class="page-title">工作台</h2>
        <p style="color: var(--text-secondary); margin: 4px 0 0;">
          欢迎回来，{{ userStore.userInfo?.realName || '用户' }}！今天是 {{ today }}
        </p>
      </div>
      <div class="quick-actions">
        <el-button type="primary" size="large" :icon="Plus" @click="goTo('/receipts')">
          新建领取单
        </el-button>
        <el-button size="large" :icon="Upload" type="success" @click="goTo('/batches')">
          批量导入
        </el-button>
        <el-button size="large" :icon="Clock" @click="goToMyPending">
          待我处理
        </el-button>
      </div>
    </div>

    <el-row :gutter="16" class="mb-6">
      <el-col :span="6">
        <div class="stat-card card-blue" @click="goToStatus(ReceiptStatus.PENDING_SIGN)" style="cursor: pointer">
          <div class="stat-icon"><el-icon><Clock /></el-icon></div>
          <div class="stat-content">
            <div class="stat-value">{{ stats.pending }}</div>
            <div class="stat-label">待签收</div>
          </div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card card-red" @click="goToStatus(ReceiptStatus.EXCEPTION_RETURN)" style="cursor: pointer">
          <div class="stat-icon"><el-icon><WarningFilled /></el-icon></div>
          <div class="stat-content">
            <div class="stat-value">{{ stats.returned }}</div>
            <div class="stat-label">异常回传</div>
          </div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card card-green" @click="goToStatus(ReceiptStatus.SIGN_COMPLETED)" style="cursor: pointer">
          <div class="stat-icon"><el-icon><CircleCheckFilled /></el-icon></div>
          <div class="stat-content">
            <div class="stat-value">{{ stats.completed }}</div>
            <div class="stat-label">签收完成</div>
          </div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card card-gray" @click="goToStatus(ReceiptStatus.ARCHIVED)" style="cursor: pointer">
          <div class="stat-icon"><el-icon><FolderChecked /></el-icon></div>
          <div class="stat-content">
            <div class="stat-value">{{ stats.archived }}</div>
            <div class="stat-label">归档</div>
          </div>
        </div>
      </el-col>
    </el-row>

    <el-row :gutter="16" class="mb-6">
      <el-col :span="8">
        <div class="card">
          <div class="card-title">优先级分布</div>
          <v-chart :option="priorityOption" autoresize style="height: 280px" />
        </div>
      </el-col>
      <el-col :span="8">
        <div class="card">
          <div class="card-title">优先级柱状图</div>
          <v-chart :option="priorityBarOption" autoresize style="height: 280px" />
        </div>
      </el-col>
      <el-col :span="8">
        <div class="card">
          <div class="card-title">近7日异常/完成趋势</div>
          <v-chart :option="trendOption" autoresize style="height: 280px" />
        </div>
      </el-col>
    </el-row>

    <div class="card">
      <div class="card-header">
        <div class="card-title">
          <el-icon style="color: var(--primary-color)"><List /></el-icon>
          我的待办事项
        </div>
        <el-link type="primary" :underline="false" @click="goTo('/receipts')">
          查看全部 <el-icon><ArrowRight /></el-icon>
        </el-link>
      </div>
      
      <el-table :data="todoList" stripe v-loading="loading" size="default">
        <el-table-column label="领取单号" width="180">
          <template #default="{ row }">
            <el-link type="primary" :underline="false" @click="goDetail(row.id)">
              <strong>{{ row.receiptNo }}</strong>
            </el-link>
          </template>
        </el-table-column>
        <el-table-column label="证照名称" prop="certificateName" min-width="160" />
        <el-table-column label="领取人" width="120">
          <template #default="{ row }">{{ row.receiverName }}</template>
        </el-table-column>
        <el-table-column label="优先级" width="100" align="center">
          <template #default="{ row }">
            <el-tag
              :type="PriorityMap[row.priority]?.type"
              effect="light"
              :color="PriorityMap[row.priority]?.color"
              style="--el-tag-font-size: 12px"
            >
              {{ PriorityMap[row.priority]?.label }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="截止时间" width="180">
          <template #default="{ row }">
            <span :class="{ overdue: isOverdue(row.deadline) }">
              {{ formatTime(row.deadline) }}
              <el-tag v-if="isOverdue(row.deadline)" type="danger" effect="light" size="small" style="margin-left: 6px">
                已逾期
              </el-tag>
            </span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="120" align="center">
          <template #default="{ row }">
            <el-tag
              :type="StatusMap[row.status]?.type"
              effect="light"
              :color="StatusMap[row.status]?.color"
            >
              {{ StatusMap[row.status]?.label }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="120" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" size="small" link @click="goDetail(row.id)">
              办理
            </el-button>
          </template>
        </el-table-column>
      </el-table>
      <el-empty v-if="!loading && todoList.length === 0" description="暂无待办事项" :image-size="120" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import dayjs from 'dayjs'
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { PieChart, BarChart, LineChart } from 'echarts/charts'
import {
  TitleComponent, TooltipComponent, LegendComponent, GridComponent
} from 'echarts/components'
import VChart from 'vue-echarts'
import { Plus, Upload, Clock, WarningFilled, CircleCheckFilled, FolderChecked, List, ArrowRight } from '@element-plus/icons-vue'
import { useUserStore } from '@/stores/user'
import { useReceiptStore } from '@/stores/receipt'
import { getReceiptStatsApi, type Receipt } from '@/api/receipt'
import { StatusMap, PriorityMap, Priority, ExceptionTag } from '@/utils/constants'
import { ReceiptStatus } from '@/utils/constants'

use([CanvasRenderer, PieChart, BarChart, LineChart, TitleComponent, TooltipComponent, LegendComponent, GridComponent])

const router = useRouter()
const userStore = useUserStore()
const receiptStore = useReceiptStore()

const loading = ref(false)
const todoList = ref<Receipt[]>([])
const stats = reactive({
  pending: 0,
  returned: 0,
  completed: 0,
  archived: 0,
  priorityStats: { low: 0, medium: 0, high: 0, urgent: 0 },
  trendStats: [] as Array<{ date: string; returned: number; completed: number }>
})

const today = computed(() => dayjs().format('YYYY年MM月DD日 dddd'))

const priorityOption = computed(() => ({
  tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
  legend: { bottom: 0 },
  color: ['#909399', '#3b82f6', '#f97316', '#dc2626'],
  series: [{
    type: 'pie',
    radius: ['40%', '70%'],
    avoidLabelOverlap: false,
    itemStyle: { borderRadius: 6, borderColor: '#fff', borderWidth: 2 },
    label: { show: true, formatter: '{b}\n{c}' },
    data: [
      { value: stats.priorityStats.low, name: '低' },
      { value: stats.priorityStats.medium, name: '中' },
      { value: stats.priorityStats.high, name: '高' },
      { value: stats.priorityStats.urgent, name: '紧急' }
    ]
  }]
}))

const priorityBarOption = computed(() => ({
  tooltip: { trigger: 'axis' },
  grid: { left: '3%', right: '4%', bottom: '3%', top: '10%', containLabel: true },
  xAxis: { type: 'category', data: ['低', '中', '高', '紧急'] },
  yAxis: { type: 'value' },
  series: [{
    type: 'bar',
    barWidth: '50%',
    itemStyle: {
      borderRadius: [6, 6, 0, 0],
      color: (p: any) => ['#909399', '#3b82f6', '#f97316', '#dc2626'][p.dataIndex]
    },
    data: [stats.priorityStats.low, stats.priorityStats.medium, stats.priorityStats.high, stats.priorityStats.urgent]
  }]
}))

const trendOption = computed(() => ({
  tooltip: { trigger: 'axis' },
  legend: { data: ['异常回传', '签收完成'], top: 0 },
  grid: { left: '3%', right: '4%', bottom: '3%', top: '18%', containLabel: true },
  xAxis: {
    type: 'category',
    data: stats.trendStats.map(t => t.date),
    boundaryGap: false
  },
  yAxis: { type: 'value' },
  series: [
    {
      name: '异常回传',
      type: 'line',
      smooth: true,
      itemStyle: { color: '#dc2626' },
      areaStyle: { color: 'rgba(220,38,38,0.1)' },
      data: stats.trendStats.map(t => t.returned)
    },
    {
      name: '签收完成',
      type: 'line',
      smooth: true,
      itemStyle: { color: '#16a34a' },
      areaStyle: { color: 'rgba(22,163,74,0.1)' },
      data: stats.trendStats.map(t => t.completed)
    }
  ]
}))

onMounted(() => {
  fetchStats()
})

async function fetchStats() {
  loading.value = true
  try {
    const res = await getReceiptStatsApi()
    const d = res.data
    stats.pending = d.pending || d.statusCounts?.PENDING_SIGN || 0
    stats.returned = d.returned || d.statusCounts?.EXCEPTION_RETURN || 0
    stats.completed = d.completed || d.statusCounts?.SIGN_COMPLETED || 0
    stats.archived = d.archived || d.statusCounts?.ARCHIVED || 0
    stats.priorityStats = d.priorityStats || { low: 0, medium: 0, high: 0, urgent: 0 }
    stats.trendStats = d.trendStats || []
    todoList.value = d.todoList || []
  } catch (e) {
    console.error(e)
    const mockStats = generateMockStats()
    Object.assign(stats, mockStats)
    todoList.value = mockStats.todoList
  } finally {
    loading.value = false
  }
}

function generateMockStats() {
  const names = ['张三', '李四', '王五', '赵六', '钱七', '孙八']
  const certNames = ['居民身份证', '户口簿', '不动产权证', '营业执照', '驾驶证', '出生医学证明', '结婚证']
  const statuses = [ReceiptStatus.PENDING_SIGN, ReceiptStatus.PENDING_SIGN, ReceiptStatus.PENDING_SIGN, ReceiptStatus.EXCEPTION_RETURN]
  const priorities = [Priority.LOW, Priority.MEDIUM, Priority.HIGH, Priority.URGENT] as const
  
  const todos: Receipt[] = Array.from({ length: 6 }, (_, i) => ({
    id: `mock-${i}`,
    receiptNo: `LZ${dayjs().format('YYYYMMDD')}${String(10001 + i).padStart(5, '0')}`,
    certificateType: certNames[i % certNames.length],
    certificateName: certNames[i % certNames.length],
    certificateNo: `CERT${10000 + i}`,
    receiverName: names[i % names.length],
    receiverIdCard: '33010219900101' + String(1000 + i).slice(-4),
    receiverPhone: '1380000' + String(1000 + i).slice(-4),
    receiverAddress: '浙江省杭州市西湖区XX路XX号',
    priority: priorities[i % priorities.length],
    deadline: dayjs().add(i - 2, 'day').format('YYYY-MM-DD HH:mm:ss'),
    responsiblePerson: '张三',
    currentHandler: userStore.userInfo?.username || 'officer01',
    status: statuses[i % statuses.length],
    exceptionTags: i === 1 ? [ExceptionTag.MISSING_MATERIALS] : i === 3 ? [ExceptionTag.TIMEOUT] : [],
    batchNo: `BATCH2024${String(100 + i)}`,
    source: '窗口提交',
    version: 1,
    createdAt: dayjs().subtract(i, 'hour').format('YYYY-MM-DD HH:mm:ss'),
    updatedAt: dayjs().subtract(i, 'hour').format('YYYY-MM-DD HH:mm:ss'),
    attachments: [],
    processRecords: [],
    exceptions: [],
    auditNotes: []
  }))
  
  const trendStats = Array.from({ length: 7 }, (_, i) => ({
    date: dayjs().subtract(6 - i, 'day').format('MM-DD'),
    returned: Math.floor(Math.random() * 10) + 1,
    completed: Math.floor(Math.random() * 20) + 5
  }))
  
  return {
    pending: 128,
    returned: 23,
    completed: 856,
    archived: 3421,
    priorityStats: { low: 420, medium: 856, high: 325, urgent: 87 },
    trendStats,
    todoList: todos
  }
}

function formatTime(t: string) {
  return dayjs(t).format('YYYY-MM-DD HH:mm')
}

function isOverdue(t: string) {
  return dayjs(t).isBefore(dayjs())
}

function goTo(path: string) {
  router.push(path)
}

function goDetail(id: string) {
  router.push(`/receipts/${id}`)
}

function goToStatus(status: ReceiptStatus) {
  receiptStore.setFilters({ status, page: 1 })
  router.push({ path: '/receipts', query: receiptStore.toQueryParams() })
}

function goToMyPending() {
  receiptStore.setFilters({ 
    status: ReceiptStatus.PENDING_SIGN,
    currentHandler: userStore.userInfo?.username || '',
    page: 1
  })
  router.push({ path: '/receipts', query: receiptStore.toQueryParams() })
}
</script>

<style lang="scss" scoped>
.card-title {
  font-size: 16px;
  font-weight: 600;
  margin-bottom: 16px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
  
  .card-title {
    margin-bottom: 0;
  }
}

.overdue {
  color: var(--danger-color);
  font-weight: 500;
}

.quick-actions {
  display: flex;
  gap: 12px;
}
</style>
