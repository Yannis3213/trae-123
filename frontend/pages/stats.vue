<template>
  <div>
    <h2 style="margin-bottom:20px;font-size:20px">统计概览</h2>

    <div class="stat-grid" v-if="overview">
      <div class="stat-card">
        <div class="stat-value">{{ overview.total }}</div>
        <div class="stat-label">申请总数</div>
      </div>
      <div class="stat-card">
        <div class="stat-value" style="color:var(--warning)">{{ overview.pending_correction }}</div>
        <div class="stat-label">待补正</div>
      </div>
      <div class="stat-card">
        <div class="stat-value" style="color:var(--primary)">{{ overview.under_review }}</div>
        <div class="stat-label">复核中</div>
      </div>
      <div class="stat-card">
        <div class="stat-value" style="color:var(--success)">{{ overview.completed }}</div>
        <div class="stat-label">办结</div>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:20px">
      <div class="card">
        <h3>按岗位统计</h3>
        <table style="margin-top:12px" v-if="overview?.by_role">
          <thead><tr><th>岗位</th><th>用户数</th><th>待处理申请</th></tr></thead>
          <tbody>
            <tr v-for="(info, key) in overview.by_role" :key="key">
              <td>{{ info.label }}</td>
              <td>{{ info.user_count }}</td>
              <td>{{ info.application_count }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="card">
        <h3>导入批次统计</h3>
        <table style="margin-top:12px" v-if="batchSummary.length > 0">
          <thead><tr><th>批次号</th><th>来源</th><th>总数</th><th>成功</th><th>失败</th><th>时间</th></tr></thead>
          <tbody>
            <tr v-for="b in batchSummary" :key="b.id">
              <td>{{ b.batch_no }}</td>
              <td>{{ b.source }}</td>
              <td>{{ b.total_count }}</td>
              <td style="color:var(--success)">{{ b.success_count }}</td>
              <td style="color:var(--danger)">{{ b.fail_count }}</td>
              <td>{{ b.imported_at ? new Date(b.imported_at).toLocaleString('zh-CN') : '-' }}</td>
            </tr>
          </tbody>
        </table>
        <div v-else class="empty-state" style="padding:16px">暂无导入批次</div>
      </div>
    </div>

    <div class="card" style="margin-top:16px">
      <h3>按处理人统计</h3>
      <table style="margin-top:12px" v-if="handlerStats.length > 0">
        <thead><tr><th>处理人</th><th>岗位</th><th>待处理数</th></tr></thead>
        <tbody>
          <tr v-for="h in handlerStats" :key="h.handler_id">
            <td>{{ h.handler_name }}</td>
            <td>{{ h.handler_role }}</td>
            <td>{{ h.count }}</td>
          </tr>
        </tbody>
      </table>
      <div v-else class="empty-state" style="padding:16px">暂无数据</div>
    </div>
  </div>
</template>

<script setup lang="ts">
const auth = useAuth()
const api = useApi()
const router = useRouter()

const overview = ref<any>(null)
const batchSummary = ref<any[]>([])
const handlerStats = ref<any[]>([])

onMounted(async () => {
  if (!auth.value.isLoggedIn) {
    router.push('/login')
    return
  }
  const [overviewRes, batchRes, handlerRes] = await Promise.all([
    api.statsOverview(),
    api.statsBatchSummary(),
    api.statsByHandler(),
  ])
  if (overviewRes.data) overview.value = overviewRes.data
  if (batchRes.data) batchSummary.value = batchRes.data
  if (handlerRes.data) handlerStats.value = handlerRes.data
})
</script>
