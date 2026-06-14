<template>
  <div class="dashboard-page">
    <div class="stats-row" v-loading="statsLoading">
      <div class="stat-card" v-for="(stat, index) in statCards" :key="index">
        <div class="stat-icon" :class="stat.iconClass">
          <el-icon :size="24"><component :is="stat.icon" /></el-icon>
        </div>
        <div class="stat-content">
          <div class="stat-label">{{ stat.label }}</div>
          <div class="stat-value" :class="stat.valueClass">{{ stat.value }}</div>
          <div class="stat-footer">
            <el-icon class="trend-icon" :class="stat.trendUp ? 'trend-up' : 'trend-down'">
              <component :is="stat.trendUp ? Top : Bottom" />
            </el-icon>
            <span :class="stat.trendUp ? 'trend-up' : 'trend-down'">{{ stat.trendText }}</span>
            <span class="vs-text">较上周</span>
          </div>
        </div>
      </div>
    </div>

    <el-row :gutter="20" class="content-row">
      <el-col :span="15">
        <div class="panel-card card-shadow" v-loading="todoLoading">
          <div class="panel-header">
            <div class="panel-title">
              <el-icon><List /></el-icon>
              <span>待办队列</span>
              <el-tag type="danger" effect="dark" round size="small">
                {{ todoList.length }} 条待处理
              </el-tag>
            </div>
            <div class="panel-actions">
              <el-radio-group v-model="todoFilter" size="small" @change="handleFilterChange">
                <el-radio-button label="all">全部</el-radio-button>
                <el-radio-button label="pending_accept">指派给我</el-radio-button>
                <el-radio-button label="accepted">处理中</el-radio-button>
                <el-radio-button label="verified">复核</el-radio-button>
              </el-radio-group>
              <el-button link type="primary" @click="goToApplications">
                查看全部 <el-icon><ArrowRight /></el-icon>
              </el-button>
            </div>
          </div>

          <el-table
            :data="filteredTodoList"
            style="width: 100%"
            :header-cell-style="{ background: '#fafafa' }"
            @row-click="goToDetail"
            class="todo-table"
          >
            <el-table-column label="申请编号" width="130">
              <template #default="{ row }">
                <span class="app-id">{{ row.code }}</span>
              </template>
            </el-table-column>
            <el-table-column label="学生姓名" width="120">
              <template #default="{ row }">
                <div class="student-cell">
                  <el-avatar :size="28" style="background: #409eff;">
                    {{ (row.studentName || '学').charAt(0) }}
                  </el-avatar>
                  <span>{{ row.studentName }}</span>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="状态" width="110">
              <template #default="{ row }">
                <StatusBadge :status="row.status" size="small" />
              </template>
            </el-table-column>
            <el-table-column label="优先级" width="90">
              <template #default="{ row }">
                <PriorityTag :priority="row.priority" />
              </template>
            </el-table-column>
            <el-table-column label="截止时间" width="180">
              <template #default="{ row }">
                <DeadlineTag :deadline="row.deadline" />
              </template>
            </el-table-column>
            <el-table-column label="操作" width="100" fixed="right">
              <template #default="{ row }">
                <el-button type="primary" link size="small" @click.stop="handleView(row)">
                  查看
                </el-button>
              </template>
            </el-table-column>
          </el-table>

          <el-empty v-if="!todoLoading && filteredTodoList.length === 0" description="暂无待办事项" />
        </div>
      </el-col>

      <el-col :span="9">
        <div class="panel-card card-shadow mb-20">
          <div class="panel-header">
            <div class="panel-title">
              <el-icon><InfoFilled /></el-icon>
              <span>处理依据说明</span>
            </div>
          </div>
          <el-collapse v-model="activeAccordion" class="rule-collapse">
            <el-collapse-item title="一、状态流转规则" name="1">
              <div class="rule-content">
                <div class="flow-list">
                  <div class="flow-item pending">
                    <b>pending_submit 待提交</b>
                    <el-icon><ArrowRight /></el-icon>
                    <span>教务老师创建申请，尚未提交</span>
                  </div>
                  <div class="flow-item">
                    <b>pending_accept 待接单</b>
                    <el-icon><ArrowRight /></el-icon>
                    <span>申请已提交，等待班主任接单</span>
                  </div>
                  <div class="flow-item">
                    <b>accepted 已接单</b>
                    <el-icon><ArrowRight /></el-icon>
                    <span>班主任正在核验材料与信息</span>
                  </div>
                  <div class="flow-item">
                    <b>verified 已核验</b>
                    <el-icon><ArrowRight /></el-icon>
                    <span>班主任核验通过，等待校长复核</span>
                  </div>
                  <div class="flow-item">
                    <b>archived 已归档</b>
                    <span style="color: #67c23a;">流程完成</span>
                  </div>
                  <div class="flow-item danger">
                    <b>returned 退回修改</b>
                    <el-icon><ArrowRight /></el-icon>
                    <span>材料/信息不全，返回教务修改后可重提</span>
                  </div>
                  <div class="flow-item danger">
                    <b>rejected 已驳回</b>
                    <span style="color: #f56c6c;">申请不成立，流程结束</span>
                  </div>
                </div>
              </div>
            </el-collapse-item>
            <el-collapse-item title="二、角色权限说明" name="2">
              <div class="rule-content">
                <el-descriptions :column="1" border size="small">
                  <el-descriptions-item label="教务老师（teacher_affairs）">
                    <div class="perm-list">
                      <el-tag size="small" type="primary">创建申请</el-tag>
                      <el-tag size="small" type="primary">编辑申请</el-tag>
                      <el-tag size="small" type="primary">提交申请</el-tag>
                      <el-tag size="small" type="primary">指派班主任</el-tag>
                      <el-tag size="small" type="primary">重提退回申请</el-tag>
                    </div>
                  </el-descriptions-item>
                  <el-descriptions-item label="班主任（class_teacher）">
                    <div class="perm-list">
                      <el-tag size="small" type="success">接单</el-tag>
                      <el-tag size="small" type="success">核验材料</el-tag>
                      <el-tag size="small" type="success">退回修改</el-tag>
                      <el-tag size="small" type="success">家长确认</el-tag>
                      <el-tag size="small" type="success">核验通过</el-tag>
                    </div>
                  </el-descriptions-item>
                  <el-descriptions-item label="校区校长（principal）">
                    <div class="perm-list">
                      <el-tag size="small" type="warning">复核通过</el-tag>
                      <el-tag size="small" type="warning">退回修改</el-tag>
                      <el-tag size="small" type="warning">驳回</el-tag>
                      <el-tag size="small" type="warning">归档</el-tag>
                      <el-tag size="small" type="warning">导出报表</el-tag>
                    </div>
                  </el-descriptions-item>
                </el-descriptions>
              </div>
            </el-collapse-item>
            <el-collapse-item title="三、材料要求说明" name="3">
              <div class="rule-content">
                <ul class="rule-list">
                  <li>
                    <span class="rule-num">1</span>
                    <div>
                      <b>附件凭证：</b>请假条、病历、医院证明等扫描件，支持 jpg/png/pdf/doc
                    </div>
                  </li>
                  <li>
                    <span class="rule-num">2</span>
                    <div>
                      <b>请假证明（leaveProof）：</b>班主任需填写请假事实核对结果，如请假日期、原因核实情况
                    </div>
                  </li>
                  <li>
                    <span class="rule-num">3</span>
                    <div>
                      <b>补课完成凭证（makeUpProof）：</b>班主任需填写补课时间、补课内容、补课老师确认
                    </div>
                  </li>
                  <li>
                    <span class="rule-num">4</span>
                    <div>
                      <b>家长确认：</b>parentConfirm 开关+签字附件双确认，缺一不可进入复核
                    </div>
                  </li>
                  <li>
                    <span class="rule-num">5</span>
                    <div>
                      <b>课时核销：</b>hoursUsed 字段需填写本次实际核销课时数量，数值须 ≤ 剩余课时
                    </div>
                  </li>
                </ul>
                <el-alert
                  class="mt-16"
                  type="warning"
                  :closable="false"
                  show-icon
                  title="材料不齐全将被退回，建议提交前核对以上 5 项是否满足要求。"
                />
              </div>
            </el-collapse-item>
          </el-collapse>
        </div>

        <div class="panel-card card-shadow">
          <div class="panel-header">
            <div class="panel-title">
              <el-icon><TrendCharts /></el-icon>
              <span>本月处理趋势</span>
            </div>
          </div>
          <div ref="trendChartRef" class="trend-chart"></div>
        </div>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import {
  Document,
  Clock,
  Warning,
  CircleCheck,
  List,
  ArrowRight,
  InfoFilled,
  TrendCharts,
  Top,
  Bottom
} from '@element-plus/icons-vue'
import * as echarts from 'echarts'
import { getOverview } from '@/api/statistics'
import { getApplicationList } from '@/api/applications'
import { useUserStore, ROLE_TYPES } from '@/stores/user'
import PriorityTag from '@/components/PriorityTag.vue'
import StatusBadge from '@/components/StatusBadge.vue'
import DeadlineTag from '@/components/DeadlineTag.vue'

const router = useRouter()
const userStore = useUserStore()

const todoFilter = ref('all')
const activeAccordion = ref('1')
const trendChartRef = ref(null)
const statsLoading = ref(false)
const todoLoading = ref(false)

const overview = ref({
  total: 0,
  pending: 0,
  processing: 0,
  warning: 0,
  archived: 0
})

const todoList = ref([])

const statCards = computed(() => [
  {
    label: '申请总数',
    value: overview.value.total || 0,
    icon: Document,
    iconClass: 'icon-primary',
    valueClass: 'primary',
    trendUp: true,
    trendText: '12.5%'
  },
  {
    label: '待接单/处理',
    value: overview.value.pending || 0,
    icon: Clock,
    iconClass: 'icon-warning',
    valueClass: 'warning',
    trendUp: false,
    trendText: '8.3%'
  },
  {
    label: '待复核',
    value: overview.value.processing || 0,
    icon: Warning,
    iconClass: 'icon-danger',
    valueClass: 'danger',
    trendUp: true,
    trendText: '5.2%'
  },
  {
    label: '预警数量',
    value: overview.value.warning || 0,
    icon: CircleCheck,
    iconClass: 'icon-success',
    valueClass: 'success',
    trendUp: false,
    trendText: '15.0%'
  }
])

const filteredTodoList = computed(() => {
  if (todoFilter.value === 'all') return todoList.value
  return todoList.value.filter(t => t.status === todoFilter.value)
})

const fetchOverview = async () => {
  statsLoading.value = true
  try {
    const res = await getOverview()
    const data = res.data || res.result || res
    overview.value = {
      total: data.total || 0,
      pending: data.pending || data.pendingCount || 0,
      processing: data.processing || data.processingCount || data.verified || 0,
      warning: data.warning || data.warningCount || 0,
      archived: data.archived || 0
    }
  } catch (err) {
    console.error('获取统计失败', err)
  } finally {
    statsLoading.value = false
  }
}

const fetchTodoList = async () => {
  todoLoading.value = true
  try {
    let params = { pageSize: 100 }
    const userId = userStore.currentUser.id
    const role = userStore.currentRole
    const includeStatuses = []

    if (role === ROLE_TYPES.TEACHER_AFFAIRS) {
      includeStatuses.push('pending_submit', 'pending_accept', 'accepted', 'verified', 'returned')
      if (userId) params.creatorId = userId
    } else if (role === ROLE_TYPES.CLASS_TEACHER) {
      includeStatuses.push('pending_accept', 'accepted', 'returned')
      if (userId) params.assigneeId = userId
    } else if (role === ROLE_TYPES.PRINCIPAL) {
      includeStatuses.push('verified')
    }

    const res = await getApplicationList(params)
    const data = res.data || res.result || res
    const list = Array.isArray(data) ? data : (data.list || data.records || [])
    todoList.value = list.filter(t => includeStatuses.includes(t.status))
  } catch (err) {
    console.error('获取待办列表失败', err)
    todoList.value = []
  } finally {
    todoLoading.value = false
  }
}

const handleFilterChange = () => {}

const goToApplications = () => router.push('/applications')
const goToDetail = (row) => router.push(`/applications/${row.id}`)
const handleView = (row) => {
  router.push(`/applications/${row.id}`)
}

const initTrendChart = () => {
  if (!trendChartRef.value) return
  const chart = echarts.init(trendChartRef.value)
  chart.setOption({
    tooltip: {
      trigger: 'axis'
    },
    grid: {
      left: '3%',
      right: '4%',
      bottom: '3%',
      top: '10%',
      containLabel: true
    },
    legend: {
      data: ['新增', '完成'],
      icon: 'roundRect',
      itemWidth: 10,
      itemHeight: 10
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: ['6/08', '6/09', '6/10', '6/11', '6/12', '6/13', '6/14'],
      axisLine: { lineStyle: { color: '#e4e7ed' } },
      axisLabel: { color: '#909399' }
    },
    yAxis: {
      type: 'value',
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: '#909399' },
      splitLine: { lineStyle: { type: 'dashed', color: '#f2f6fc' } }
    },
    series: [
      {
        name: '新增',
        type: 'line',
        smooth: true,
        symbol: 'circle',
        symbolSize: 6,
        data: [8, 12, 6, 15, 9, 11, 7],
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: 'rgba(64, 158, 255, 0.3)' },
            { offset: 1, color: 'rgba(64, 158, 255, 0.05)' }
          ])
        },
        lineStyle: { width: 2, color: '#409eff' },
        itemStyle: { color: '#409eff' }
      },
      {
        name: '完成',
        type: 'line',
        smooth: true,
        symbol: 'circle',
        symbolSize: 6,
        data: [5, 9, 8, 11, 7, 13, 10],
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: 'rgba(103, 194, 58, 0.3)' },
            { offset: 1, color: 'rgba(103, 194, 58, 0.05)' }
          ])
        },
        lineStyle: { width: 2, color: '#67c23a' },
        itemStyle: { color: '#67c23a' }
      }
    ]
  })
}

onMounted(() => {
  fetchOverview()
  fetchTodoList()
  nextTick(() => {
    initTrendChart()
  })
})
</script>

<style scoped lang="scss">
.dashboard-page {
  .stats-row {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 16px;
    margin-bottom: 20px;

    .stat-card {
      background: #fff;
      border-radius: 10px;
      padding: 20px;
      display: flex;
      gap: 16px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
      transition: all 0.3s;

      &:hover {
        transform: translateY(-3px);
        box-shadow: 0 6px 16px rgba(0, 0, 0, 0.1);
      }

      .stat-icon {
        width: 52px;
        height: 52px;
        border-radius: 12px;
        display: flex;
        align-items: center;
        justify-content: center;
        color: #fff;
        flex-shrink: 0;

        &.icon-primary {
          background: linear-gradient(135deg, #409eff 0%, #1890ff 100%);
        }

        &.icon-warning {
          background: linear-gradient(135deg, #e6a23c 0%, #fa8c16 100%);
        }

        &.icon-danger {
          background: linear-gradient(135deg, #f56c6c 0%, #ff4d4f 100%);
        }

        &.icon-success {
          background: linear-gradient(135deg, #67c23a 0%, #52c41a 100%);
        }
      }

      .stat-content {
        flex: 1;

        .stat-label {
          font-size: 13px;
          color: #909399;
          margin-bottom: 6px;
        }

        .stat-value {
          font-size: 28px;
          font-weight: 700;
          line-height: 1.2;
          margin-bottom: 8px;

          &.primary { color: #409eff; }
          &.warning { color: #e6a23c; }
          &.danger { color: #f56c6c; }
          &.success { color: #67c23a; }
        }

        .stat-footer {
          font-size: 12px;
          color: #c0c4cc;
          display: flex;
          align-items: center;
          gap: 4px;

          .trend-icon {
            font-size: 12px;
          }

          .trend-up { color: #f56c6c; }
          .trend-down { color: #67c23a; }

          .vs-text {
            margin-left: 4px;
          }
        }
      }
    }
  }

  .content-row {
    margin: 0;
  }

  .panel-card {
    background: #fff;
    border-radius: 10px;
    padding: 20px;

    .panel-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 16px;

      .panel-title {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 16px;
        font-weight: 600;
        color: #303133;

        .el-icon {
          color: #409eff;
        }
      }

      .panel-actions {
        display: flex;
        align-items: center;
        gap: 12px;
      }
    }

    .todo-table {
      cursor: pointer;

      :deep(.el-table__row) {
        transition: background 0.2s;

        &:hover {
          background: #f5f7fa;
        }
      }

      .app-id {
        font-family: 'SF Mono', Consolas, monospace;
        color: #409eff;
        font-weight: 500;
      }

      .student-cell {
        display: flex;
        align-items: center;
        gap: 8px;
      }
    }

    .rule-collapse {
      :deep(.el-collapse-item__header) {
        font-weight: 500;
        color: #303133;
        border-bottom: 1px solid #ebeef5;
      }

      .rule-content {
        padding: 4px 0 8px;

        .flow-list {
          display: flex;
          flex-direction: column;
          gap: 8px;

          .flow-item {
            display: flex;
            align-items: center;
            gap: 8px;
            padding: 8px 12px;
            background: #f5f7fa;
            border-radius: 6px;
            font-size: 13px;
            color: #606266;

            b {
              color: #409eff;
              font-weight: 600;
            }

            .el-icon {
              color: #c0c4cc;
              font-size: 12px;
            }

            &.pending b {
              color: #909399;
            }

            &.danger b {
              color: #f56c6c;
            }
          }
        }

        .perm-list {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
        }

        .rule-list {
          margin: 0;
          padding: 0;

          li {
            list-style: none;
            padding: 8px 0;
            display: flex;
            align-items: flex-start;
            gap: 10px;
            color: #606266;
            line-height: 1.6;

            .rule-num {
              display: inline-flex;
              align-items: center;
              justify-content: center;
              width: 22px;
              height: 22px;
              border-radius: 50%;
              background: #ecf5ff;
              color: #409eff;
              font-size: 12px;
              font-weight: 600;
              flex-shrink: 0;
            }

            b {
              color: #303133;
            }
          }
        }
      }
    }

    .trend-chart {
      width: 100%;
      height: 260px;
    }
  }
}
</style>
