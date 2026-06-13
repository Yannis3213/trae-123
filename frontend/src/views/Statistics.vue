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
import { ref, reactive, onMounted, nextTick } from 'vue'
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

const dateRange = ref([dayjs().subtract(5, 'month').format('YYYY-MM'), dayjs().format('YYYY-MM')])
const trendType = ref('month')

const overviewCards = ref([
  { label: '申请总数', value: 248, icon: Document, trend: '12.5%', trendUp: true, colorClass: 'c-primary' },
  { label: '已完成', value: 186, icon: CircleCheck, trend: '18.3%', trendUp: true, colorClass: 'c-success' },
  { label: '预警数量', value: 23, icon: Warning, trend: '8.2%', trendUp: false, colorClass: 'c-warning' },
  { label: '平均时长', value: '36h', icon: Clock, trend: '5.1%', trendUp: false, colorClass: 'c-info' }
])

const warningTableData = ref([
  { name: '张老师', pending: 8, warning: 3, overdue: 1, avgTime: 28, efficiency: 92, color: '#409eff' },
  { name: '李老师', pending: 6, warning: 2, overdue: 0, avgTime: 35, efficiency: 85, color: '#67c23a' },
  { name: '王老师', pending: 12, warning: 5, overdue: 2, avgTime: 52, efficiency: 68, color: '#e6a23c' },
  { name: '刘老师', pending: 4, warning: 1, overdue: 0, avgTime: 24, efficiency: 95, color: '#8e44ad' },
  { name: '赵老师', pending: 9, warning: 4, overdue: 1, avgTime: 44, efficiency: 78, color: '#16a085' }
])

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

const refreshData = () => ElMessage.success('数据已刷新')
const handleExportReport = () => ElMessage.success('正在生成报表...')

const initTrendChart = () => {
  if (!trendChartRef.value) return
  const chart = echarts.init(trendChartRef.value)
  const xData = trendType.value === 'week'
    ? ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
    : trendType.value === 'month'
      ? Array.from({ length: 30 }, (_, i) => `${i + 1}日`)
      : ['4月', '5月', '6月']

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
        data: trendType.value === 'week' ? [12, 18, 8, 22, 15, 6, 9]
          : trendType.value === 'month'
            ? [8,12,6,15,9,11,14,7,18,10,13,8,16,11,9,14,7,12,15,10,8,13,11,17,9,14,10,12,8,15]
            : [186, 203, 248],
        areaStyle: { color: new echarts.graphic.LinearGradient(0,0,0,1,[
          {offset:0,color:'rgba(64,158,255,0.35)'},{offset:1,color:'rgba(64,158,255,0.02)'}]) },
        lineStyle: { width: 2, color: '#409eff' }, itemStyle: { color: '#409eff' }
      },
      {
        name: '处理完成', type: 'line', smooth: true, symbol: 'circle', symbolSize: 6,
        data: trendType.value === 'week' ? [9, 15, 10, 18, 14, 5, 7]
          : trendType.value === 'month'
            ? [6,10,5,13,8,9,12,6,15,9,11,7,13,9,7,11,6,10,12,8,6,11,9,14,8,12,8,10,6,12]
            : [156, 178, 186],
        areaStyle: { color: new echarts.graphic.LinearGradient(0,0,0,1,[
          {offset:0,color:'rgba(103,194,58,0.3)'},{offset:1,color:'rgba(103,194,58,0.02)'}]) },
        lineStyle: { width: 2, color: '#67c23a' }, itemStyle: { color: '#67c23a' }
      },
      {
        name: '逾期', type: 'line', smooth: true, symbol: 'circle', symbolSize: 5,
        data: trendType.value === 'week' ? [1, 2, 0, 1, 1, 0, 0]
          : trendType.value === 'month'
            ? [0,1,0,1,0,0,1,0,2,0,1,0,1,1,0,0,0,1,1,0,0,0,0,1,0,0,0,0,0,1]
            : [8, 11, 9],
        lineStyle: { width: 2, color: '#f56c6c', type: 'dashed' }, itemStyle: { color: '#f56c6c' }
      }
    ]
  })
}

const initStatusChart = () => {
  if (!statusChartRef.value) return
  const chart = echarts.init(statusChartRef.value)
  chart.setOption({
    tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
    legend: { orient: 'vertical', right: 10, top: 'center', itemWidth: 10, itemHeight: 10 },
    series: [{
      name: '状态分布', type: 'pie', radius: ['45%', '70%'], center: ['38%', '50%'],
      avoidLabelOverlap: false,
      itemStyle: { borderRadius: 6, borderColor: '#fff', borderWidth: 2 },
      label: { show: false },
      data: [
        { value: 38, name: '待处理', itemStyle: { color: '#e6a23c' } },
        { value: 24, name: '处理中', itemStyle: { color: '#409eff' } },
        { value: 186, name: '已核验', itemStyle: { color: '#67c23a' } },
        { value: 62, name: '已归档', itemStyle: { color: '#529b2e' } },
        { value: 8, name: '已驳回', itemStyle: { color: '#f56c6c' } },
        { value: 12, name: '草稿/取消', itemStyle: { color: '#909399' } }
      ]
    }]
  })
}

const initPriorityChart = () => {
  if (!priorityChartRef.value) return
  const chart = echarts.init(priorityChartRef.value)
  chart.setOption({
    tooltip: { trigger: 'item', formatter: '{b}优先级: {c}条 ({d}%)' },
    series: [{
      name: '优先级', type: 'pie', radius: '60%', center: ['50%', '50%'],
      roseType: 'radius',
      itemStyle: { borderRadius: 4, borderColor: '#fff', borderWidth: 2 },
      label: { color: '#606266', fontSize: 12 },
      data: [
        { value: 68, name: '高', itemStyle: { color: '#f56c6c' } },
        { value: 124, name: '中', itemStyle: { color: '#e6a23c' } },
        { value: 56, name: '低', itemStyle: { color: '#67c23a' } }
      ]
    }]
  })
}

const initCourseChart = () => {
  if (!courseChartRef.value) return
  const chart = echarts.init(courseChartRef.value)
  chart.setOption({
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    grid: { left: '3%', right: '4%', bottom: '3%', top: 20, containLabel: true },
    xAxis: { type: 'category', data: ['语文', '数学', '英语', '物理', '化学'],
      axisLine: { lineStyle: { color: '#e4e7ed' } }, axisLabel: { color: '#909399' } },
    yAxis: { type: 'value', axisLine: { show: false }, axisTick: { show: false },
      axisLabel: { color: '#909399' }, splitLine: { lineStyle: { type: 'dashed', color: '#f2f6fc' } } },
    series: [{
      type: 'bar', barWidth: '45%',
      data: [
        { value: 52, itemStyle: { color: new echarts.graphic.LinearGradient(0,0,0,1,[
          {offset:0,color:'#409eff'},{offset:1,color:'#a0cfff'}]) } },
        { value: 68, itemStyle: { color: new echarts.graphic.LinearGradient(0,0,0,1,[
          {offset:0,color:'#67c23a'},{offset:1,color:'#b3e19d'}]) } },
        { value: 56, itemStyle: { color: new echarts.graphic.LinearGradient(0,0,0,1,[
          {offset:0,color:'#e6a23c'},{offset:1,color:'#f3d19e'}]) } },
        { value: 42, itemStyle: { color: new echarts.graphic.LinearGradient(0,0,0,1,[
          {offset:0,color:'#8e44ad'},{offset:1,color:'#d2b4de'}]) } },
        { value: 30, itemStyle: { color: new echarts.graphic.LinearGradient(0,0,0,1,[
          {offset:0,color:'#16a085'},{offset:1,color:'#a3d9cc'}]) } }
      ],
      label: { show: true, position: 'top', color: '#606266', fontSize: 12 }
    }]
  })
}

const initGradeChart = () => {
  if (!gradeChartRef.value) return
  const chart = echarts.init(gradeChartRef.value)
  chart.setOption({
    tooltip: { trigger: 'item', formatter: '{b}: {c}条 ({d}%)' },
    legend: { bottom: 0, itemWidth: 10, itemHeight: 10 },
    series: [{
      name: '年级分布', type: 'pie', radius: ['40%', '65%'], center: ['50%', '42%'],
      itemStyle: { borderColor: '#fff', borderWidth: 2 },
      label: { show: false },
      data: [
        { value: 38, name: '一年级', itemStyle: { color: '#5470c6' } },
        { value: 46, name: '二年级', itemStyle: { color: '#91cc75' } },
        { value: 52, name: '三年级', itemStyle: { color: '#fac858' } },
        { value: 48, name: '四年级', itemStyle: { color: '#ee6666' } },
        { value: 44, name: '五年级', itemStyle: { color: '#73c0de' } },
        { value: 20, name: '六年级', itemStyle: { color: '#3ba272' } }
      ]
    }]
  })
}

const initEfficiencyChart = () => {
  if (!efficiencyChartRef.value) return
  const chart = echarts.init(efficiencyChartRef.value)
  chart.setOption({
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' },
      formatter: (params) => `${params[0].name}<br/>处理量：${params[0].value}<br/>平均耗时：${32 - params[0].dataIndex * 3}h` },
    grid: { left: '3%', right: '8%', bottom: '3%', top: 20, containLabel: true },
    xAxis: { type: 'value', axisLine: { show: false }, axisTick: { show: false },
      axisLabel: { color: '#909399' }, splitLine: { lineStyle: { type: 'dashed', color: '#f2f6fc' } } },
    yAxis: { type: 'category', inverse: true,
      data: ['赵老师', '王老师', '张老师', '李老师', '刘老师'],
      axisLine: { lineStyle: { color: '#e4e7ed' } }, axisLabel: { color: '#606266' } },
    series: [{
      type: 'bar', barWidth: 24, showBackground: true,
      backgroundStyle: { color: 'rgba(180,180,180,0.08)', borderRadius: 4 },
      itemStyle: { borderRadius: [0, 4, 4, 0],
        color: new echarts.graphic.LinearGradient(1,0,0,0,[
          {offset:0,color:'#409eff'},{offset:1,color:'#79bbff'}]) },
      label: { show: true, position: 'right', color: '#606266', formatter: '{c} 件' },
      data: [42, 58, 65, 73, 82]
    }]
  })
}

const resizeCharts = () => {
  [trendChartRef, statusChartRef, priorityChartRef, courseChartRef, gradeChartRef, efficiencyChartRef]
    .forEach(ref => ref.value && echarts.getInstanceByDom(ref.value)?.resize())
}

onMounted(() => {
  nextTick(() => {
    initTrendChart()
    initStatusChart()
    initPriorityChart()
    initCourseChart()
    initGradeChart()
    initEfficiencyChart()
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
