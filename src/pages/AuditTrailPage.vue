<template>
  <div class="p-6">
    <div class="bg-white rounded-lg shadow-sm p-6">
      <h2 class="text-lg font-bold text-primary mb-4">审计轨迹</h2>

      <div class="flex gap-3 mb-6 flex-wrap">
        <el-input v-model="filters.form_no" placeholder="发布确认单编号" clearable style="width: 200px" @keyup.enter="handleSearch" />
        <el-select v-model="filters.action" placeholder="操作类型" clearable style="width: 160px">
          <el-option v-for="(label, key) in ACTION_LABELS" :key="key" :label="label" :value="key" />
        </el-select>
        <el-input v-model="filters.operator" placeholder="操作人" clearable style="width: 160px" />
        <el-date-picker
          v-model="dateRange"
          type="daterange"
          range-separator="至"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          value-format="YYYY-MM-DD"
          style="width: 280px"
        />
        <el-button type="primary" @click="handleSearch">查询</el-button>
        <el-button @click="handleReset">重置</el-button>
      </div>

      <AuditTimeline :trails="trails" />

      <el-empty v-if="!trails.length && !loading" description="暂无审计记录" />
      <div v-if="loading" class="flex justify-center py-10">
        <el-spin size="large" />
      </div>

      <div v-if="total > pageSize" class="flex justify-end mt-4">
        <el-pagination
          v-model:current-page="currentPage"
          :page-size="pageSize"
          :total="total"
          layout="prev, pager, next"
          @current-change="handleSearch"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { getAuditTrails } from '@/api/audit'
import type { AuditTrail } from '@/types'
import { ACTION_LABELS } from '@/types'
import AuditTimeline from '@/components/AuditTimeline.vue'

const trails = ref<AuditTrail[]>([])
const loading = ref(false)
const dateRange = ref<[string, string] | null>(null)
const total = ref(0)
const currentPage = ref(1)
const pageSize = 20

const filters = reactive({
  form_no: '',
  action: '',
  operator: '',
})

async function handleSearch() {
  loading.value = true
  try {
    const params: Record<string, string | number> = {
      page: currentPage.value,
      page_size: pageSize,
    }
    if (filters.form_no) params.form_no = filters.form_no
    if (filters.action) params.action = filters.action
    if (filters.operator) params.operator = filters.operator
    if (dateRange.value) {
      params.start_date = dateRange.value[0]
      params.end_date = dateRange.value[1]
    }
    const { data } = await getAuditTrails(params)
    trails.value = data.items || []
    total.value = data.total || 0
  } finally {
    loading.value = false
  }
}

function handleReset() {
  filters.form_no = ''
  filters.action = ''
  filters.operator = ''
  dateRange.value = null
  currentPage.value = 1
  trails.value = []
}

onMounted(() => {
  handleSearch()
})
</script>
