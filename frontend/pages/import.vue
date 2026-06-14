<template>
  <div class="page-container">
    <div class="card mb-20">
      <div class="flex justify-between items-center mb-10">
        <h3>批量导入离线台账</h3>
        <div>
          <el-button type="primary" size="small" @click="importDialog = true">新建导入</el-button>
          <el-button size="small" @click="loadBatches">刷新</el-button>
        </div>
      </div>
      <el-alert type="info" :closable="false" show-icon style="margin-bottom: 14px;">
        导入会按编号比对在线数据：重复回填 / 线上线下冲突 / 覆盖请求均会拦截并在台账中留痕，可按批次重试。
      </el-alert>

      <el-table :data="batches" border stripe v-loading="loading">
        <el-table-column label="批次号" prop="batch_no" width="200">
          <template #default="{ row }">
            <el-link type="primary" @click="openBatchDetail(row)">{{ row.batch_no }}</el-link>
          </template>
        </el-table-column>
        <el-table-column label="来源" prop="source" width="160" />
        <el-table-column label="总数" prop="total_count" width="80" />
        <el-table-column label="成功" width="80">
          <template #default="{ row }"><span class="text-green">{{ row.success_count }}</span></template>
        </el-table-column>
        <el-table-column label="失败" width="80">
          <template #default="{ row }"><span class="text-red">{{ row.failed_count }}</span></template>
        </el-table-column>
        <el-table-column label="冲突/重复" width="110">
          <template #default="{ row }"><span class="text-orange">{{ row.conflict_count }}</span></template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="row.status === 'done' ? 'success' : 'warning'">{{ row.status === 'done' ? '已完成' : '处理中' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="导入人" prop="imported_by" width="120" />
        <el-table-column label="导入时间" prop="imported_at" width="180" />
        <el-table-column label="操作" width="160" fixed="right">
          <template #default="{ row }">
            <el-button link size="small" type="primary" @click="openBatchDetail(row)">明细</el-button>
            <el-button
              v-if="row.failed_count > 0 || row.conflict_count > 0"
              link size="small" type="warning"
              @click="retryBatch(row.id)"
            >
              重试失败项
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <el-dialog v-model="importDialog" title="新建批量导入" width="680px">
      <el-form :model="importForm" label-width="110px">
        <el-form-item label="来源">
          <el-select v-model="importForm.source" style="width: 100%;">
            <el-option label="Excel导入" value="Excel导入" />
            <el-option label="CRM系统同步" value="CRM系统同步" />
            <el-option label="人工录入" value="人工录入" />
          </el-select>
        </el-form-item>
        <el-form-item label="覆盖模式">
          <el-switch v-model="importForm.overwrite" />
          <span class="text-gray" style="margin-left: 8px;">开启后相同编号的线上线下冲突将被离线数据覆盖</span>
        </el-form-item>
        <el-form-item label="导入数据">
          <div style="width: 100%;">
            <el-input
              v-model="importJson"
              type="textarea"
              :rows="8"
              placeholder='每行一个JSON对象，如：
{"code":"REQTEST001","title":"测试需求","customer_name":"测试客户","product_line":"CRM标准版","deadline":"2025-08-01"}'
              style="font-family: monospace; font-size: 12px;"
            />
            <div style="margin-top: 8px;">
              <el-button size="small" @click="fillDemoRows">填充演示数据（4条：新单+重复+缺字段+冲突）</el-button>
            </div>
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="importDialog = false">取消</el-button>
        <el-button type="primary" :loading="importLoading" @click="doImport">执行导入</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="detailDialog" :title="`批次明细 - ${activeBatch?.batch_no}`" width="800px">
      <div class="mb-10">
        来源：{{ activeBatch?.source }} | 成功：<span class="text-green">{{ activeBatch?.success_count }}</span>
        失败：<span class="text-red">{{ activeBatch?.failed_count }}</span>
        冲突：<span class="text-orange">{{ activeBatch?.conflict_count }}</span>
      </div>
      <el-table :data="batchRecords" border stripe size="small" max-height="460">
        <el-table-column label="行号" width="60" type="index" />
        <el-table-column label="单据编号" width="180">
          <template #default="{ row }">
            <span v-if="row.ticket_id" class="text-blue">{{ JSON.parse(row.row_data || '{}').code }}</span>
            <span v-else class="text-gray">{{ JSON.parse(row.row_data || '{}').code || '-' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="110">
          <template #default="{ row }">
            <el-tag :type="{ success: 'success', failed: 'danger', conflict: 'warning', duplicate: 'info' }[row.status] || 'info'" size="small">
              {{ { success: '成功', failed: '失败', conflict: '冲突', duplicate: '重复' }[row.status] || row.status }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="原因" prop="reason" min-width="200" show-overflow-tooltip />
        <el-table-column label="差异" min-width="240" show-overflow-tooltip>
          <template #default="{ row }">
            <span v-if="row.diff" style="font-family: monospace; font-size: 12px;">{{ row.diff }}</span>
            <span v-else class="text-gray">-</span>
          </template>
        </el-table-column>
        <el-table-column label="导入时间" prop="created_at" width="170" />
      </el-table>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref, onMounted } from 'vue'

definePageMeta({ middleware: 'auth' })

const { $api } = useNuxtApp()

const loading = ref(false)
const batches = ref<any[]>([])
const batchRecords = ref<any[]>([])
const detailDialog = ref(false)
const activeBatch = ref<any>(null)
const importDialog = ref(false)
const importLoading = ref(false)
const importForm = reactive({ source: 'Excel导入', overwrite: false })
const importJson = ref('')

const loadBatches = async () => {
  loading.value = true
  try {
    const { data } = await $api.get('/import/batches')
    batches.value = data.data.list
  } finally {
    loading.value = false
  }
}

const openBatchDetail = async (row: any) => {
  activeBatch.value = row
  const { data } = await $api.get(`/import/batches/${row.id}/records`)
  batchRecords.value = data.data.list
  detailDialog.value = true
}

const retryBatch = async (id: string) => {
  try {
    const { data } = await $api.post(`/import/batches/${id}/retry`)
    ElMessage.success(`重试完成：成功 ${data.data.retrySuccess}，失败 ${data.data.retryFailed}`)
    loadBatches()
  } catch (e: any) {
    ElMessage.error(e.response?.data?.message || '重试失败')
  }
}

const fillDemoRows = () => {
  importJson.value = JSON.stringify([
    { title: '【新导入】移动端审批优化', customer_name: '新客户A', product_line: 'CRM标准版', deadline: '2025-09-01' },
    { title: '【重复】正常流转示例', customer_name: 'ABC科技', product_line: 'CRM标准版' },
    { title: '', customer_name: '', product_line: '' },
    { code: 'REQTEST001', title: '【冲突】覆盖测试', customer_name: '冲突客户', product_line: 'CRM旗舰版' }
  ], null, 2)
}

const parseRows = () => {
  const txt = importJson.value.trim()
  if (!txt) return []
  try {
    const arr = JSON.parse(txt)
    return Array.isArray(arr) ? arr : [arr]
  } catch {
    return txt.split('\n').filter(l => l.trim()).map(l => JSON.parse(l.trim()))
  }
}

const doImport = async () => {
  importLoading.value = true
  try {
    const rows = parseRows()
    const { data } = await $api.post('/import/upload', {
      rows,
      source: importForm.source,
      overwrite: importForm.overwrite
    })
    ElMessage.success(`导入完成：成功 ${data.data.success}，失败 ${data.data.failed}，冲突 ${data.data.conflict}`)
    importDialog.value = false
    loadBatches()
  } catch (e: any) {
    ElMessage.error(e.response?.data?.message || '导入失败')
  } finally {
    importLoading.value = false
  }
}

onMounted(loadBatches)
</script>
