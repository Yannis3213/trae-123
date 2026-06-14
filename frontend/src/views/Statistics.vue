<template>
  <div class="statistics-page">
    <h2 class="page-title">统计报表</h2>

    <div class="card">
      <div class="section-title">
        <span>按状态统计</span>
        <el-button type="primary" link style="float: right; margin: 0" @click="loadData" :icon="Refresh">
          刷新
        </el-button>
      </div>
      <el-row :gutter="20" class="stat-row">
        <el-col :xs="12" :sm="8">
          <div class="mini-stat info">
            <div class="mini-stat-num">{{ statistics.by_status.pending_assign || 0 }}</div>
            <div class="mini-stat-label">待分派</div>
          </div>
        </el-col>
        <el-col :xs="12" :sm="8">
          <div class="mini-stat warning">
            <div class="mini-stat-num">{{ statistics.by_status.assigned || 0 }}</div>
            <div class="mini-stat-label">已转办</div>
          </div>
        </el-col>
        <el-col :xs="12" :sm="8">
          <div class="mini-stat success">
            <div class="mini-stat-num">{{ statistics.by_status.visited || 0 }}</div>
            <div class="mini-stat-label">已回访</div>
          </div>
        </el-col>
      </el-row>
    </div>

    <div class="card" style="margin-top: 20px">
      <div class="section-title">
        <span>按预警状态统计</span>
      </div>
      <el-row :gutter="20" class="stat-row">
        <el-col :xs="12" :sm="8">
          <div class="mini-stat success">
            <div class="mini-stat-num">{{ statistics.by_warning.normal || 0 }}</div>
            <div class="mini-stat-label">正常</div>
          </div>
        </el-col>
        <el-col :xs="12" :sm="8">
          <div class="mini-stat warning">
            <div class="mini-stat-num">{{ statistics.by_warning.warning || 0 }}</div>
            <div class="mini-stat-label">临期（3天内）</div>
          </div>
        </el-col>
        <el-col :xs="12" :sm="8">
          <div class="mini-stat danger">
            <div class="mini-stat-num">{{ statistics.by_warning.overdue || 0 }}</div>
            <div class="mini-stat-label">逾期</div>
          </div>
        </el-col>
      </el-row>
    </div>

    <div class="card" style="margin-top: 20px">
      <div class="section-title">
        <span>按处理角色统计</span>
      </div>
      <el-table :data="roleStats" size="default" border style="width: 100%" v-loading="loading">
        <el-table-column prop="role" label="角色" width="200" />
        <el-table-column prop="count" label="单据数量" width="200" align="center" />
        <el-table-column label="占比">
          <template #default="{ row }">
            <el-progress :percentage="getPercentage(row.count)" :stroke-width="14" />
          </template>
        </el-table-column>
      </el-table>
    </div>

    <div class="card" style="margin-top: 20px">
      <div class="section-title">
        <span>详细统计数据</span>
      </div>
      <el-table :data="detailStats" size="default" border style="width: 100%">
        <el-table-column prop="category" label="分类" width="200" />
        <el-table-column prop="label" label="项目" width="200" />
        <el-table-column prop="value" label="数量" width="200" align="center" />
      </el-table>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { Refresh } from '@element-plus/icons-vue'
import { useOrderStore } from '@/stores/order'
import { getRoleText } from '@/stores/order'
import { ElMessage } from 'element-plus'

const orderStore = useOrderStore()
const loading = ref(false)

const statistics = computed(() => orderStore.statistics)

const roleStats = computed(() => {
  const s = statistics.value.by_role || {}
  return [
    { role: getRoleText('operations'), count: s.operations || 0 },
    { role: getRoleText('warehouse'), count: s.warehouse || 0 },
    { role: getRoleText('shop_owner'), count: s.shop_owner || 0 }
  ]
})

const totalCount = computed(() => {
  const s = statistics.value.by_status || {}
  return (s.pending_assign || 0) + (s.assigned || 0) + (s.visited || 0)
})

const getPercentage = (count) => {
  if (totalCount.value === 0) return 0
  return Math.round((count / totalCount.value) * 100)
}

const detailStats = computed(() => {
  const s = statistics.value
  const status = s.by_status || {}
  const warning = s.by_warning || {}
  const role = s.by_role || {}
  return [
    { category: '按状态', label: '待分派', value: status.pending_assign || 0 },
    { category: '按状态', label: '已转办', value: status.assigned || 0 },
    { category: '按状态', label: '已回访', value: status.visited || 0 },
    { category: '按预警', label: '正常', value: warning.normal || 0 },
    { category: '按预警', label: '临期', value: warning.warning || 0 },
    { category: '按预警', label: '逾期', value: warning.overdue || 0 },
    { category: '按角色', label: getRoleText('operations'), value: role.operations || 0 },
    { category: '按角色', label: getRoleText('warehouse'), value: role.warehouse || 0 },
    { category: '按角色', label: getRoleText('shop_owner'), value: role.shop_owner || 0 }
  ]
})

const loadData = async () => {
  loading.value = true
  try {
    await orderStore.fetchStatistics()
    ElMessage.success('数据已刷新')
  } catch (e) {
    ElMessage.error(e?.message || '加载失败')
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  loadData()
})
</script>

<style scoped>
.statistics-page {
  padding-bottom: 20px;
}

.page-title {
  font-size: 20px;
  font-weight: 600;
  margin-bottom: 20px;
  color: #303133;
}

.card {
  background: #fff;
  border-radius: 8px;
  padding: 20px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
}

.section-title {
  font-size: 16px;
  font-weight: 600;
  margin-bottom: 16px;
  color: #303133;
  padding-left: 10px;
  border-left: 3px solid #409eff;
  display: flex;
  align-items: center;
}

.stat-row {
  margin-bottom: 0;
}

.mini-stat {
  padding: 24px;
  border-radius: 8px;
  text-align: center;
  color: #fff;
}

.mini-stat.info {
  background: linear-gradient(135deg, #409eff 0%, #1890ff 100%);
}

.mini-stat.warning {
  background: linear-gradient(135deg, #e6a23c 0%, #fa8c16 100%);
}

.mini-stat.success {
  background: linear-gradient(135deg, #67c23a 0%, #52c41a 100%);
}

.mini-stat.danger {
  background: linear-gradient(135deg, #f56c6c 0%, #ff4d4f 100%);
}

.mini-stat-num {
  font-size: 32px;
  font-weight: 700;
  line-height: 1.2;
}

.mini-stat-label {
  font-size: 14px;
  opacity: 0.9;
  margin-top: 6px;
}
</style>
