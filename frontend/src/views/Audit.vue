<template>
  <div>
    <div class="page-header">
      <div>
        <div class="page-title">🔍 审计追溯</div>
        <div class="page-subtitle">查看系统内所有操作记录、异常拦截、批量结果等审计信息</div>
      </div>
    </div>

    <div class="filter-bar">
      <div class="filter-row">
        <div>
          <div class="form-label text-sm">操作类型</div>
          <input v-model="filter.action" class="form-input" placeholder="如：接单/退回/归档/导入" />
        </div>
        <div>
          <div class="form-label text-sm">结果</div>
          <select v-model="filter.result" class="form-select">
            <option value="">全部</option>
            <option value="SUCCESS">✅ 成功</option>
            <option value="WARN">⚠️ 警告</option>
            <option value="PARTIAL">📋 部分成功</option>
            <option value="FAIL">❌ 失败</option>
          </select>
        </div>
        <div class="flex items-end gap-2">
          <button class="btn btn-primary" @click="loadLogs(1)">🔍 筛选</button>
          <button class="btn btn-default" @click="resetFilter">重置</button>
        </div>
      </div>
    </div>

    <div class="card mb-4" style="padding:0;">
      <div class="list-section-title" style="padding:16px 20px 0;">📊 操作统计</div>
      <div class="grid grid-cols-4 gap-3" style="padding: 0 20px 20px;">
        <div class="stat-card" style="border-left-color:#10b981;">
          <div class="stat-number">{{ counts.SUCCESS }}</div>
          <div class="stat-label">成功操作</div>
        </div>
        <div class="stat-card" style="border-left-color:#f59e0b;">
          <div class="stat-number">{{ counts.WARN }}</div>
          <div class="stat-label">警告</div>
        </div>
        <div class="stat-card" style="border-left-color:#ef4444;">
          <div class="stat-number">{{ counts.FAIL }}</div>
          <div class="stat-label">失败/拦截</div>
        </div>
        <div class="stat-card" style="border-left-color:#8b5cf6;">
          <div class="stat-number">{{ counts.PARTIAL }}</div>
          <div class="stat-label">部分成功</div>
        </div>
      </div>
    </div>

    <div class="card" style="padding:0;">
      <div style="overflow-x:auto;">
        <table>
          <thead>
            <tr>
              <th>时间</th>
              <th>操作类型</th>
              <th>相关单据</th>
              <th>结果</th>
              <th>原因/异常</th>
              <th>详情</th>
              <th>操作人</th>
              <th>IP</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="a in logs" :key="a.id">
              <td class="text-xs text-gray" style="white-space:nowrap;">{{ a.created_at }}</td>
              <td class="font-medium">{{ a.action }}</td>
              <td class="text-sm text-primary" v-if="a.order_id">{{ a.order_id }}</td>
              <td v-else class="text-xs text-gray">-</td>
              <td>
                <span v-if="a.result === 'SUCCESS'" class="tag" style="background:#d1fae5;color:#065f46;">成功</span>
                <span v-else-if="a.result === 'WARN'" class="tag tag-missing">警告</span>
                <span v-else-if="a.result === 'PARTIAL'" class="tag tag-pending">部分成功</span>
                <span v-else class="tag tag-overdue">失败</span>
              </td>
              <td class="text-sm text-danger" style="max-width:240px;">{{ a.reason || '-' }}</td>
              <td class="text-xs text-gray" style="max-width:320px;">{{ a.details || '-' }}</td>
              <td>
                <span :class="'role-tag role-' + a.operator_role" style="font-size:11px;">
                  {{ a.operator_name || a.operator }}
                </span>
              </td>
              <td class="text-xs text-gray font-mono">{{ a.ip_address || '-' }}</td>
            </tr>
            <tr v-if="!logs.length"><td colspan="8"><div class="empty-state"><div class="empty-icon">🔍</div>暂无审计记录</div></td></tr>
          </tbody>
        </table>
      </div>
      <div class="pagination" style="padding:16px 20px;">
        <div class="page-info">共 {{ total }} 条 · 第 {{ page }} / {{ totalPage }} 页</div>
        <div class="page-buttons">
          <button class="page-btn" :disabled="page === 1" @click="loadLogs(page - 1)">上一页</button>
          <button class="page-btn" :disabled="page >= totalPage" @click="loadLogs(page + 1)">下一页</button>
        </div>
      </div>
    </div>

    <div class="mt-4 card">
      <div class="list-section-title">📦 导入批次列表（可查离线台账来源、差异）</div>
      <table>
        <thead>
          <tr><th>批次号</th><th>来源</th><th>文件</th><th>总数</th><th>成功</th><th>失败</th><th>导入人</th><th>导入时间</th></tr>
        </thead>
        <tbody>
          <tr v-for="b in batches" :key="b.id">
            <td class="font-mono font-medium">{{ b.batch_no }}</td>
            <td><span class="tag tag-batch">{{ b.source }}</span></td>
            <td class="text-sm">{{ b.file_name || '-' }}</td>
            <td class="font-medium">{{ b.total_count }}</td>
            <td class="text-success">{{ b.success_count }}</td>
            <td class="text-danger">{{ b.fail_count }}</td>
            <td>{{ b.importer_name || b.imported_by }}</td>
            <td class="text-xs text-gray">{{ b.imported_at }}</td>
          </tr>
          <tr v-if="!batches.length"><td colspan="8"><div class="empty-state"><div class="empty-icon">📦</div>暂无导入批次</div></td></tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, inject, onMounted } from 'vue'
import request from '../utils/request'

const toast = inject('toast')
const logs = ref([])
const batches = ref([])
const total = ref(0)
const page = ref(1)
const pageSize = 20
const filter = reactive({ action: '', result: '' })

const counts = ref({ SUCCESS: 0, WARN: 0, FAIL: 0, PARTIAL: 0 })
const totalPage = computed(() => Math.ceil(total.value / pageSize) || 1)

async function loadLogs(p = 1) {
  page.value = p
  try {
    const params = { page, pageSize, ...filter }
    const res = await request.get('/orders/audit/list', { params })
    if (res.code === 200) {
      logs.value = res.data
      total.value = res.total
      counts.value = { SUCCESS: 0, WARN: 0, FAIL: 0, PARTIAL: 0 }
      res.data.forEach(a => { if (counts.value[a.result] !== undefined) counts.value[a.result]++ })
    }
  } catch (e) { toast.error(e.message || '加载失败') }
}

async function loadBatches() {
  try {
    const res = await request.get('/orders/audit/batches')
    if (res.code === 200) batches.value = res.data
  } catch (e) {}
}

function resetFilter() {
  filter.action = ''
  filter.result = ''
  loadLogs(1)
}

onMounted(() => {
  loadLogs(1)
  loadBatches()
})
</script>
