<template>
  <div>
    <el-row :gutter="20" class="mb-20">
      <el-col :span="6" v-for="item in statCards" :key="item.key">
        <el-card class="card-shadow stat-card" :body-style="{ padding: '24px' }">
          <div class="flex-center" style="gap: 16px">
            <div class="stat-icon" :style="{ background: item.bgColor }">
              <el-icon :size="30" :color="item.color"><component :is="item.icon" /></el-icon>
            </div>
            <div>
              <div class="stat-value">{{ stats[item.key] || 0 }}</div>
              <div class="stat-label">{{ item.label }}</div>
            </div>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="20">
      <el-col :span="12">
        <el-card class="card-shadow" :body-style="{ padding: '20px' }">
          <template #header><b>状态分布</b></template>
          <div class="bar-chart">
            <div v-for="bar in statusBars" :key="bar.label" class="bar-row">
              <div class="bar-label">{{ bar.label }}</div>
              <div class="bar-track">
                <div class="bar-fill" :style="{ width: bar.percent + '%', background: bar.color }"></div>
              </div>
              <div class="bar-value">{{ bar.count }} ({{ bar.percent }}%)</div>
            </div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="12">
        <el-card class="card-shadow" :body-style="{ padding: '20px' }">
          <template #header><b>角色责任链</b></template>
          <el-steps direction="vertical" :active="4" finish-status="success">
            <el-step title="接诊助理" description="提交药材入库登记，启动验收流程">
              <template #icon><el-icon><UserFilled /></el-icon></template>
            </el-step>
            <el-step title="药材验收登记员" description="核对入库信息、补正材料、执行分派/转办">
              <template #icon><el-icon><EditPen /></el-icon></template>
            </el-step>
            <el-step title="药材验收审核主管" description="审核材料完整性，可退回补正或回访完成">
              <template #icon><el-icon><CircleCheck /></el-icon></template>
            </el-step>
            <el-step title="中医馆复核负责人" description="最终复核归档，完成验收流程">
              <template #icon><el-icon><Folder /></el-icon></template>
            </el-step>
            <el-step title="坐诊医师 / 药房管理员" description="确认使用，完成证据链闭环" disabled>
              <template #icon><el-icon><Finished /></el-icon></template>
            </el-step>
          </el-steps>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="20" class="mt-20">
      <el-col :span="12">
        <el-card class="card-shadow" :body-style="{ padding: '20px' }">
          <template #header><b>异常情况统计</b></template>
          <div class="anomaly-grid">
            <div class="anomaly-item danger">
              <el-icon size="28"><Warning /></el-icon>
              <div>
                <div class="num">{{ stats.overdue }}</div>
                <div class="txt">逾期未完成</div>
              </div>
            </div>
            <div class="anomaly-item warning">
              <el-icon size="28"><Clock /></el-icon>
              <div>
                <div class="num">{{ stats.expiring }}</div>
                <div class="txt">临期需处理</div>
              </div>
            </div>
            <div class="anomaly-item info">
              <el-icon size="28"><DocumentDelete /></el-icon>
              <div>
                <div class="num">{{ abnormalDetail.lack_evidence }}</div>
                <div class="txt">证据缺失</div>
              </div>
            </div>
            <div class="anomaly-item warning">
              <el-icon size="28"><RefreshLeft /></el-icon>
              <div>
                <div class="num">{{ abnormalDetail.corrections }}</div>
                <div class="txt">需补正</div>
              </div>
            </div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="12">
        <el-card class="card-shadow" :body-style="{ padding: '20px' }">
          <template #header><b>操作快捷入口</b></template>
          <div class="quick-actions">
            <el-button type="primary" size="large" @click="$router.push('/acceptance')">
              <el-icon><Tickets /></el-icon> 查看验收单列表
            </el-button>
            <el-button type="success" size="large" @click="handleExport">
              <el-icon><Download /></el-icon> 导出全部CSV
            </el-button>
          </div>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, computed } from 'vue'
import { ElMessage } from 'element-plus'
import {
  Tickets, Clock, Warning, CircleCheck, DataLine, Document,
  Folder, EditPen, UserFilled, Finished, DocumentDelete, Download
} from '@element-plus/icons-vue'
import { api } from '@/api'

const stats = reactive({
  total: 0, pending: 0, transferred: 0, visited: 0, overdue: 0, expiring: 0, abnormal: 0
})

const abnormalDetail = reactive({ lack_evidence: 0, corrections: 0 })

const statCards = [
  { key: 'total', label: '全部验收单', icon: Tickets, color: '#409EFF', bgColor: '#ecf5ff' },
  { key: 'pending', label: '待分派', icon: Clock, color: '#E6A23C', bgColor: '#fdf6ec' },
  { key: 'transferred', label: '已转办', icon: Document, color: '#909399', bgColor: '#f4f4f5' },
  { key: 'visited', label: '已回访/归档', icon: CircleCheck, color: '#67C23A', bgColor: '#f0f9eb' }
]

const statusBars = computed(() => {
  const total = stats.total || 1
  const arr = [
    { label: '待分派', count: stats.pending, color: '#E6A23C' },
    { label: '已转办', count: stats.transferred, color: '#909399' },
    { label: '已回访', count: stats.visited, color: '#67C23A' }
  ]
  return arr.map(b => ({ ...b, percent: Math.round((b.count / total) * 100) }))
})

const handleExport = () => {
  api.exportCsv()
  ElMessage.success('导出已发起')
}

const loadData = async () => {
  const [statData, listData] = await Promise.all([
    api.getStatistics(),
    api.listAcceptances({ abnormal: true })
  ])
  Object.assign(stats, statData)
  abnormalDetail.lack_evidence = listData.filter(d => !d.evidence_complete).length
  abnormalDetail.corrections = listData.filter(d => d.correction_count > 0).length
}

onMounted(loadData)
</script>

<style scoped>
.stat-card {
  margin-bottom: 0;
}
.stat-icon {
  width: 56px;
  height: 56px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.stat-value {
  font-size: 28px;
  font-weight: bold;
  line-height: 1.2;
  color: #303133;
}
.stat-label {
  font-size: 13px;
  color: #909399;
  margin-top: 4px;
}
.bar-chart {
  padding: 10px 0;
}
.bar-row {
  display: flex;
  align-items: center;
  margin-bottom: 16px;
  gap: 12px;
}
.bar-label {
  width: 80px;
  font-size: 13px;
}
.bar-track {
  flex: 1;
  height: 22px;
  background: #f0f2f5;
  border-radius: 11px;
  overflow: hidden;
}
.bar-fill {
  height: 100%;
  border-radius: 11px;
  transition: width 0.5s;
}
.bar-value {
  width: 90px;
  text-align: right;
  font-size: 13px;
  color: #606266;
}
.anomaly-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}
.anomaly-item {
  padding: 18px;
  border-radius: 8px;
  display: flex;
  gap: 14px;
  align-items: center;
}
.anomaly-item.danger { background: #fef0f0; color: #F56C6C; }
.anomaly-item.warning { background: #fdf6ec; color: #E6A23C; }
.anomaly-item.info { background: #ecf5ff; color: #409EFF; }
.anomaly-item .num { font-size: 24px; font-weight: bold; }
.anomaly-item .txt { font-size: 13px; opacity: 0.85; }
.quick-actions {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 10px 0;
}
.mt-20 { margin-top: 20px; }
</style>
