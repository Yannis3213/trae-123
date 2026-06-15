<template>
  <div>
    <div class="page-header">
      <div>
        <div class="page-title">📊 数据概览</div>
        <div class="page-subtitle">{{ today }} · 角色视角：{{ userStore.roleText }}{{ viewHint }}</div>
      </div>
    </div>

    <div class="grid grid-cols-6 gap-3 mb-4">
      <div class="stat-card stat-card-pending" @click="goList('PENDING')">
        <div class="stat-number">{{ stats.statusBreakdown?.pending?.count || 0 }}</div>
        <div class="stat-label">⏳ 待接单</div>
      </div>
      <div class="stat-card stat-card-accepted" @click="goList('ACCEPTED')">
        <div class="stat-number">{{ stats.statusBreakdown?.accepted?.count || 0 }}</div>
        <div class="stat-label">👨‍⚕️ 已接单</div>
      </div>
      <div class="stat-card stat-card-verified" @click="goList('VERIFIED')">
        <div class="stat-number">{{ stats.statusBreakdown?.verified?.count || 0 }}</div>
        <div class="stat-label">✅ 验收通过</div>
      </div>
      <div class="stat-card stat-card-archived" @click="goList('ARCHIVED')">
        <div class="stat-number">{{ stats.statusBreakdown?.archived?.count || 0 }}</div>
        <div class="stat-label">📁 已归档</div>
      </div>
      <div class="stat-card stat-card-overdue">
        <div class="stat-number">{{ stats.overdueCount || 0 }}</div>
        <div class="stat-label">⚠️ 超时逾期</div>
      </div>
      <div class="stat-card stat-card-missing">
        <div class="stat-number">{{ stats.missingCount || 0 }}</div>
        <div class="stat-label">📋 缺材料</div>
      </div>
    </div>

    <div class="grid grid-cols-3 gap-4">
      <div class="card">
        <div class="list-section-title">📋 今日处理提示</div>
        <div v-if="todayReminders.length" style="font-size:13px;">
          <div v-for="r in todayReminders" :key="r.id"
            style="padding:10px 12px; border-left:3px solid #3182ce; background:#ebf8ff; border-radius:4px; margin-bottom:8px;">
            <div class="font-medium">{{ r.order_no }} · {{ r.pet_name }}</div>
            <div class="text-xs text-gray mt-1">{{ r.primary_diagnosis }}</div>
            <div class="mt-1"><span :class="['tag', 'tag-' + r.status.toLowerCase()]">{{ r.statusText }}</span>
              <span v-if="r.is_overdue" class="tag tag-overdue" style="margin-left:6px;">超时</span>
              <span v-if="r.is_material_missing" class="tag tag-missing" style="margin-left:6px;">缺材料</span>
            </div>
          </div>
        </div>
        <div v-else class="empty-state" style="padding:30px 10px;">
          <div class="empty-icon">📌</div>
          <div>暂无紧急处理项</div>
        </div>
      </div>

      <div class="card">
        <div class="list-section-title">🎯 最近操作记录</div>
        <div v-if="recentProcess.length" class="timeline">
          <div v-for="p in recentProcess" :key="p.id" class="timeline-item">
            <div class="timeline-time">{{ p.created_at }}</div>
            <div class="timeline-action">
              <span :class="'role-tag role-' + p.operator_role" style="font-size:11px;">{{ p.operator_name || p.operator }}</span>
              {{ p.action }}
              <span v-if="p.orderNo" class="text-xs text-gray" style="margin-left:6px;">📄 {{ p.orderNo }}</span>
              <span v-if="p.batchNo" class="text-xs text-gray" style="margin-left:4px;">📦 {{ p.batchNo }}</span>
              <span v-if="p.result === 'SUCCESS'" class="tag" style="background:#d1fae5;color:#065f46;font-size:10px;margin-left:4px;">成功</span>
              <span v-else-if="p.result === 'WARN'" class="tag tag-missing" style="font-size:10px;margin-left:4px;">警告</span>
              <span v-else-if="p.result === 'PARTIAL'" class="tag tag-pending" style="font-size:10px;margin-left:4px;">部分</span>
              <span v-else class="tag tag-overdue" style="font-size:10px;margin-left:4px;">失败</span>
            </div>
            <div class="timeline-remark">
              <span v-if="p.reason">{{ p.reason }}</span>
              <span v-else-if="p.details">{{ p.details }}</span>
              <span v-else>-</span>
              <span v-if="p.fail_reason && p.fail_reason !== p.reason" class="text-xs" style="margin-left:6px;color:#b91c1c;">失败原因: {{ p.fail_reason }}</span>
              <button v-if="p.canRetry" class="btn btn-xs btn-warning" style="margin-left:8px;padding:2px 8px;font-size:10px;"
                @click.stop="retryItem(p)">
                重试
              </button>
            </div>
          </div>
        </div>
        <div v-else class="empty-state" style="padding:30px 10px;">
          <div class="empty-icon">🕒</div>
          <div>暂无操作记录</div>
        </div>
      </div>

      <div class="card">
        <div class="list-section-title">🔔 异常告警</div>
        <div v-if="alerts.length">
          <div v-for="a in alerts" :key="a.id" class="batch-result-item"
            :class="a.result === 'WARN' ? 'batch-fail' : (a.result === 'PARTIAL' ? 'batch-fail' : 'batch-success')"
            style="font-size:12px;">
            <div class="font-medium">
              {{ a.action }}
              <span v-if="a.orderNo" class="text-xs text-gray" style="margin-left:6px;">📄 {{ a.orderNo }}</span>
              <span v-if="a.batchNo" class="text-xs text-gray" style="margin-left:4px;">📦 {{ a.batchNo }}</span>
            </div>
            <div v-if="a.reason" style="margin-top:2px; opacity:0.85;">{{ a.reason }}</div>
            <div v-if="a.fail_reason && a.fail_reason !== a.reason" style="margin-top:2px;color:#b91c1c;">失败原因: {{ a.fail_reason }}</div>
            <div v-if="a.details" style="margin-top:2px; opacity:0.7;">{{ a.details }}</div>
            <div style="margin-top:2px; opacity:0.7;">{{ a.operator_name }} · {{ a.created_at }}</div>
            <button v-if="a.canRetry" class="btn btn-xs btn-warning" style="margin-top:6px;padding:2px 8px;font-size:10px;"
              @click="retryItem(a)">
              重试
            </button>
          </div>
        </div>
        <div v-else class="empty-state" style="padding:30px 10px;">
          <div class="empty-icon">✅</div>
          <div>暂无异常告警</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, inject, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useUserStore } from '../stores/user'
import request from '../utils/request'

const userStore = useUserStore()
const router = useRouter()
const toast = inject('toast')

const stats = ref({})
const todayReminders = ref([])
const recentProcess = ref([])
const alerts = ref([])

const today = computed(() => new Date().toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' }))
const viewHint = computed(() => {
  const m = { REGISTER: '（仅本人单据）', VET: '（待接+本人）', SUPERVISOR: '（已接+验收中）', DIRECTOR: '（全量）' }
  return m[userStore.role] || ''
})

async function loadStats() {
  try {
    const res = await request.get('/orders/stats')
    if (res.code === 200) stats.value = res.data
  } catch (e) {}
}

async function loadReminders() {
  try {
    const res = await request.get('/orders', { params: { pageSize: 6 } })
    if (res.code === 200) todayReminders.value = res.data.filter(o => o.status !== 'ARCHIVED')
  } catch (e) {}
}

async function loadProcess() {
  try {
    const res = await request.get('/orders/audit/recent', { params: { limit: 10, role: userStore.role } })
    if (res.code === 200) {
      recentProcess.value = res.data.slice(0, 6)
      alerts.value = res.data.filter(a => ['WARN', 'FAIL', 'PARTIAL'].includes(a.result)).slice(0, 5)
    }
  } catch (e) {}
}

async function retryItem(item) {
  if (!item.orderId) { toast.warning('无法重试：缺少单据ID'); return }
  try {
    const res = await request.get('/orders/' + item.orderId)
    if (res.code === 200) {
      router.push({ name: 'OrderDetail', params: { id: item.orderId } })
      toast.info('已跳转到详情页，可手动处理后重试')
    }
  } catch (e) { toast.error(e.message || '跳转失败') }
}

function goList(status) {
  router.push({ name: 'Orders', query: { status } })
}

onMounted(() => {
  loadStats()
  loadReminders()
  loadProcess()
})
</script>
