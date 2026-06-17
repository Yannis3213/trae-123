<template>
  <div class="page-container">
    <div class="page-header">
      <div>
        <el-button link :icon="ArrowLeft" @click="$router.back()">返回</el-button>
        <h2 class="page-title" style="display: inline-block; margin-left: 8px">
          导入批次详情 - {{ batch?.batch_no }}
        </h2>
      </div>
      <el-tag size="large" :type="statusType(batch?.status)">{{ statusLabel(batch?.status) }}</el-tag>
    </div>

    <div v-if="loading" style="text-align: center; padding: 60px">
      <el-icon :size="32" class="is-loading"><Loading /></el-icon>
    </div>

    <template v-else-if="batch">
      <el-row :gutter="16" style="margin-bottom: 16px">
        <el-col :span="6">
          <div class="stat-card" style="border-top: 3px solid #909399">
            <div class="stat-label">导入总数</div>
            <div class="stat-value" style="color: #909399">{{ batch.total_count }}</div>
          </div>
        </el-col>
        <el-col :span="6">
          <div class="stat-card" style="border-top: 3px solid #67c23a">
            <div class="stat-label">成功条数</div>
            <div class="stat-value" style="color: #67c23a">{{ batch.success_count }}</div>
          </div>
        </el-col>
        <el-col :span="6">
          <div class="stat-card" style="border-top: 3px solid #f56c6c">
            <div class="stat-label">失败条数</div>
            <div class="stat-value" style="color: #f56c6c">{{ batch.failed_count }}</div>
          </div>
        </el-col>
        <el-col :span="6">
          <div class="stat-card" style="border-top: 3px solid #409eff">
            <div class="stat-label">成功率</div>
            <div class="stat-value" style="color: #409eff">{{ successRate }}%</div>
          </div>
        </el-col>
      </el-row>

      <div class="card-section">
        <div class="section-title">批次信息</div>
        <div class="info-grid">
          <div class="info-item">
            <span class="info-label">批次号</span>
            <span class="info-value">{{ batch.batch_no }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">导入文件名</span>
            <span class="info-value">{{ batch.file_name }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">操作人</span>
            <span class="info-value">{{ batch.imported_by_name }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">导入时间</span>
            <span class="info-value">{{ formatDate(batch.imported_at) }}</span>
          </div>
        </div>
      </div>

      <div class="card-section">
        <div class="section-title">导入明细 <el-tag size="small" style="margin-left: 8px">审计可追溯</el-tag></div>

        <el-tabs v-model="resultTab">
          <el-tab-pane label="全部结果" name="all" />
          <el-tab-pane :label="`成功 (${successResults.length})`" name="success" />
          <el-tab-pane :label="`失败 (${failedResults.length})`" name="failed" />
        </el-tabs>

        <el-table :data="filteredResults" stripe row-key="id">
          <el-table-column type="expand" width="50">
            <template #default="{ row }">
              <div v-if="row.payment" class="expand-detail">
                <div class="expand-section">
                  <div class="expand-title">付款申请单当前状态</div>
                  <div style="display: flex; gap: 12px; flex-wrap: wrap">
                    <el-tag :type="statusType(row.payment.status)">{{ statusLabel(row.payment.status) }}</el-tag>
                    <el-tag type="info" effect="plain">{{ stageLabel(row.payment.current_stage) }}</el-tag>
                    <el-tag v-if="row.payment.is_overdue" type="warning" effect="dark">已逾期</el-tag>
                    <el-tag v-if="row.payment.need_rectify" type="warning">待补正</el-tag>
                    <el-tag v-if="row.payment.evidence_missing" type="primary">缺证据</el-tag>
                    <el-tag v-if="row.payment.has_version_conflict" type="danger">版本冲突</el-tag>
                    <el-tag v-if="row.payment.failed_reason" type="danger">导入异常</el-tag>
                  </div>
                </div>
                <div class="expand-section" v-if="row.payment.attachments?.length">
                  <div class="expand-title">附件与证据（{{ row.payment.attachments.length }} 份）</div>
                  <div style="display: flex; gap: 8px; flex-wrap: wrap">
                    <div v-for="f in row.payment.attachments" :key="f.id" class="mini-attach">
                      <el-icon :size="16" :color="f.is_evidence ? '#67c23a' : '#409eff'"><Document /></el-icon>
                      <span class="mini-attach-name">{{ f.file_name }}</span>
                      <el-tag v-if="f.is_evidence" size="small" type="success" effect="dark">证据</el-tag>
                    </div>
                  </div>
                </div>
                <div class="expand-section" v-if="row.payment.audit_trails?.length">
                  <div class="expand-title">最近处理说明</div>
                  <div v-for="t in row.payment.audit_trails.slice(0, 3)" :key="t.id" class="audit-mini">
                    <span class="audit-time">{{ formatDate(t.created_at) }}</span>
                    <el-tag size="small" :type="getTrailType(t.action)">{{ actionLabel(t.action) }}</el-tag>
                    <span class="audit-op">{{ t.operator_name }}</span>
                    <span class="audit-remark">{{ t.remark }}</span>
                  </div>
                </div>
                <div style="margin-top: 8px">
                  <el-button size="small" type="primary" link @click="$router.push(`/payments/${row.payment_id}`)">查看完整详情 →</el-button>
                  <el-button v-if="row.status === 'failed' || row.payment.need_rectify || row.payment.evidence_missing || row.payment.failed_reason" size="small" type="warning" link @click="$router.push(`/rectify?id=${row.payment_id}`)">前往补正 →</el-button>
                </div>
              </div>
              <div v-else style="color: #909399; padding: 12px">未生成付款申请单，暂无详细信息</div>
            </template>
          </el-table-column>
          <el-table-column prop="row_index" label="行号" width="70" align="center" />
          <el-table-column prop="application_no" label="申请单号" width="180">
            <template #default="{ row }">
              <template v-if="row.payment_id">
                <el-link type="primary" @click="$router.push(`/payments/${row.payment_id}`)">{{ row.application_no }}</el-link>
              </template>
              <span v-else>{{ row.application_no || '(未生成)' }}</span>
            </template>
          </el-table-column>
          <el-table-column label="结果" width="100">
            <template #default="{ row }">
              <el-tag size="small" :type="row.status === 'success' ? 'success' : 'danger'">
                {{ row.status === 'success' ? '成功' : '失败' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="失败原因" min-width="300">
            <template #default="{ row }">
              <span v-if="row.status === 'failed'" style="color: #f56c6c">{{ row.failed_reason }}</span>
              <span v-else style="color: #67c23a">校验通过，已创建付款申请单</span>
            </template>
          </el-table-column>
          <el-table-column prop="created_at" label="处理时间" width="170">
            <template #default="{ row }">{{ formatDate(row.created_at) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="120" fixed="right">
            <template #default="{ row }">
              <el-button
                v-if="row.payment_id"
                size="small"
                type="primary"
                link
                @click="$router.push(`/payments/${row.payment_id}`)"
              >查看申请单</el-button>
              <el-button
                v-if="row.status === 'failed'"
                size="small"
                type="warning"
                link
                @click="$router.push(`/rectify?id=${row.payment_id}`)"
              >前往补正</el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>

      <div v-if="failedResults.length" class="card-section">
        <div class="section-title" style="border-left-color: #f56c6c">失败原因统计（用于审计与规则优化）</div>
        <el-row :gutter="16">
          <el-col v-for="(item, key) in failureStats" :key="key" :span="12" style="margin-bottom: 12px">
            <div style="display: flex; justify-content: space-between; align-items: center; padding: 12px; background: #fef0f0; border-radius: 4px; border-left: 3px solid #f56c6c">
              <div>
                <div style="font-size: 14px; color: #303133; font-weight: 500">{{ item.reason }}</div>
                <div style="font-size: 12px; color: #909399; margin-top: 2px">出现 {{ item.count }} 次，占失败 {{ item.rate }}%</div>
              </div>
              <el-tag type="danger" size="large">{{ item.count }}</el-tag>
            </div>
          </el-col>
        </el-row>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { ArrowLeft, Loading, Document } from '@element-plus/icons-vue'
import { getImportBatchDetail } from '@/api'
import {
  ImportResultStatusLabel, ImportResultStatusType,
  PaymentStatusLabel, PaymentStatusType,
  ProcessStageLabel, ActionTypeLabel, ActionTypeColor
} from '@/types'

const route = useRoute()
const loading = ref(true)
const batch = ref(null)
const resultTab = ref('all')

const statusLabel = (s) => PaymentStatusLabel[s] || ImportResultStatusLabel[s] || s
const statusType = (s) => PaymentStatusType[s] || ImportResultStatusType[s] || 'info'
const stageLabel = (s) => ProcessStageLabel[s] || s
const actionLabel = (a) => ActionTypeLabel[a] || a
const getTrailType = (a) => ActionTypeColor[a] || 'info'
const formatDate = (d) => d ? String(d).replace('T', ' ').substring(0, 16) : '-'

const successRate = computed(() => {
  if (!batch.value?.total_count) return 0
  return Math.round(batch.value.success_count / batch.value.total_count * 100)
})

const successResults = computed(() => batch.value?.results?.filter(r => r.status === 'success') || [])
const failedResults = computed(() => batch.value?.results?.filter(r => r.status === 'failed') || [])
const filteredResults = computed(() => {
  if (!batch.value?.results) return []
  if (resultTab.value === 'success') return successResults.value
  if (resultTab.value === 'failed') return failedResults.value
  return batch.value.results
})

const failureStats = computed(() => {
  const map = {}
  failedResults.value.forEach(r => {
    const key = r.failed_reason || '未知原因'
    if (!map[key]) map[key] = { reason: key, count: 0 }
    map[key].count++
  })
  const total = failedResults.value.length || 1
  Object.values(map).forEach(v => {
    v.rate = Math.round(v.count / total * 100)
  })
  return map
})

const loadDetail = async () => {
  loading.value = true
  try {
    batch.value = await getImportBatchDetail(route.params.id)
  } finally { loading.value = false }
}

onMounted(loadDetail)
</script>

<style scoped>
.expand-detail {
  padding: 8px 24px 16px;
  background: #fafafa;
  border-radius: 4px;
}
.expand-section {
  margin-bottom: 12px;
}
.expand-title {
  font-size: 13px;
  font-weight: 600;
  color: #303133;
  margin-bottom: 6px;
}
.mini-attach {
  display: flex;
  align-items: center;
  gap: 4px;
  background: #fff;
  padding: 4px 8px;
  border-radius: 4px;
  border: 1px solid #e4e7ed;
  font-size: 12px;
}
.mini-attach-name {
  max-width: 160px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #606266;
}
.audit-mini {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  padding: 4px 0;
  color: #606266;
}
.audit-time {
  color: #909399;
  font-size: 11px;
}
.audit-op {
  color: #303133;
  font-weight: 500;
}
.audit-remark {
  color: #606266;
}
</style>
