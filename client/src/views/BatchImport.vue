<template>
  <div>
    <div class="page-header">
      <h2>批量导入农机服务单</h2>
    </div>

    <div class="card">
      <div class="card-title">导入配置</div>
      <div class="form-row">
        <div class="form-group">
          <label>导入模式</label>
          <select v-model="importMode">
            <option value="add">新增（单号已存在则跳过）</option>
            <option value="overwrite">覆盖（单号已存在则覆盖）</option>
            <option value="conflict">冲突（单号已存在则标记冲突后覆盖）</option>
          </select>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-title">导入数据</div>
      <div class="form-group">
        <label>粘贴 JSON 数据（数组格式）</label>
        <textarea v-model="jsonInput" rows="12" placeholder='[
  {
    "order_no": "NJ-2026-010",
    "machine_name": "收割机-F1",
    "machine_no": "SM-F1-010",
    "reserve_date": "2026-06-30",
    "work_type": "收割",
    "work_area": "东区9号田",
    "operator_name": "张农技",
    "responsible_name": "李主任",
    "priority": "high",
    "deadline": "2026-07-02",
    "fee_amount": 1500,
    "fee_status": "unsettled"
  }
]'></textarea>
      </div>
      <div style="display:flex;gap:8px;">
        <button class="btn btn-primary" @click="doImport" :disabled="importing">
          {{ importing ? '导入中...' : '开始导入' }}
        </button>
        <button class="btn btn-outline" @click="loadSample">加载示例数据</button>
      </div>
    </div>

    <div v-if="store.importResult" class="card">
      <div class="card-title">导入结果 - 批次号: {{ store.importResult.batch_no }}</div>
      <div class="stats-grid" style="margin-bottom:16px;">
        <div class="stat-card">
          <div class="stat-value">{{ store.importResult.total }}</div>
          <div class="stat-label">总数</div>
        </div>
        <div class="stat-card">
          <div class="stat-value">{{ store.importResult.success_count }}</div>
          <div class="stat-label">成功</div>
        </div>
        <div class="stat-card danger">
          <div class="stat-value">{{ store.importResult.fail_count }}</div>
          <div class="stat-label">失败</div>
        </div>
      </div>

      <div class="import-result">
        <div v-for="(r, i) in store.importResult.results" :key="i" :class="['import-result-item', r.result]">
          <span>{{ r.order_no || '(空单号)' }}</span>
          <span>{{ resultLabel(r.result) }} {{ r.detail ? '- ' + r.detail : '' }}</span>
        </div>
      </div>

      <div v-if="store.importResult.fail_count > 0" style="margin-top:16px;">
        <button class="btn btn-warning" @click="doRetry(store.importResult.batch_no)" :disabled="retrying">
          {{ retrying ? '重试中...' : '重试失败记录' }}
        </button>
      </div>
    </div>

    <div v-if="retryResult" class="card">
      <div class="card-title">重试结果</div>
      <div class="stats-grid" style="margin-bottom:16px;">
        <div class="stat-card">
          <div class="stat-value">{{ retryResult.retried }}</div>
          <div class="stat-label">重试数</div>
        </div>
        <div class="stat-card success">
          <div class="stat-value">{{ retryResult.success_count }}</div>
          <div class="stat-label">重试成功</div>
        </div>
        <div class="stat-card danger">
          <div class="stat-value">{{ retryResult.fail_count }}</div>
          <div class="stat-label">仍失败</div>
        </div>
        <div class="stat-card warning">
          <div class="stat-value">{{ retryResultConflictCount }}</div>
          <div class="stat-label">需人工处理</div>
        </div>
      </div>
      <div class="import-result">
        <div v-for="(r, i) in retryResult.results" :key="i" :class="['import-result-item', r.result]">
          <span>{{ r.order_no }}</span>
          <span>{{ resultLabel(r.result) }} {{ r.detail ? '- ' + r.detail : '' }}</span>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-title">历史导入记录</div>
      <div class="stats-grid" style="margin-bottom:12px;">
        <div class="stat-card success">
          <div class="stat-value">{{ importRecordStats.success }}</div>
          <div class="stat-label">已成功</div>
        </div>
        <div class="stat-card warning">
          <div class="stat-value">{{ importRecordStats.pending }}</div>
          <div class="stat-label">待重试</div>
        </div>
        <div class="stat-card danger">
          <div class="stat-value">{{ importRecordStats.failed }}</div>
          <div class="stat-label">重试失败</div>
        </div>
        <div class="stat-card manual">
          <div class="stat-value">{{ importRecordStats.pending_manual }}</div>
          <div class="stat-label">需人工处理</div>
        </div>
      </div>
      <div style="display:flex;gap:8px;margin-bottom:12px;">
        <button class="btn btn-outline btn-sm" @click="loadRecords">刷新记录</button>
        <span style="font-size:13px;color:#666;line-height:32px;">
          可重试：待重试/重试失败 | 不可重试：冲突待人工处理
        </span>
      </div>
      <table>
        <thead>
          <tr><th>批次号</th><th>单号</th><th>模式</th><th>结果</th><th>详情</th><th>原始数据</th><th>重试状态</th><th>重试次数</th><th>最后重试</th><th>审计备注</th><th>操作</th></tr>
        </thead>
        <tbody>
          <tr v-for="r in store.importRecords" :key="r.id">
            <td>{{ r.batch_no }}</td>
            <td>{{ r.order_no }}</td>
            <td>{{ r.action }}</td>
            <td><span :class="['scene-badge', `result-${r.result}`]">{{ resultLabel(r.result) }}</span></td>
            <td>{{ r.detail }}</td>
            <td style="max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" :title="r.raw_payload">{{ r.raw_payload || '-' }}</td>
            <td><span :class="['scene-badge', `scene-${retryStatusScene(r)}`]">{{ retryStatusLabel(r) }}</span></td>
            <td>{{ r.retry_count }}</td>
            <td>{{ r.last_retry_at || '-' }}</td>
            <td>{{ r.audit_remark || '-' }}</td>
            <td>
              <button v-if="isRetryable(r)" class="btn btn-warning btn-sm" @click="doRetrySingle(r)" :disabled="retrying">重试</button>
              <span v-else-if="r.retry_status === 'pending_manual'" class="manual-badge">需人工处理</span>
              <span v-else style="color:#999;">-</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useOrderStore } from '../stores/orders'

const store = useOrderStore()
const importMode = ref('add')
const jsonInput = ref('')
const importing = ref(false)
const retrying = ref(false)
const retryResult = ref(null)

const importRecordStats = computed(() => {
  const records = store.importRecords || []
  return {
    total: records.length,
    success: records.filter(r => r.result === 'created' || r.result === 'overwritten').length,
    pending: records.filter(r => r.retry_status === 'pending').length,
    failed: records.filter(r => r.retry_status === 'failed').length,
    pending_manual: records.filter(r => r.retry_status === 'pending_manual').length,
  }
})

const retryResultConflictCount = computed(() => {
  if (!retryResult.value || !retryResult.value.results) return 0
  return retryResult.value.results.filter(r => r.result === 'conflict').length
})

onMounted(() => {
  Promise.all([loadRecords(), store.refreshAll()])
})

async function doImport() {
  let orders
  try {
    orders = JSON.parse(jsonInput.value)
    if (!Array.isArray(orders)) throw new Error('数据必须是数组')
  } catch (e) {
    alert('JSON 格式错误: ' + e.message)
    return
  }

  importing.value = true
  retryResult.value = null
  try {
    await store.doBatchImport({ orders, mode: importMode.value })
    loadRecords()
  } catch (e) {
    alert('导入失败: ' + (e.response?.data?.error || e.message))
  } finally {
    importing.value = false
  }
}

async function doRetry(batchNo) {
  retrying.value = true
  retryResult.value = null
  try {
    const res = await store.doRetryImport(batchNo)
    retryResult.value = res
    await Promise.all([loadRecords(), store.refreshAll()])
  } catch (e) {
    alert('重试失败: ' + (e.response?.data?.error || e.message))
  } finally {
    retrying.value = false
  }
}

async function doRetrySingle(record) {
  retrying.value = true
  retryResult.value = null
  try {
    const res = await store.doRetryImport(record.batch_no)
    retryResult.value = res
    await Promise.all([loadRecords(), store.refreshAll()])
  } catch (e) {
    alert('重试失败: ' + (e.response?.data?.error || e.message))
  } finally {
    retrying.value = false
  }
}

function isRetryable(r) {
  return (r.result === 'failed') && (r.retry_status === 'pending' || r.retry_status === 'failed')
}

function loadRecords() {
  store.loadImportRecords()
}

function loadSample() {
  jsonInput.value = JSON.stringify([
    { order_no: "NJ-2026-010", machine_name: "收割机-F1", machine_no: "SM-F1-010", reserve_date: "2026-06-30", work_type: "收割", work_area: "东区9号田", operator_name: "张农技", responsible_name: "李主任", priority: "high", deadline: "2026-07-02", fee_amount: 1500, fee_status: "unsettled" },
    { order_no: "NJ-2026-011", machine_name: "插秧机-G2", machine_no: "CY-G2-011", reserve_date: "2026-07-01", work_type: "插秧", work_area: "西区2号田", operator_name: "王农技", responsible_name: "赵主任", priority: "normal", deadline: "2026-07-05", fee_amount: 2000, fee_status: "unsettled" },
    { order_no: "NJ-2026-012", machine_name: "拖拉机-H3", machine_no: "TL-H3-012", reserve_date: "2026-07-03", work_type: "翻耕", work_area: "南区4号田", operator_name: "陈农技", responsible_name: "李主任", priority: "low", deadline: "2026-07-08", fee_amount: 800, fee_status: "unsettled" },
  ], null, 2)
}

function resultLabel(r) {
  const m = { created: '新增成功', overwritten: '覆盖更新', conflict: '冲突', failed: '失败' }
  return m[r] || r
}

function retryStatusLabel(r) {
  const s = r.retry_status
  const count = r.retry_count || 0
  const remark = r.audit_remark || ''
  const base = { none: '无需重试', pending: '待重试', failed: '重试失败', pending_manual: '冲突待人工' }
  let label = base[s] || s
  if (count > 0 && s === 'none') {
    label = `重试成功(${count}次)`
  } else if (count > 0 && s === 'failed') {
    label = `仍失败(重试${count}次)`
  } else if (count > 0 && s === 'pending_manual') {
    label = `需人工(已试${count}次)`
  } else if (s === 'pending_manual' && remark.includes('冲突')) {
    label = '冲突需人工处理'
  }
  if (remark && remark.includes('重试成功') && s === 'none') {
    label = '重试成功'
  }
  return label
}

function retryStatusScene(r) {
  const s = r.retry_status
  const count = r.retry_count || 0
  const remark = r.audit_remark || ''
  if (s === 'none' && count > 0) return 'returned_correction'
  if (s === 'none' && remark.includes('重试成功')) return 'returned_correction'
  const m = { none: 'normal', pending: 'missing_evidence', failed: 'overdue', pending_manual: 'status_conflict' }
  return m[s] || 'normal'
}
</script>

<style scoped>
.manual-badge {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 12px;
  background: #fff3cd;
  color: #856404;
  border: 1px solid #ffc107;
}
.result-conflict {
  background: #fff3cd;
  color: #856404;
}
.result-failed {
  background: #f8d7da;
  color: #721c24;
}
.result-created {
  background: #d4edda;
  color: #155724;
}
.result-overwritten {
  background: #cce5ff;
  color: #004085;
}
.stat-card.success {
  border-left: 4px solid #28a745;
}
.stat-card.warning {
  border-left: 4px solid #ffc107;
}
.stat-card.manual {
  border-left: 4px solid #fd7e14;
  background: #fff4e6;
}
</style>
