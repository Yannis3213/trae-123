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
            </div>
            <div class="timeline-remark">{{ p.remark }}</div>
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
            <div class="font-medium">{{ a.action }}</div>
            <div v-if="a.reason" style="margin-top:2px; opacity:0.85;">{{ a.reason }}</div>
            <div style="margin-top:2px; opacity:0.7;">{{ a.operator_name }} · {{ a.created_at }}</div>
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
    const res = await request.get('/audit/list', { params: { pageSize: 8 } })
    if (res.code === 200) {
      recentProcess.value = res.data
        .filter(a => a.action.includes('创建') || a.action.includes('接单') || a.action.includes('验收') || a.action.includes('归档'))
        .slice(0, 6)
        .map(a => ({ ...a, remark: a.details || a.reason || '-' }))
      alerts.value = res.data.filter(a => ['WARN', 'FAIL', 'PARTIAL'].includes(a.result)).slice(0, 5)
    }
  } catch (e) {}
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
