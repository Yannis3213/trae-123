<script setup lang="ts">
const route = useRoute()
const { currentUser } = useAuth()
const { get } = useApi()

const batchNo = computed(() => route.params.batchNo as string)
const detail = ref<any>(null)
const loading = ref(false)
const selectedRecord = ref<any>(null)
const showDiffModal = ref(false)

const loadDetail = async () => {
  if (!currentUser.value) return
  loading.value = true
  try {
    const res = await get(`/batch-imports/${batchNo.value}`)
    detail.value = res.data
  } catch (err: any) {
    alert(err.message)
  } finally {
    loading.value = false
  }
}

const goToApplication = (appId: number) => {
  navigateTo(`/vehicle-applications/${appId}`)
}

const showDiff = (record: any) => {
  if (record.diff_fields) {
    selectedRecord.value = record
    showDiffModal.value = true
  }
}

watch(() => currentUser.value, () => {
  if (currentUser.value) {
    loadDetail()
  }
}, { immediate: true })
</script>

<template>
  <div>
    <AppHeader />
    <div class="container">
      <div v-if="loading" class="loading">加载中...</div>

      <div v-else-if="!detail" class="empty-state">
        <div class="empty-state-icon">❌</div>
        <div class="empty-state-text">批次不存在</div>
      </div>

      <div v-else>
        <div class="card">
          <div class="card-header">
            <div>
              <h2 style="margin-bottom: 8px;">📥 批量导入详情</h2>
              <div style="color: #6b7280; font-size: 14px;">
                批次号：{{ detail.batch.batch_no }} · 文件名：{{ detail.batch.file_name }} · 操作人：{{ detail.batch.operator_name }} · {{ detail.batch.created_at?.slice(0, 16) }}
              </div>
            </div>
            <button class="btn btn-default" @click="navigateTo('/batch-imports')">
              返回列表
            </button>
          </div>

          <div class="batch-stats">
            <div class="stat-card">
              <div class="stat-value">{{ detail.batch.total_count }}</div>
              <div class="stat-label">总条数</div>
            </div>
            <div class="stat-card stat-success">
              <div class="stat-value">{{ detail.batch.success_count }}</div>
              <div class="stat-label">成功</div>
            </div>
            <div class="stat-card stat-fail">
              <div class="stat-value">{{ detail.batch.fail_count }}</div>
              <div class="stat-label">失败</div>
            </div>
            <div class="stat-card stat-exception">
              <div class="stat-value">{{ detail.batch.exception_count }}</div>
              <div class="stat-label">异常</div>
            </div>
          </div>

          <div class="card-header" style="border: none; padding: 0; margin-bottom: 16px;">
            <h3 style="font-size: 16px; font-weight: 600;">📋 导入明细</h3>
          </div>

          <div class="data-table-container">
            <table class="table">
              <thead>
                <tr>
                  <th>行号</th>
                  <th>申请单号</th>
                  <th>申请人</th>
                  <th>用车日期</th>
                  <th>状态</th>
                  <th>异常类型</th>
                  <th>异常字段</th>
                  <th>错误信息</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="record in detail.records" :key="record.id"
                  :class="{
                    'batch-result-row': true,
                    'exception-highlight': record.is_exception
                  }">
                  <td>{{ record.row_index }}</td>
                  <td><strong>{{ record.import_data?.application_no || '-' }}</strong></td>
                  <td>{{ record.import_data?.applicant_name || '-' }}</td>
                  <td>{{ record.import_data?.use_date || '-' }}</td>
                  <td>
                    <span v-if="record.is_success" class="status-badge status-archived">成功</span>
                    <span v-else class="status-badge status-returned">失败</span>
                  </td>
                  <td>
                    <span v-if="record.exception_type" class="exception-badge">
                      {{ record.exception_type }}
                    </span>
                    <span v-else>-</span>
                  </td>
                  <td>
                    <template v-if="record.exception_fields && record.exception_fields.length > 0">
                      <span v-for="field in record.exception_fields" :key="field" style="margin-right: 4px;">
                        {{ field }}
                      </span>
                    </template>
                    <span v-else>-</span>
                  </td>
                  <td style="max-width: 300px;">
                    <span v-if="record.error_message" style="color: #ef4444; font-size: 13px;">
                      {{ record.error_message }}
                    </span>
                    <span v-else>-</span>
                  </td>
                  <td>
                    <div class="action-buttons">
                      <button v-if="record.diff_fields" class="btn btn-warning btn-sm" @click="showDiff(record)">
                        查看差异
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>

    <div v-if="showDiffModal && selectedRecord" class="modal-overlay" @click.self="showDiffModal = false">
      <div class="modal" style="max-width: 800px;">
        <div class="modal-header">
          <h3>🔄 数据差异对比 - {{ selectedRecord.import_data?.application_no }}</h3>
          <button class="modal-close" @click="showDiffModal = false">&times;</button>
        </div>
        <div class="modal-body">
          <div class="alert alert-info" style="margin-bottom: 16px;">
            ℹ️ 导入数据与线上现有记录不一致，以下为差异字段
          </div>
          <div v-if="selectedRecord.diff_fields && selectedRecord.diff_fields.length > 0">
            <div v-for="diff in selectedRecord.diff_fields" :key="diff.field" class="field-mismatch">
              <span class="mismatch-label">{{ diff.label }}</span>
              <span class="mismatch-old">{{ diff.importValue !== null && diff.importValue !== undefined ? diff.importValue : '(空)' }}</span>
              <span class="mismatch-arrow">→</span>
              <span class="mismatch-new">{{ diff.onlineValue !== null && diff.onlineValue !== undefined ? diff.onlineValue : '(空)' }}</span>
            </div>
          </div>
          <div v-else class="empty-state" style="padding: 20px;">
            暂无差异数据
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-default" @click="showDiffModal = false">关闭</button>
        </div>
      </div>
    </div>
  </div>
</template>
