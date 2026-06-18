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
        <button class="btn btn-warning" @click="doRetry(store.importResult.batch_no)">重试失败记录</button>
      </div>
    </div>

    <div class="card">
      <div class="card-title">历史导入记录</div>
      <button class="btn btn-outline btn-sm" @click="loadRecords" style="margin-bottom:12px;">刷新记录</button>
      <table>
        <thead>
          <tr><th>批次号</th><th>单号</th><th>模式</th><th>结果</th><th>详情</th><th>原始数据</th><th>重试状态</th><th>重试次数</th><th>最后重试</th><th>审计备注</th></tr>
        </thead>
        <tbody>
          <tr v-for="r in store.importRecords" :key="r.id">
            <td>{{ r.batch_no }}</td>
            <td>{{ r.order_no }}</td>
            <td>{{ r.action }}</td>
            <td>{{ r.result }}</td>
            <td>{{ r.detail }}</td>
            <td style="max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" :title="r.raw_payload">{{ r.raw_payload || '-' }}</td>
            <td><span :class="['scene-badge', `scene-${retryStatusScene(r.retry_status)}`]">{{ retryStatusLabel(r.retry_status) }}</span></td>
            <td>{{ r.retry_count }}</td>
            <td>{{ r.last_retry_at || '-' }}</td>
            <td>{{ r.audit_remark || '-' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useOrderStore } from '../stores/orders'

const store = useOrderStore()
const importMode = ref('add')
const jsonInput = ref('')
const importing = ref(false)

onMounted(() => {
  loadRecords()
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
  try {
    const res = await store.doRetryImport(batchNo)
    alert(res.message || '重试已标记')
    loadRecords()
  } catch (e) {
    alert('重试失败: ' + (e.response?.data?.error || e.message))
  }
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

function retryStatusLabel(s) {
  const m = { none: '无需重试', pending: '待重试', retrying: '重试中', failed: '重试失败' }
  return m[s] || s
}

function retryStatusScene(s) {
  const m = { none: 'normal', pending: 'missing_evidence', retrying: 'returned_correction', failed: 'overdue' }
  return m[s] || 'normal'
}
</script>
