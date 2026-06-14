<template>
  <div class="statistics-page">
    <div class="page-header">
      <div>
        <div class="page-title">数据统计</div>
        <div class="page-subtitle">多维度可视化分析补课申请与处理数据</div>
      </div>
      <div class="header-actions">
        <el-date-picker
          v-model="dateRange"
          type="monthrange"
          range-separator="至"
          start-placeholder="开始月份"
          end-placeholder="结束月份"
          value-format="YYYY-MM"
          style="width: 280px"
        />
        <el-button :icon="Refresh" plain @click="refreshData">刷新</el-button>
        <el-button type="primary" :icon="Download" @click="handleExportReport">
          导出报表
        </el-button>
      </div>
    </div>

    <div class="overview-stats">
      <div
        v-for="(card, idx) in overviewCards"
        :key="idx"
        class="overview-card"
        :class="card.colorClass"
      >
        <div class="card-icon">
          <el-icon :size="22"><component :is="card.icon" /></el-icon>
        </div>
        <div class="card-info">
          <div class="card-label">{{ card.label }}</div>
          <div class="card-value">{{ card.value }}</div>
          <div class="card-trend">
            <el-icon :class="card.trendUp ? 'up' : 'down'">
              <component :is="card.trendUp ? Top : Bottom" />
            </el-icon>
            <span :class="card.trendUp ? 'up' : 'down'">{{ card.trend }}</span>
            <span class="compare">较上月</span>
          </div>
        </div>
      </div>
    </div>

    <el-row :gutter="20" class="chart-row">
      <el-col :span="16">
        <div class="chart-card card-shadow">
          <div class="chart-header">
            <div class="chart-title">
              <el-icon><TrendCharts /></el-icon>
              <span>申请与处理趋势</span>
            </div>
            <el-radio-group v-model="trendType" size="small">
              <el-radio-button label="week">近7天</el-radio-button>
              <el-radio-button label="month">近30天</el-radio-button>
              <el-radio-button label="quarter">近3个月</el-radio-button>
            </el-radio-group>
          </div>
          <div ref="trendChartRef" class="chart-body"></div>
        </div>
      </el-col>
      <el-col :span="8">
        <div class="chart-card card-shadow">
          <div class="chart-header">
            <div class="chart-title">
              <el-icon><PieChart /></el-icon>
              <span>状态分布</span>
            </div>
          </div>
          <div ref="statusChartRef" class="chart-body"></div>
        </div>
      </el-col>
    </el-row>

    <el-row :gutter="20" class="chart-row">
      <el-col :span="8">
        <div class="chart-card card-shadow">
          <div class="chart-header">
            <div class="chart-title">
              <el-icon><Medal /></el-icon>
              <span>优先级占比</span>
            </div>
          </div>
          <div ref="priorityChartRef" class="chart-body"></div>
        </div>
      </el-col>
      <el-col :span="8">
        <div class="chart-card card-shadow">
          <div class="chart-header">
            <div class="chart-title">
              <el-icon><Reading /></el-icon>
              <span>课程分布</span>
            </div>
          </div>
          <div ref="courseChartRef" class="chart-body"></div>
        </div>
      </el-col>
      <el-col :span="8">
        <div class="chart-card card-shadow">
          <div class="chart-header">
            <div class="chart-title">
              <el-icon><School /></el-icon>
              <span>年级分布</span>
            </div>
          </div>
          <div ref="gradeChartRef" class="chart-body"></div>
        </div>
      </el-col>
    </el-row>

    <el-row :gutter="20" class="chart-row">
      <el-col :span="12">
        <div class="chart-card card-shadow">
          <div class="chart-header">
            <div class="chart-title">
              <el-icon><Trophy /></el-icon>
              <span>处理效率排行</span>
            </div>
            <el-tag type="info" effect="plain">按处理量排序</el-tag>
          </div>
          <div ref="efficiencyChartRef" class="chart-body"></div>
        </div>
      </el-col>
      <el-col :span="12">
        <div class="chart-card card-shadow">
          <div class="chart-header">
            <div class="chart-title">
              <el-icon><Warning /></el-icon>
              <span>预警分析</span>
            </div>
          </div>
          <el-table :data="warningTableData" style="width: 100%" size="default">
            <el-table-column label="责任人" prop="name" width="110">
              <template #default="{ row }">
                <div class="user-cell">
                  <el-avatar :size="26" :style="{ background: row.color }">
                    {{ row.name.charAt(0) }}
                  </el-avatar>
                  <span>{{ row.name }}</span>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="待处理" width="90" align="center">
              <template #default="{ row }">
                <el-tag type="warning" effect="light">{{ row.pending }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="临期" width="80" align="center">
              <template #default="{ row }">
                <el-tag type="warning" effect="dark" v-if="row.warning">
                  {{ row.warning }}
                </el-tag>
                <span v-else>-</span>
              </template>
            </el-table-column>
            <el-table-column label="逾期" width="80" align="center">
              <template #default="{ row }">
                <el-tag type="danger" effect="dark" v-if="row.overdue">
                  {{ row.overdue }}
                </el-tag>
                <span v-else>-</span>
              </template>
            </el-table-column>
            <el-table-column label="平均处理时长" align="center">
              <template #default="{ row }">
                <span :class="{ danger: row.avgTime > 48 }">
                  {{ row.avgTime }} 小时
                </span>
              </template>
            </el-table-column>
            <el-table-column label="效率" width="110" align="center">
              <template #default="{ row }">
                <el-progress
                  :percentage="row.efficiency"
                  :color="getEfficiencyColor(row.efficiency)"
                  :stroke-width="10"
                />
              </template>
            </el-table-column>
          </el-table>
        </div>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, nextTick, watch } from 'vue'
import { ElMessage } from 'element-plus'
import {
  Refresh,
  Download,
  Document,
  CircleCheck,
  Warning,
  Clock,
  Top,
  Bottom,
  TrendCharts,
  PieChart,
  Medal,
  Reading,
  School,
  Trophy
} from '@element-plus/icons-vue'
import * as echarts from 'echarts'
import dayjs from 'dayjs'
import { getOverview, getStatusDistribution, getCourseTypeDistribution, getGradeDistribution, getPriorityDistribution, getTrend, getHandlerEfficiencyRanking } from '@/api/statistics'
import { getWarningList as getWarningSummary } from '@/api/warnings'

const dateRange = ref([dayjs().subtract(5, 'month').format('YYYY-MM'), dayjs().format('YYYY-MM')])
const trendType = ref('month')
const loading = ref(false)

let statusChartData = []
let courseChartData = []
let gradeChartData = []
let priorityChartData = []
let efficiencyRankingData = []
let trendChartData = { dates: [], newApps: [], completed: [], overdue: [] }

const overviewCards = ref([
  { label: '申请总数', value: 0, icon: Document, trend: '实时', trendUp: true, colorClass: 'c-primary' },
  { label: '已完成', value: 0, icon: CircleCheck, trend: '实时', trendUp: true, colorClass: 'c-success' },
  { label: '待处理', value: 0, icon: Warning, trend: '实时', trendUp: false, colorClass: 'c-warning' },
  { label: '已逾期', value: 0, icon: Clock, trend: '实时', trendUp: false, colorClass: 'c-info' }
])

const warningTableData = ref([])

const trendChartRef = ref(null)
const statusChartRef = ref(null)
const priorityChartRef = ref(null)
const courseChartRef = ref(null)
const gradeChartRef = ref(null)
const efficiencyChartRef = ref(null)

const getEfficiencyColor = (val) => {
  if (val >= 90) return '#67c23a'
  if (val >= 75) return '#409eff'
  if (val >= 60) return '#e6a23c'
  return '#f56c6c'
}

const fetchAllStats = async () => {
  loading.value = true
  try {
    const [overviewRes, statusRes, courseRes, gradeRes, priorityRes, efficiencyRes, warningsRes] = await Promise.all([
      getOverview(),
      getStatusDistribution().catch(() => ({list: []})),
      getCourseTypeDistribution().catch(() => ({list: []})),
      getGradeDistribution().catch(() => ({list: []})),
      getPriorityDistribution().catch(() => ({list: []})),
      getHandlerEfficiencyRanking().catch(() => ({list: []})),
      getWarningSummary().catch(() => ({summary: {}}))
    ])
    const overview = overviewRes?.data || overviewRes?.result || overviewRes || {}
    overviewCards.value = [
      { label: '申请总数', value: overview.total || 0, icon: Document, trend: '实时', trendUp: true, colorClass: 'c-primary' },
      { label: '已完成', value: overview.completed || 0, icon: CircleCheck, trend: '实时', trendUp: true, colorClass: 'c-success' },
      { label: '待处理', value: overview.pending || 0, icon: Warning, trend: '实时', trendUp: false, colorClass: 'c-warning' },
      { label: '已逾期', value: overview.overdue || 0, icon: Clock, trend: '实时', trendUp: false, colorClass: 'c-info' }
    ]
    statusChartData = statusRes?.data?.list || statusRes?.list || statusRes || []
    courseChartData = courseRes?.data?.list || courseRes?.list || courseRes || []
    gradeChartData = gradeRes?.data?.list || gradeRes?.list || gradeRes || []
    priorityChartData = priorityRes?.data?.list || priorityRes?.list || priorityRes || []
    efficiencyRankingData = efficiencyRes?.data?.list || efficiencyRes?.list || efficiencyRes || []
    warningTableData.value = (efficiencyRankingData || []).map((h, idx) => ({
      name: h.name || h.userName || h.handlerName || '-',
      pending: h.pending || 0,
      warning: h.warning || 0,
      overdue: h.overdue || 0,
      avgTime: h.avgTime || h.averageHours || 0,
      efficiency: h.efficiency || Math.max(0, 100 - (h.overdue || 0) * 5),
      color: ['#409eff', '#67c23a', '#e6a23c', '#8e44ad', '#16a085', '#d35400'][idx % 6]
    }))
    nextTick(() => {
      initTrendChart()
      initStatusChart()
      initPriorityChart()
      initCourseChart()
      initGradeChart()
      initEfficiencyChart()
    })
  } catch (e) {
    console.error('加载统计失败', e)
    ElMessage.warning('统计数据加载失败，将展示空数据')
  } finally {
    loading.value = false
  }
}

const refreshData = () => {
  fetchAllStats()
  ElMessage.success('数据已刷新')
}
const handleExportReport = () => ElMessage.success('正在生成报表...')

const initTrendChart = () => {
  if (!trendChartRef.value) return
  const chart = echarts.init(trendChartRef.value)
  let xData = []
  let newData = []
  let completedData = []
  let overdueData = []
  if (trendChartData && trendChartData.dates && trendChartData.dates.length > 0) {
    xData = trendChartData.dates
    newData = trendChartData.newApps || []
    completedData = trendChartData.completed || []
    overdueData = trendChartData.overdue || []
  } else {
    xData = trendType.value === 'week'
      ? ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
      : trendType.value === 'month'
        ? Array.from({ length: 30 }, (_, i) => `${i + 1}日`)
        : ['1月', '2月', '3月']
    newData = new Array(xData.length).fill(0)
    completedData = new Array(xData.length).fill(0)
    overdueData = new Array(xData.length).fill(0)
  }

  chart.setOption({
    tooltip: { trigger: 'axis' },
    legend: { data: ['新增申请', '处理完成', '逾期'], right: 20 },
    grid: { left: '3%', right: '4%', bottom: '3%', top: 60, containLabel: true },
    xAxis: { type: 'category', boundaryGap: false, data: xData,
      axisLine: { lineStyle: { color: '#e4e7ed' } }, axisLabel: { color: '#909399' } },
    yAxis: { type: 'value', axisLine: { show: false }, axisTick: { show: false },
      axisLabel: { color: '#909399' },
      splitLine: { lineStyle: { type: 'dashed', color: '#f2f6fc' } } },
    series: [
      {
        name: '新增申请', type: 'line', smooth: true, symbol: 'circle', symbolSize: 6,
        data: newData,
        areaStyle: { color: new echarts.graphic.LinearGradient(0,0,0,1,[
          {offset:0,color:'rgba(64,158,255,0.35)'},{offset:1,color:'rgba(64,158,255,0.02)'}]) },
        lineStyle: { width: 2, color: '#409eff' }, itemStyle: { color: '#409eff' }
      },
      {
        name: '处理完成', type: 'line', smooth: true, symbol: 'circle', symbolSize: 6,
        data: completedData,
        areaStyle: { color: new echarts.graphic.LinearGradient(0,0,0,1,[
          {offset:0,color:'rgba(103,194,58,0.3)'},{offset:1,color:'rgba(103,194,58,0.02)'}]) },
        lineStyle: { width: 2, color: '#67c23a' }, itemStyle: { color: '#67c23a' }
      },
      {
        name: '逾期', type: 'line', smooth: true, symbol: 'circle', symbolSize: 5,
        data: overdueData,
        lineStyle: { width: 2, color: '#f56c6c', type: 'dashed' }, itemStyle: { color: '#f56c6c' }
      }
    ]
  })
}

const initStatusChart = () => {
  if (!statusChartRef.value) return
  const chart = echarts.init(statusChartRef.value)
  const colorMap = {
    '待处理': '#e6a23c', '处理中': '#409eff', '已核验': '#67c23a',
    '已归档': '#529b2e', '已驳回': '#f56c6c', '草稿': '#909399',
    '已退回': '#f39c12', '待接单': '#e6a23c', '草稿/取消': '#909399'
  }
  const data = (statusChartData || []).map(item => ({
    value: item.value || item.count || 0,
    name: item.name || item.status || item.label || '-',
    itemStyle: { color: colorMap[item.name || item.status || item.label] || '#909399' }
  }))
  chart.setOption({
    tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
    legend: { orient: 'vertical', right: 10, top: 'center', itemWidth: 10, itemHeight: 10 },
    series: [{
      name: '状态分布', type: 'pie', radius: ['45%', '70%'], center: ['38%', '50%'],
      avoidLabelOverlap: false,
      itemStyle: { borderRadius: 6, borderColor: '#fff', borderWidth: 2 },
      label: { show: false },
      data: data.length > 0 ? data : [{ value: 0, name: '暂无数据', itemStyle: { color: '#dcdfe6' } }]
    }]
  })
}

const initPriorityChart = () => {
  if (!priorityChartRef.value) return
  const chart = echarts.init(priorityChartRef.value)
  const colorMap = { '高': '#f56c6c', '中': '#e6a23c', '低': '#67c23a', 'high': '#f56c6c', 'medium': '#e6a23c', 'low': '#67c23a' }
  const labelMap = { 'high': '高', 'medium': '中', 'low': '低' }
  const data = (priorityChartData || []).map(item => {
    const rawName = item.name || item.priority || item.label || '-'
    const name = labelMap[rawName] || rawName
    return {
      value: item.value || item.count || 0,
      name: name,
      itemStyle: { color: colorMap[rawName] || colorMap[name] || '#909399' }
    }
  })
  chart.setOption({
    tooltip: { trigger: 'item', formatter: '{b}优先级: {c}条 ({d}%)' },
    series: [{
      name: '优先级', type: 'pie', radius: '60%', center: ['50%', '50%'],
      roseType: 'radius',
      itemStyle: { borderRadius: 4, borderColor: '#fff', borderWidth: 2 },
      label: { color: '#606266', fontSize: 12 },
      data: data.length > 0 ? data : [{ value: 0, name: '暂无数据', itemStyle: { color: '#dcdfe6' } }]
    }]
  })
}

const initCourseChart = () => {
  if (!courseChartRef.value) return
  const chart = echarts.init(courseChartRef.value)
  const colors = [
    ['#409eff', '#a0cfff'], ['#67c23a', '#b3e19d'], ['#e6a23c', '#f3d19e'],
    ['#8e44ad', '#d2b4de'], ['#16a085', '#a3d9cc'], ['#d35400', '#f5b78a']
  ]
  const xData = (courseChartData || []).map(item => item.name || item.courseType || item.label || '-')
  const seriesData = (courseChartData || []).map((item, idx) => ({
    value: item.value || item.count || 0,
    itemStyle: { color: new echarts.graphic.LinearGradient(0,0,0,1,[
      {offset:0,color: colors[idx % colors.length][0]},{offset:1,color: colors[idx % colors.length][1]}]) }
  }))
  chart.setOption({
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    grid: { left: '3%', right: '4%', bottom: '3%', top: 20, containLabel: true },
    xAxis: { type: 'category', data: xData.length > 0 ? xData : ['暂无数据'],
      axisLine: { lineStyle: { color: '#e4e7ed' } }, axisLabel: { color: '#909399' } },
    yAxis: { type: 'value', axisLine: { show: false }, axisTick: { show: false },
      axisLabel: { color: '#909399' }, splitLine: { lineStyle: { type: 'dashed', color: '#f2f6fc' } } },
    series: [{
      type: 'bar', barWidth: '45%',
      data: seriesData.length > 0 ? seriesData : [{ value: 0, itemStyle: { color: '#dcdfe6' } }],
      label: { show: true, position: 'top', color: '#606266', fontSize: 12 }
    }]
  })
}

const initGradeChart = () => {
  if (!gradeChartRef.value) return
  const chart = echarts.init(gradeChartRef.value)
  const gradeColors = {
    '一年级': '#5470c6', '二年级': '#91cc75', '三年级': '#fac858',
    '四年级': '#ee6666', '五年级': '#73c0de', '六年级': '#3ba272'
  }
  const fallbackColors = ['#5470c6', '#91cc75', '#fac858', '#ee6666', '#73c0de', '#3ba272', '#fc8452', '#9a60b4']
  const data = (gradeChartData || []).map((item, idx) => {
    const name = item.name || item.grade || item.label || '-'
    return {
      value: item.value || item.count || 0,
      name: name,
      itemStyle: { color: gradeColors[name] || fallbackColors[idx % fallbackColors.length] }
    }
  })
  chart.setOption({
    tooltip: { trigger: 'item', formatter: '{b}: {c}条 ({d}%)' },
    legend: { bottom: 0, itemWidth: 10, itemHeight: 10 },
    series: [{
      name: '年级分布', type: 'pie', radius: ['40%', '65%'], center: ['50%', '42%'],
      itemStyle: { borderColor: '#fff', borderWidth: 2 },
      label: { show: false },
      data: data.length > 0 ? data : [{ value: 0, name: '暂无数据', itemStyle: { color: '#dcdfe6' } }]
    }]
  })
}

const initEfficiencyChart = () => {
  if (!efficiencyChartRef.value) return
  const chart = echarts.init(efficiencyChartRef.value)
  const yData = (efficiencyRankingData || []).map(item => item.name || item.userName || item.handlerName || '-')
  const seriesData = (efficiencyRankingData || []).map(item => item.value || item.count || item.processed || 0)
  chart.setOption({
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' },
      formatter: (params) => {
        const idx = params[0].dataIndex
        const h = efficiencyRankingData?.[idx] || {}
        const avgTime = h.avgTime || h.averageHours || 0
        return `${params[0].name}<br/>处理量：${params[0].value}<br/>平均耗时：${avgTime}h`
      }
    },
    grid: { left: '3%', right: '8%', bottom: '3%', top: 20, containLabel: true },
    xAxis: { type: 'value', axisLine: { show: false }, axisTick: { show: false },
      axisLabel: { color: '#909399' }, splitLine: { lineStyle: { type: 'dashed', color: '#f2f6fc' } } },
    yAxis: { type: 'category', inverse: true,
      data: yData.length > 0 ? yData : ['暂无数据'],
      axisLine: { lineStyle: { color: '#e4e7ed' } }, axisLabel: { color: '#606266' } },
    series: [{
      type: 'bar', barWidth: 24, showBackground: true,
      backgroundStyle: { color: 'rgba(180,180,180,0.08)', borderRadius: 4 },
      itemStyle: { borderRadius: [0, 4, 4, 0],
        color: new echarts.graphic.LinearGradient(1,0,0,0,[
          {offset:0,color:'#409eff'},{offset:1,color:'#79bbff'}]) },
      label: { show: true, position: 'right', color: '#606266', formatter: '{c} 件' },
      data: seriesData.length > 0 ? seriesData : [0]
    }]
  })
}

const resizeCharts = () => {
  [trendChartRef, statusChartRef, priorityChartRef, courseChartRef, gradeChartRef, efficiencyChartRef]
    .forEach(ref => ref.value && echarts.getInstanceByDom(ref.value)?.resize())
}

watch(trendType, () => {
  nextTick(() => initTrendChart())
})

onMounted(() => {
  nextTick(() => {
    fetchAllStats()
    window.addEventListener('resize', resizeCharts)
  })
})
</script>

<style scoped lang="scss">
.statistics-page {
  .header-actions {
    display: flex;
    gap: 10px;
    align-items: center;
  }

  .overview-stats {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 16px;
    margin-bottom: 20px;

    .overview-card {
      background: #fff;
      border-radius: 10px;
      padding: 20px;
      display: flex;
      gap: 16px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.06);
      position: relative;
      overflow: hidden;
      transition: all 0.3s;

      &::after {
        content: '';
        position: absolute;
        top: 0; right: 0;
        width: 80px; height: 80px;
        opacity: 0.08;
        border-radius: 50%;
        transform: translate(30%, -30%);
      }

      &:hover {
        transform: translateY(-2px);
        box-shadow: 0 6px 16px rgba(0,0,0,0.1);
      }

      &.c-primary {
        .card-icon { background: linear-gradient(135deg,#409eff,#1890ff); }
        .card-value { color: #409eff; }
        &::after { background: #409eff; }
      }
      &.c-success {
        .card-icon { background: linear-gradient(135deg,#67c23a,#52c41a); }
        .card-value { color: #67c23a; }
        &::after { background: #67c23a; }
      }
      &.c-warning {
        .card-icon { background: linear-gradient(135deg,#e6a23c,#fa8c16); }
        .card-value { color: #e6a23c; }
        &::after { background: #e6a23c; }
      }
      &.c-info {
        .card-icon { background: linear-gradient(135deg,#909399,#606266); }
        .card-value { color: #909399; }
        &::after { background: #909399; }
      }

      .card-icon {
        width: 48px; height: 48px; border-radius: 12px;
        display: flex; align-items: center; justify-content: center;
        color: #fff; flex-shrink: 0;
      }

      .card-info {
        flex: 1;

        .card-label {
          font-size: 13px; color: #909399; margin-bottom: 4px;
        }

        .card-value {
          font-size: 30px; font-weight: 700; line-height: 1.2; margin-bottom: 4px;
        }

        .card-trend {
          display: flex; align-items: center; gap: 3px;
          font-size: 12px; color: #c0c4cc;

          .el-icon { font-size: 12px; &.up { color: #f56c6c; } &.down { color: #67c23a; } }
          span { &.up { color: #f56c6c; font-weight: 600; }
                 &.down { color: #67c23a; font-weight: 600; } }
          .compare { color: #c0c4cc; margin-left: 3px; }
        }
      }
    }
  }

  .chart-row {
    margin: 0 0 20px;
  }

  .chart-card {
    background: #fff;
    border-radius: 10px;
    padding: 20px;

    .chart-header {
      display: flex; justify-content: space-between; align-items: center;
      margin-bottom: 16px;

      .chart-title {
        display: flex; align-items: center; gap: 8px;
        font-size: 15px; font-weight: 600; color: #1f2937;

        .el-icon { color: #409eff; }
      }
    }

    .chart-body {
      width: 100%;
      height: 280px;
    }

    .user-cell {
      display: flex; align-items: center; gap: 8px;
    }

    :deep(.el-table__row .danger) {
      color: #f56c6c;
      font-weight: 600;
    }
  }
}
</style>
