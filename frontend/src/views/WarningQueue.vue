<template>
  <div class="warning-queue-page">
    <div class="page-header">
      <div>
        <div class="page-title">预警队列</div>
        <div class="page-subtitle">实时监控截止日期，提前发现临期和逾期的申请</div>
      </div>
      <div class="header-actions">
        <el-button :icon="Refresh" plain @click="refreshData" :loading="loading">
          刷新
        </el-button>
        <el-button type="danger" plain :icon="Bell" @click="handleBatchRemind" :disabled="overdueList.length + approachingList.length === 0">
          批量催办
        </el-button>
      </div>
    </div>

    <div class="stats-row" v-loading="loading">
      <div
        class="warning-stat-card stat-normal"
        @click="filterByType('normal')"
        :class="{ active: warningLevel === 'normal' }"
      >
        <div class="stat-icon">
          <el-icon :size="26"><CircleCheck /></el-icon>
        </div>
        <div class="stat-info">
          <div class="stat-label">正常时间</div>
          <div class="stat-value">{{ normalList.length }}</div>
        </div>
        <div class="stat-arrow">
          <el-icon><ArrowRight /></el-icon>
        </div>
      </div>

      <div
        class="warning-stat-card stat-warning"
        @click="filterByType('warning')"
        :class="{ active: warningLevel === 'warning' }"
      >
        <div class="stat-icon">
          <el-icon :size="26"><Clock /></el-icon>
        </div>
        <div class="stat-info">
          <div class="stat-label">临期预警（3天内）</div>
          <div class="stat-value">{{ approachingList.length }}</div>
        </div>
        <div class="stat-arrow">
          <el-icon><ArrowRight /></el-icon>
        </div>
      </div>

      <div
        class="warning-stat-card stat-overdue"
        @click="filterByType('overdue')"
        :class="{ active: warningLevel === 'overdue' }"
      >
        <div class="stat-icon">
          <el-icon :size="26"><WarningFilled /></el-icon>
        </div>
        <div class="stat-info">
          <div class="stat-label">已逾期</div>
          <div class="stat-value">{{ overdueList.length }}</div>
        </div>
        <div class="stat-arrow">
          <el-icon><ArrowRight /></el-icon>
        </div>
      </div>
    </div>

    <div class="filter-bar-card card-shadow mb-16">
      <div class="filter-group">
        <span class="filter-label">预警级别：</span>
        <el-radio-group v-model="warningLevel" size="default">
          <el-radio-button label="all">全部</el-radio-button>
          <el-radio-button label="overdue">
            <el-icon><CircleClose /></el-icon> 逾期
          </el-radio-button>
          <el-radio-button label="warning">
            <el-icon><Timer /></el-icon> 临期
          </el-radio-button>
          <el-radio-button label="normal">
            <el-icon><CircleCheck /></el-icon> 正常
          </el-radio-button>
        </el-radio-group>
      </div>
      <div class="filter-group">
        <span class="filter-label">快速筛选：</span>
        <el-button-group>
          <el-button :type="quickFilter === 'today' ? 'primary' : 'default'" @click="quickFilter = 'today'">
            今日截止
          </el-button>
          <el-button :type="quickFilter === 'tomorrow' ? 'primary' : 'default'" @click="quickFilter = 'tomorrow'">
            明日截止
          </el-button>
          <el-button :type="quickFilter === 'week' ? 'primary' : 'default'" @click="quickFilter = 'week'">
            本周内
          </el-button>
          <el-button :type="quickFilter === '' ? 'primary' : 'default'" @click="quickFilter = ''">
            重置
          </el-button>
        </el-button-group>
      </div>
    </div>

    <div class="warning-list-card card-shadow" v-loading="loading">
      <div v-if="filteredWarnings.length === 0" class="empty-wrap">
        <el-empty description="暂无预警数据" :image-size="100">
          <template #image>
            <el-icon :size="80" color="#dcdfe6"><CircleCheck /></el-icon>
          </template>
          <el-button type="primary" @click="warningLevel = 'all'">查看全部</el-button>
        </el-empty>
      </div>

      <div v-else class="warning-list">
        <div
          v-for="(item, idx) in filteredWarnings"
          :key="item.id || idx"
          class="warning-item"
          :class="`warning-${item.level}`"
        >
          <div class="warning-indicator" />
          <div class="warning-main">
            <div class="warning-header-row">
              <div class="id-cell">
                <el-tag type="info" effect="plain" round class="id-tag">{{ item.id }}</el-tag>
                <PriorityTag :priority="item.priority" />
                <StatusBadge :status="item.status" size="small" />
                <el-tag
                  size="small"
                  effect="dark"
                  :type="item.level === 'overdue' ? 'danger' : (item.level === 'warning' ? 'warning' : 'success')"
                  class="level-tag"
                >
                  {{ item.remainingText }}
                </el-tag>
              </div>
            </div>

            <div class="warning-body-row">
              <div class="student-cell">
                <el-avatar :size="40" style="background: #409eff;">
                  {{ (item.studentName || '学').charAt(0) }}
                </el-avatar>
                <div class="student-detail">
                  <div class="student-name">{{ item.studentName || '-' }}</div>
                  <div class="student-sub">
                    <span>{{ item.grade || '-' }} {{ item.className || '' }}</span>
                    <el-divider direction="vertical" />
                    <span>{{ item.course || '-' }}</span>
                    <el-divider direction="vertical" />
                    <span>{{ item.type === 'hour_writeoff' ? '课时核销' : '请假补课' }}</span>
                  </div>
                </div>
              </div>

              <div class="info-cells">
                <div class="info-cell">
                  <div class="info-label">课时</div>
                  <div class="info-value">
                    {{ item.type === 'leave_makeup' ? `请假${item.leaveHours || 0}h / ` : '' }}
                    补课{{ item.makeupHours || item.hoursUsed || 0 }}h
                  </div>
                </div>
                <div class="info-cell">
                  <div class="info-label">责任人</div>
                  <div class="info-value">
                    {{ item.assigneeName || item.owner || '待指派' }}
                  </div>
                </div>
                <div class="info-cell">
                  <div class="info-label">截止日期</div>
                  <div class="info-value">
                    {{ item.deadline || '-' }}
                  </div>
                </div>
              </div>
            </div>

            <div class="warning-footer-row">
              <div class="reason-text">
                <el-icon><ChatDotRound /></el-icon>
                <b>事由：</b>{{ item.reason || '未填写原因' }}
              </div>
              <div class="action-buttons">
                <el-button size="small" :icon="View" @click="goToDetail(item)">查看详情</el-button>
                <el-button
                  size="small"
                  type="primary"
                  :icon="Message"
                  @click="handleRemind(item)"
                >
                  催办
                </el-button>
                <el-button
                  v-if="item.level === 'overdue'"
                  size="small"
                  type="danger"
                  :icon="Warning"
                  @click="handleOverdueProcess(item)"
                >
                  处理时限问题
                </el-button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import dayjs from 'dayjs'
import {
  Refresh,
  Bell,
  ArrowRight,
  CircleClose,
  Timer,
  CircleCheck,
  View,
  Message,
  Warning,
  ChatDotRound,
  WarningFilled,
  Clock
} from '@element-plus/icons-vue'
import { getOverdueWarnings, getApproachingWarnings, getWarningList } from '@/api/warnings'
import { getApplicationList } from '@/api/applications'
import PriorityTag from '@/components/PriorityTag.vue'
import StatusBadge from '@/components/StatusBadge.vue'

const router = useRouter()

const loading = ref(false)
const warningLevel = ref('all')
const quickFilter = ref('')
const overdueList = ref([])
const approachingList = ref([])
const normalList = ref([])

const decorateWithLevel = (list, levelOverride = null) => {
  return list.map(item => {
    let level = levelOverride
    let remainingText = ''
    let diffDays = 0

    if (!level) {
      const now = dayjs().startOf('day')
      const dead = dayjs(item.deadline).startOf('day')
      diffDays = dead.diff(now, 'day')

      if (diffDays < 0) {
        level = 'overdue'
      } else if (diffDays <= 3) {
        level = 'warning'
      } else {
        level = 'normal'
      }
    } else {
      const now = dayjs().startOf('day')
      const dead = dayjs(item.deadline).startOf('day')
      diffDays = dead.diff(now, 'day')
    }

    if (level === 'overdue') {
      remainingText = `逾期${Math.abs(diffDays)}天`
    } else if (diffDays === 0) {
      remainingText = '今日截止'
    } else if (diffDays === 1) {
      remainingText = '明日截止'
    } else if (diffDays > 0) {
      remainingText = `剩${diffDays}天`
    } else {
      remainingText = `逾期${Math.abs(diffDays)}天`
    }

    return {
      ...item,
      level,
      remainingText,
      diffDays
    }
  })
}

const fetchWarnings = async () => {
  loading.value = true
  try {
    const [overdueRes, approachingRes, allRes] = await Promise.all([
      getOverdueWarnings(),
      getApproachingWarnings({ days: 3 }),
      getApplicationList({ pageSize: 1000 })
    ])

    const overdueData = overdueRes.data || overdueRes.result || overdueRes
    const approachingData = approachingRes.data || approachingRes.result || approachingRes
    const allData = allRes.data || allRes.result || allRes

    const overdueRaw = Array.isArray(overdueData) ? overdueData : (overdueData.list || overdueData.records || [])
    const approachingRaw = Array.isArray(approachingData) ? approachingData : (approachingData.list || approachingData.records || [])
    const allRaw = Array.isArray(allData) ? allData : (allData.list || allData.records || allData.rows || [])

    overdueList.value = decorateWithLevel(overdueRaw, 'overdue')

    const overdueIds = new Set(overdueRaw.map(i => i.id))
    const filteredApproaching = approachingRaw.filter(i => !overdueIds.has(i.id))
    approachingList.value = decorateWithLevel(filteredApproaching, 'warning')

    const warningIds = new Set([...overdueRaw, ...approachingRaw].map(i => i.id))
    const normalRaw = allRaw.filter(item => {
      if (!item.deadline || warningIds.has(item.id)) return false
      if (['archived', 'rejected', 'cancelled'].includes(item.status)) return false
      const now = dayjs().startOf('day')
      const dead = dayjs(item.deadline).startOf('day')
      return dead.diff(now, 'day') > 3
    })
    normalList.value = decorateWithLevel(normalRaw)
  } catch (err) {
    console.error('获取预警数据失败', err)
    overdueList.value = []
    approachingList.value = []
    normalList.value = []
  } finally {
    loading.value = false
  }
}

const allWarnings = computed(() => [
  ...overdueList.value,
  ...approachingList.value,
  ...normalList.value
])

const filteredWarnings = computed(() => {
  let list = allWarnings.value

  if (warningLevel.value !== 'all') {
    list = list.filter(i => i.level === warningLevel.value)
  }

  if (quickFilter.value) {
    const today = dayjs().startOf('day')
    list = list.filter(i => {
      if (!i.deadline) return false
      const dead = dayjs(i.deadline).startOf('day')
      if (quickFilter.value === 'today') return dead.diff(today, 'day') === 0
      if (quickFilter.value === 'tomorrow') return dead.diff(today, 'day') === 1
      if (quickFilter.value === 'week') {
        const diff = dead.diff(today, 'day')
        return diff >= 0 && diff <= 7
      }
      return true
    })
  }

  return list.sort((a, b) => a.diffDays - b.diffDays)
})

const filterByType = (type) => {
  warningLevel.value = type
}

const refreshData = () => {
  fetchWarnings()
  ElMessage.success('数据已刷新')
}

const goToDetail = (item) => {
  router.push(`/applications/${item.id}`)
}

const handleRemind = (item) => {
  ElMessageBox.confirm(
    `确认向「${item.assigneeName || item.owner || '责任人'}」发送催办通知？`,
    '催办确认',
    {
      type: 'warning',
      confirmButtonText: '确认催办',
      cancelButtonText: '取消'
    }
  ).then(() => {
    ElMessage.success(`已向「${item.assigneeName || item.owner || '责任人'}」发送催办通知`)
  }).catch(() => {})
}

const handleOverdueProcess = (item) => {
  ElMessageBox.prompt(
    `请填写时限问题处理说明：\n${item.id} - ${item.studentName}\n已逾期 ${Math.abs(item.diffDays)} 天`,
    '时限问题处理',
    {
      confirmButtonText: '提交处理',
      cancelButtonText: '取消',
      inputType: 'textarea',
      inputPlaceholder: '请说明逾期原因、处理措施，并计划完成时间',
      inputValidator: (v) => !!v || '请填写处理说明'
    }
  ).then(({ value }) => {
    ElMessage.success('时限问题处理记录已提交，校长将收到通知')
    router.push(`/applications/${item.id}`)
  }).catch(() => {})
}

const handleBatchRemind = () => {
  const list = [...overdueList.value, ...approachingList.value]
  if (list.length === 0) {
    ElMessage.info('当前没有需要催办的申请')
    return
  }
  ElMessageBox.confirm(
    `确认向 ${list.length} 位责任人发送批量催办通知？`,
    '批量催办',
    {
      type: 'warning',
      confirmButtonText: '确认催办',
      cancelButtonText: '取消'
    }
  ).then(() => {
    ElMessage.success(`已向 ${list.length} 位责任人发送催办通知`)
  }).catch(() => {})
}

onMounted(() => {
  fetchWarnings()
})
</script>

<style scoped lang="scss">
.warning-queue-page {
  .page-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 16px;

    .page-title {
      font-size: 22px;
      font-weight: 600;
      color: #1f2937;
      margin-bottom: 4px;
    }

    .page-subtitle {
      font-size: 13px;
      color: #909399;
    }

    .header-actions {
      display: flex;
      gap: 10px;
    }
  }

  .stats-row {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 16px;
    margin-bottom: 20px;

    .warning-stat-card {
      background: #fff;
      border-radius: 10px;
      padding: 20px;
      display: flex;
      align-items: center;
      gap: 16px;
      cursor: pointer;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
      transition: all 0.3s;
      border: 2px solid transparent;

      &:hover {
        transform: translateY(-3px);
        box-shadow: 0 6px 16px rgba(0, 0, 0, 0.1);
      }

      &.stat-overdue {
        border-left: 4px solid #f56c6c;

        .stat-icon { background: linear-gradient(135deg, #ff6b6b, #f56c6c); }
        .stat-value { color: #f56c6c; }
        &:hover, &.active { border-color: #ff6b6b; }
      }

      &.stat-warning {
        border-left: 4px solid #e6a23c;

        .stat-icon { background: linear-gradient(135deg, #ffd43b, #e6a23c); }
        .stat-value { color: #e6a23c; }
        &:hover, &.active { border-color: #ffd43b; }
      }

      &.stat-normal {
        border-left: 4px solid #67c23a;

        .stat-icon { background: linear-gradient(135deg, #95de64, #67c23a); }
        .stat-value { color: #67c23a; }
        &:hover, &.active { border-color: #95de64; }
      }

      .stat-icon {
        width: 56px;
        height: 56px;
        border-radius: 12px;
        display: flex;
        align-items: center;
        justify-content: center;
        color: #fff;
        flex-shrink: 0;
      }

      .stat-info {
        flex: 1;

        .stat-label {
          font-size: 13px;
          color: #909399;
          margin-bottom: 4px;
        }

        .stat-value {
          font-size: 28px;
          font-weight: 700;
          line-height: 1.2;
        }
      }

      .stat-arrow {
        color: #c0c4cc;
      }
    }
  }

  .filter-bar-card {
    background: #fff;
    border-radius: 8px;
    padding: 16px 20px;
    display: flex;
    flex-wrap: wrap;
    gap: 24px;
    align-items: center;

    .filter-group {
      display: flex;
      align-items: center;
      gap: 12px;

      .filter-label {
        font-size: 14px;
        color: #606266;
        font-weight: 500;
        flex-shrink: 0;
      }
    }
  }

  .warning-list-card {
    background: #fff;
    border-radius: 10px;
    padding: 16px;

    .empty-wrap {
      padding: 60px 0;
    }

    .warning-list {
      display: flex;
      flex-direction: column;
      gap: 14px;

      .warning-item {
        display: flex;
        gap: 0;
        border-radius: 10px;
        overflow: hidden;
        border: 1px solid #ebeef5;
        transition: all 0.3s;

        &:hover {
          box-shadow: 0 4px 16px rgba(0, 0, 0, 0.08);
          transform: translateX(2px);
        }

        .warning-indicator {
          width: 6px;
          flex-shrink: 0;
        }

        &.warning-overdue {
          border-color: #ffccc7;
          background: linear-gradient(90deg, #fff1f0 0%, #fff 5%);

          .warning-indicator { background: #f56c6c; }
        }

        &.warning-warning {
          border-color: #ffd591;
          background: linear-gradient(90deg, #fff7e6 0%, #fff 5%);

          .warning-indicator { background: #e6a23c; }
        }

        &.warning-normal {
          .warning-indicator { background: #67c23a; }
        }

        .warning-main {
          flex: 1;
          padding: 16px 20px;

          .warning-header-row {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 14px;

            .id-cell {
              display: flex;
              align-items: center;
              gap: 10px;
              flex-wrap: wrap;

              .id-tag {
                font-family: 'SF Mono', Consolas, monospace;
              }

              .level-tag {
                font-weight: 600;
              }
            }
          }

          .warning-body-row {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            gap: 24px;
            margin-bottom: 14px;

            .student-cell {
              display: flex;
              align-items: center;
              gap: 12px;

              .student-detail {
                .student-name {
                  font-size: 16px;
                  font-weight: 600;
                  color: #303133;
                  margin-bottom: 4px;
                }

                .student-sub {
                  display: flex;
                  align-items: center;
                  gap: 4px;
                  font-size: 12px;
                  color: #909399;

                  :deep(.el-divider--vertical) {
                    height: 10px;
                  }
                }
              }
            }

            .info-cells {
              display: flex;
              gap: 32px;

              .info-cell {
                text-align: left;
                min-width: 100px;

                .info-label {
                  font-size: 12px;
                  color: #909399;
                  margin-bottom: 4px;
                }

                .info-value {
                  font-size: 14px;
                  font-weight: 500;
                  color: #303133;
                }
              }
            }
          }

          .warning-footer-row {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding-top: 12px;
            border-top: 1px dashed #ebeef5;
            gap: 16px;

            .reason-text {
              display: flex;
              align-items: flex-start;
              gap: 6px;
              font-size: 13px;
              color: #606266;
              flex: 1;
              line-height: 1.6;
              padding-top: 4px;

              .el-icon {
                color: #909399;
                margin-top: 2px;
                flex-shrink: 0;
              }

              b {
                color: #303133;
              }
            }

            .action-buttons {
              display: flex;
              gap: 6px;
              flex-shrink: 0;
            }
          }
        }
      }
    }
  }
}
</style>
