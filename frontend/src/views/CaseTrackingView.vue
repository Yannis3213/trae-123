<template>
  <div class="page-container">
    <el-card class="page-card mb-20" shadow="never">
      <el-form :inline="true" :model="searchForm" class="search-form">
        <el-form-item label="案件号">
          <el-input v-model="searchForm.caseNo" placeholder="请输入案件号" clearable style="width: 200px" />
        </el-form-item>
        <el-form-item label="案件状态">
          <el-select v-model="searchForm.status" placeholder="请选择" clearable style="width: 160px">
            <el-option label="待立案" value="pending" />
            <el-option label="已立案" value="filed" />
            <el-option label="审理中" value="hearing" />
            <el-option label="已结案" value="closed" />
          </el-select>
        </el-form-item>
        <el-form-item label="立案日期">
          <el-date-picker
            v-model="searchForm.dateRange"
            type="daterange"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            value-format="YYYY-MM-DD"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-row :gutter="20" class="mb-20">
      <el-col :span="6">
        <div class="stat-card pending">
          <div class="stat-icon"><el-icon :size="28"><Clock /></el-icon></div>
          <div class="stat-info">
            <div class="stat-label">待立案</div>
            <div class="stat-value">{{ statusCount.pending || 0 }}</div>
          </div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card filed">
          <div class="stat-icon"><el-icon :size="28"><Document /></el-icon></div>
          <div class="stat-info">
            <div class="stat-label">已立案</div>
            <div class="stat-value">{{ statusCount.filed || 0 }}</div>
          </div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card hearing">
          <div class="stat-icon"><el-icon :size="28"><Loading /></el-icon></div>
          <div class="stat-info">
            <div class="stat-label">审理中</div>
            <div class="stat-value">{{ statusCount.hearing || 0 }}</div>
          </div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card closed">
          <div class="stat-icon"><el-icon :size="28"><CircleCheck /></el-icon></div>
          <div class="stat-info">
            <div class="stat-label">已结案</div>
            <div class="stat-value">{{ statusCount.closed || 0 }}</div>
          </div>
        </div>
      </el-col>
    </el-row>

    <el-card class="page-card" shadow="never">
      <el-table :data="tableData" v-loading="loading" border stripe>
        <el-table-column label="序号" type="index" width="60" align="center" />
        <el-table-column label="案件号" prop="caseNo" width="160" />
        <el-table-column label="案件标题" prop="title" min-width="220" show-overflow-tooltip />
        <el-table-column label="原告" prop="plaintiff" width="100" />
        <el-table-column label="被告" prop="defendant" width="140" show-overflow-tooltip />
        <el-table-column label="案件状态" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="getCaseStatusType(row.caseStatus)" effect="light">
              {{ getCaseStatusLabel(row.caseStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="立案法院" prop="court" width="180" />
        <el-table-column label="立案日期" prop="filingDate" width="130" />
        <el-table-column label="承办法官" prop="judge" width="100" />
        <el-table-column label="开庭时间" prop="hearingDate" width="170" />
        <el-table-column label="操作" width="160" fixed="right" align="center">
          <template #default="{ row }">
            <el-button link type="primary" @click="handleView(row)">跟踪详情</el-button>
            <el-button link type="success" @click="handleTimeline(row)">时间线</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination-wrapper">
        <el-pagination
          v-model:current-page="pagination.page"
          v-model:page-size="pagination.pageSize"
          :page-sizes="[10, 20, 50]"
          :total="pagination.total"
          layout="total, sizes, prev, pager, next, jumper"
          background
        />
      </div>
    </el-card>

    <el-drawer v-model="timelineDrawer.visible" title="案件跟踪时间线" size="500px">
      <div class="timeline-case-info">
        <h4>{{ timelineDrawer.data?.title }}</h4>
        <p>案件号：{{ timelineDrawer.data?.caseNo }}</p>
      </div>
      <el-timeline>
        <el-timeline-item
          v-for="(step, index) in caseTimelineSteps"
          :key="index"
          :timestamp="step.time"
          :type="step.type"
          placement="top"
          :hollow="!step.done"
        >
          <div class="step-action">{{ step.action }}</div>
          <div class="step-desc" v-if="step.desc">{{ step.desc }}</div>
          <div class="step-operator" v-if="step.operator">操作人：{{ step.operator }}</div>
        </el-timeline-item>
      </el-timeline>
    </el-drawer>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { Clock, Document, Loading, CircleCheck } from '@element-plus/icons-vue'
import dayjs from 'dayjs'
import { getMockData } from '@/utils/mock'

const loading = ref(false)
const allData = ref([])

const searchForm = reactive({
  caseNo: '',
  status: '',
  dateRange: []
})

const pagination = reactive({
  page: 1,
  pageSize: 10,
  total: 0
})

const timelineDrawer = reactive({
  visible: false,
  data: null
})

const caseStatusMap = {
  pending: { label: '待立案', type: 'info' },
  filed: { label: '已立案', type: 'primary' },
  hearing: { label: '审理中', type: 'warning' },
  closed: { label: '已结案', type: 'success' }
}

const courts = ['北京市朝阳区人民法院', '北京市海淀区人民法院', '上海市浦东新区人民法院', '广州市天河区人民法院', '深圳市南山区人民法院']
const judges = ['王法官', '李法官', '张法官', '赵法官', '陈法官']
const caseStatuses = ['pending', 'filed', 'hearing', 'closed']

function enrichCaseData(materials) {
  return materials.map((m, i) => ({
    ...m,
    caseStatus: caseStatuses[i % caseStatuses.length],
    court: courts[i % courts.length],
    filingDate: dayjs(m.createTime).add(3, 'day').format('YYYY-MM-DD'),
    judge: judges[i % judges.length],
    hearingDate: dayjs(m.createTime).add(15 + i, 'day').format('YYYY-MM-DD HH:mm')
  }))
}

const statusCount = computed(() => {
  const count = {}
  allData.value.forEach(d => {
    count[d.caseStatus] = (count[d.caseStatus] || 0) + 1
  })
  return count
})

const tableData = computed(() => {
  let data = [...allData.value]
  if (searchForm.caseNo) {
    data = data.filter(d => d.caseNo.includes(searchForm.caseNo))
  }
  if (searchForm.status) {
    data = data.filter(d => d.caseStatus === searchForm.status)
  }
  if (searchForm.dateRange?.[0]) {
    data = data.filter(d => dayjs(d.filingDate).isAfter(dayjs(searchForm.dateRange[0])))
  }
  if (searchForm.dateRange?.[1]) {
    data = data.filter(d => dayjs(d.filingDate).isBefore(dayjs(searchForm.dateRange[1]).add(1, 'day')))
  }
  pagination.total = data.length
  const start = (pagination.page - 1) * pagination.pageSize
  return data.slice(start, start + pagination.pageSize)
})

const caseTimelineSteps = computed(() => {
  const data = timelineDrawer.data
  if (!data) return []
  const baseTime = dayjs(data.createTime)
  return [
    { action: '提交立案材料', time: baseTime.format('YYYY-MM-DD HH:mm'), desc: '材料已提交至法院', operator: '张登记员', type: 'primary', done: true },
    { action: '法院受理审查', time: baseTime.add(2, 'day').format('YYYY-MM-DD HH:mm'), desc: '法院已受理，进行形式审查', operator: '法院系统', type: 'success', done: true },
    { action: '立案登记', time: baseTime.add(4, 'day').format('YYYY-MM-DD HH:mm'), desc: data.caseStatus !== 'pending' ? '立案成功，案号已生成' : '待立案登记', operator: '立案庭', type: data.caseStatus !== 'pending' ? 'success' : 'warning', done: data.caseStatus !== 'pending' },
    { action: '分案排期', time: baseTime.add(7, 'day').format('YYYY-MM-DD HH:mm'), desc: ['hearing', 'closed'].includes(data.caseStatus) ? `已分配承办法官：${data.judge}` : '待分案', operator: '法院系统', type: ['hearing', 'closed'].includes(data.caseStatus) ? 'success' : 'warning', done: ['hearing', 'closed'].includes(data.caseStatus) },
    { action: '开庭审理', time: baseTime.add(15, 'day').format('YYYY-MM-DD HH:mm'), desc: data.caseStatus === 'hearing' ? '正在审理中' : data.caseStatus === 'closed' ? '已完成开庭审理' : '待排期', operator: data.judge, type: data.caseStatus === 'closed' ? 'success' : data.caseStatus === 'hearing' ? 'warning' : 'info', done: ['hearing', 'closed'].includes(data.caseStatus) },
    { action: '结案归档', time: baseTime.add(45, 'day').format('YYYY-MM-DD HH:mm'), desc: data.caseStatus === 'closed' ? '案件已审结归档' : '待结案', operator: '书记员', type: data.caseStatus === 'closed' ? 'success' : 'info', done: data.caseStatus === 'closed' }
  ]
})

function getCaseStatusLabel(status) {
  return caseStatusMap[status]?.label || status
}

function getCaseStatusType(status) {
  return caseStatusMap[status]?.type || 'info'
}

function handleSearch() {
  pagination.page = 1
}

function handleReset() {
  searchForm.caseNo = ''
  searchForm.status = ''
  searchForm.dateRange = []
  pagination.page = 1
}

function handleView(row) {
  ElMessage.info(`查看案件 ${row.caseNo} 详情`)
}

function handleTimeline(row) {
  timelineDrawer.data = row
  timelineDrawer.visible = true
}

function loadData() {
  loading.value = true
  try {
    const materials = getMockData()
    allData.value = enrichCaseData(materials)
    pagination.total = allData.value.length
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  loadData()
})
</script>

<style scoped>
.search-form {
  display: flex;
  flex-wrap: wrap;
}

.stat-card {
  display: flex;
  align-items: center;
  padding: 20px;
  border-radius: 6px;
  color: #fff;
  gap: 16px;
}

.stat-card.pending {
  background: linear-gradient(135deg, #909399, #6b6d70);
}

.stat-card.filed {
  background: linear-gradient(135deg, #409EFF, #2c7be5);
}

.stat-card.hearing {
  background: linear-gradient(135deg, #E6A23C, #d48806);
}

.stat-card.closed {
  background: linear-gradient(135deg, #67C23A, #529b2e);
}

.stat-icon {
  opacity: 0.9;
}

.stat-label {
  font-size: 14px;
  opacity: 0.9;
}

.stat-value {
  font-size: 28px;
  font-weight: 700;
  margin-top: 4px;
}

.pagination-wrapper {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}

.timeline-case-info {
  background: #f5f7fa;
  padding: 14px 16px;
  border-radius: 4px;
  margin-bottom: 20px;
}

.timeline-case-info h4 {
  margin: 0 0 6px 0;
  color: #303133;
}

.timeline-case-info p {
  margin: 0;
  font-size: 13px;
  color: #606266;
}

.step-action {
  font-weight: 600;
  color: #303133;
  font-size: 14px;
}

.step-desc {
  font-size: 12px;
  color: #606266;
  margin-top: 4px;
}

.step-operator {
  font-size: 12px;
  color: #909399;
  margin-top: 4px;
}
</style>
