<template>
  <div class="dashboard">
    <div class="page-header">
      <h2>促销任务工作台</h2>
      <p class="subtitle">生鲜超市-月底集中处理促销任务系统</p>
    </div>

    <el-row :gutter="16" class="stat-cards">
      <el-col :span="6">
        <el-card class="stat-card" shadow="hover">
          <div class="stat-content">
            <div class="stat-icon total"><el-icon><DataLine /></el-icon></div>
            <div class="stat-info">
              <div class="stat-value">{{ stats.total || 0 }}</div>
              <div class="stat-label">任务总数</div>
            </div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card class="stat-card" shadow="hover" @click="goToList('pending_assign')">
          <div class="stat-content">
            <div class="stat-icon pending"><el-icon><Clock /></el-icon></div>
            <div class="stat-info">
              <div class="stat-value">{{ stats.pending_assign || 0 }}</div>
              <div class="stat-label">待分派</div>
            </div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card class="stat-card" shadow="hover" @click="goToList('assigned')">
          <div class="stat-content">
            <div class="stat-icon assigned"><el-icon><UserFilled /></el-icon></div>
            <div class="stat-info">
              <div class="stat-value">{{ stats.assigned || 0 }}</div>
              <div class="stat-label">已转办</div>
            </div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card class="stat-card" shadow="hover" @click="goToList('pending_review')">
          <div class="stat-content">
            <div class="stat-icon review"><el-icon><DocumentChecked /></el-icon></div>
            <div class="stat-info">
              <div class="stat-value">{{ stats.pending_review || 0 }}</div>
              <div class="stat-label">待复核</div>
            </div>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="16" class="stat-cards">
      <el-col :span="6">
        <el-card class="stat-card" shadow="hover" @click="goToList('reviewed')">
          <div class="stat-content">
            <div class="stat-icon done"><el-icon><CircleCheckFilled /></el-icon></div>
            <div class="stat-info">
              <div class="stat-value">{{ stats.reviewed || 0 }}</div>
              <div class="stat-label">已回访</div>
            </div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card class="stat-card" shadow="hover" @click="goToList('returned')">
          <div class="stat-content">
            <div class="stat-icon returned"><el-icon><RefreshLeft /></el-icon></div>
            <div class="stat-info">
              <div class="stat-value">{{ stats.returned || 0 }}</div>
              <div class="stat-label">已退回</div>
            </div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card class="stat-card warning-card" shadow="hover" @click="goToListOverdue('warning')">
          <div class="stat-content">
            <div class="stat-icon warn"><el-icon><WarningFilled /></el-icon></div>
            <div class="stat-info">
              <div class="stat-value">{{ stats.warning || 0 }}</div>
              <div class="stat-label">临期任务</div>
            </div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card class="stat-card danger-card" shadow="hover" @click="goToListOverdue('overdue')">
          <div class="stat-content">
            <div class="stat-icon danger"><el-icon><CircleCloseFilled /></el-icon></div>
            <div class="stat-info">
              <div class="stat-value">{{ stats.overdue || 0 }}</div>
              <div class="stat-label">逾期任务</div>
            </div>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="16" class="main-content">
      <el-col :span="16">
        <el-card class="task-card">
          <template #header>
            <div class="card-header">
              <span>我的待办任务</span>
              <el-button type="primary" link @click="goToList('')">查看全部</el-button>
            </div>
          </template>
          <el-table :data="myTasks" stripe style="width: 100%" @row-click="goToDetail">
            <el-table-column prop="task_no" label="任务编号" width="160" />
            <el-table-column prop="title" label="任务标题" />
            <el-table-column prop="store" label="门店" width="120" />
            <el-table-column label="状态" width="100">
              <template #default="{ row }">
                <el-tag :type="getStatusType(row.status)" size="small">
                  {{ getStatusLabel(row.status) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="逾期级别" width="100">
              <template #default="{ row }">
                <el-tag v-if="row.overdue_level !== 'normal'" :type="getOverdueType(row.overdue_level)" size="small">
                  {{ getOverdueLabel(row.overdue_level) }}
                </el-tag>
                <span v-else class="normal-text">正常</span>
              </template>
            </el-table-column>
            <el-table-column prop="deadline" label="截止日期" width="120" />
          </el-table>
          <el-empty v-if="myTasks.length === 0" description="暂无待办任务" />
        </el-card>
      </el-col>
      <el-col :span="8">
        <el-card class="task-card">
          <template #header>
            <span>快捷操作</span>
          </template>
          <div class="quick-actions">
            <div v-if="currentRole === 'buyer'" class="action-group">
              <p class="action-title">采购员操作</p>
              <el-button type="primary" style="width: 100%" @click="goToCreate">
                <el-icon><Plus /></el-icon>登记促销任务
              </el-button>
              <el-button style="width: 100%; margin-top: 10px" @click="goToList('pending_assign')">
                待分派任务
              </el-button>
              <el-button style="width: 100%; margin-top: 10px" @click="goToList('reviewed')">
                已回访任务
              </el-button>
            </div>
            <div v-if="currentRole === 'store_manager'" class="action-group">
              <p class="action-title">门店主管操作</p>
              <el-button type="primary" style="width: 100%" @click="goToList('assigned')">
                待处理任务
              </el-button>
              <el-button style="width: 100%; margin-top: 10px" @click="goToList('in_progress')">
                处理中任务
              </el-button>
              <el-button style="width: 100%; margin-top: 10px" @click="goToList('returned')">
                已退回任务
              </el-button>
            </div>
            <div v-if="currentRole === 'area_supervisor'" class="action-group">
              <p class="action-title">区域督导操作</p>
              <el-button type="primary" style="width: 100%" @click="goToList('pending_review')">
                待复核任务
              </el-button>
              <el-button style="width: 100%; margin-top: 10px" @click="goToList('reviewed')">
                已回访任务
              </el-button>
            </div>
          </div>
        </el-card>

        <el-card class="task-card" style="margin-top: 16px">
          <template #header>
            <span>状态流转说明</span>
          </template>
          <div class="flow-desc">
            <div class="flow-item">
              <el-tag type="info">待分派</el-tag>
              <el-icon><ArrowRight /></el-icon>
              <el-tag type="warning">已转办</el-tag>
              <el-icon><ArrowRight /></el-icon>
              <el-tag type="primary">处理中</el-tag>
            </div>
            <div class="flow-item" style="margin-top: 8px">
              <el-tag type="primary">处理中</el-tag>
              <el-icon><ArrowRight /></el-icon>
              <el-tag type="danger">待复核</el-tag>
              <el-icon><ArrowRight /></el-icon>
              <el-tag type="success">已回访</el-tag>
              <el-icon><ArrowRight /></el-icon>
              <el-tag>已归档</el-tag>
            </div>
            <div class="flow-item" style="margin-top: 8px">
              <el-tag type="danger">待复核</el-tag>
              <el-icon><ArrowDown /></el-icon>
              <el-tag type="warning">已退回</el-tag>
              <el-icon><ArrowRight /></el-icon>
              <el-tag type="primary">处理中</el-tag>
            </div>
          </div>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { onMounted, ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { getTaskStats, listTasks } from '../api/task'
import { useUserStore } from '../store/user'
import { storeToRefs } from 'pinia'
import { STATUS_MAP, OVERDUE_MAP } from '../utils/constants'

const router = useRouter()
const userStore = useUserStore()
const { currentRole } = storeToRefs(userStore)

const stats = ref({})
const myTasks = ref([])

const getStatusLabel = (status) => STATUS_MAP[status]?.label || status
const getStatusType = (status) => STATUS_MAP[status]?.type || 'info'
const getOverdueLabel = (level) => OVERDUE_MAP[level]?.label || level
const getOverdueType = (level) => OVERDUE_MAP[level]?.type || 'info'

const loadStats = async () => {
  try {
    const res = await getTaskStats()
    stats.value = res.data || {}
  } catch (e) {
    console.error('加载统计数据失败', e)
  }
}

const loadMyTasks = async () => {
  try {
    const params = {
      current_role: currentRole.value,
      page_size: 10,
      page: 1
    }
    const res = await listTasks(params)
    myTasks.value = res.data?.list || []
  } catch (e) {
    console.error('加载我的任务失败', e)
  }
}

const goToList = (status) => {
  router.push({ path: '/tasks', query: { status } })
}

const goToListOverdue = (level) => {
  router.push({ path: '/tasks', query: { overdue_level: level } })
}

const goToCreate = () => {
  router.push('/tasks/create')
}

const goToDetail = (row) => {
  router.push(`/tasks/${row.id}`)
}

onMounted(() => {
  loadStats()
  loadMyTasks()
})
</script>

<style scoped>
.dashboard {
  padding: 0;
}
.page-header {
  margin-bottom: 20px;
}
.page-header h2 {
  margin: 0 0 4px 0;
  color: #2b5f3e;
}
.subtitle {
  margin: 0;
  color: #909399;
  font-size: 14px;
}
.stat-cards {
  margin-bottom: 20px;
}
.stat-card {
  cursor: pointer;
  transition: all 0.3s;
}
.stat-card:hover {
  transform: translateY(-2px);
}
.stat-content {
  display: flex;
  align-items: center;
  gap: 16px;
}
.stat-icon {
  width: 56px;
  height: 56px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28px;
  color: white;
}
.stat-icon.total { background: linear-gradient(135deg, #667eea, #764ba2); }
.stat-icon.pending { background: linear-gradient(135deg, #f093fb, #f5576c); }
.stat-icon.assigned { background: linear-gradient(135deg, #fa709a, #fee140); }
.stat-icon.review { background: linear-gradient(135deg, #30cfd0, #330867); }
.stat-icon.done { background: linear-gradient(135deg, #a8edea, #fed6e3); color: #67c23a; }
.stat-icon.returned { background: linear-gradient(135deg, #ff9a9e, #fecfef); color: #f56c6c; }
.stat-icon.warn { background: linear-gradient(135deg, #ffecd2, #fcb69f); color: #e6a23c; }
.stat-icon.danger { background: linear-gradient(135deg, #ff6e7f, #bfe9ff); color: #f56c6c; }
.stat-value {
  font-size: 28px;
  font-weight: 600;
  color: #303133;
  line-height: 1;
}
.stat-label {
  font-size: 14px;
  color: #909399;
  margin-top: 4px;
}
.warning-card { border-left: 4px solid #e6a23c; }
.danger-card { border-left: 4px solid #f56c6c; }
.main-content {
  margin-top: 4px;
}
.task-card {
  margin-bottom: 0;
}
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.normal-text {
  color: #909399;
  font-size: 12px;
}
.quick-actions {
  padding: 10px 0;
}
.action-title {
  font-weight: 600;
  color: #303133;
  margin: 0 0 10px 0;
}
.flow-desc {
  padding: 10px 0;
}
.flow-item {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
</style>
