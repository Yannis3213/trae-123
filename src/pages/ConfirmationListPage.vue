<template>
  <div class="p-6">
    <div class="bg-white rounded-lg shadow-sm p-6 mb-6">
      <div class="flex items-center justify-between mb-4">
        <h2 class="text-lg font-bold text-primary">发布确认单列表</h2>
        <div class="flex gap-2">
          <el-button type="warning" class="el-button--accent" @click="$router.push('/batch-import')">
            批量导入
          </el-button>
        </div>
      </div>

      <div class="flex gap-3 mb-4 flex-wrap">
        <el-select v-model="filters.status" placeholder="全部状态" clearable style="width: 160px" @change="handleSearch">
          <el-option v-for="(label, key) in STATUS_LABELS" :key="key" :label="label" :value="key" />
        </el-select>
        <el-input v-model="filters.keyword" placeholder="搜索编号/标题" clearable style="width: 220px" @clear="handleSearch" @keyup.enter="handleSearch" />
        <el-button type="primary" @click="handleSearch">查询</el-button>
        <el-button @click="handleReset">重置</el-button>
      </div>

      <el-table :data="confirmationStore.forms" v-loading="confirmationStore.loading" stripe border style="width: 100%">
        <el-table-column prop="form_no" label="编号" width="140" />
        <el-table-column prop="title" label="标题" min-width="200" show-overflow-tooltip />
        <el-table-column prop="version" label="版本" width="80" align="center">
          <template #default="{ row }">
            <span class="font-medium">v{{ row.version }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="status" label="状态" width="110" align="center">
          <template #default="{ row }">
            <StatusTag :status="row.status" />
          </template>
        </el-table-column>
        <el-table-column prop="current_handler" label="当前处理人" width="120" />
        <el-table-column prop="updated_at" label="更新时间" width="170" />
        <el-table-column label="操作" width="120" fixed="right" align="center">
          <template #default="{ row }">
            <div class="flex gap-1 justify-center">
              <el-button link type="primary" size="small" @click="$router.push(`/confirmation/${row.id}`)">
                查看
              </el-button>
              <el-button
                v-if="confirmationStore.canRectify(row.status, authStore.role)"
                link type="warning" size="small"
                @click="$router.push(`/confirmation/${row.id}`)"
              >
                补正
              </el-button>
              <el-button
                v-if="confirmationStore.canProcess(row.status, authStore.role)"
                link type="primary" size="small"
                @click="$router.push(`/confirmation/${row.id}`)"
              >
                办理
              </el-button>
              <el-button
                v-if="confirmationStore.canReview(row.status, authStore.role)"
                link type="success" size="small"
                @click="$router.push(`/confirmation/${row.id}`)"
              >
                复核
              </el-button>
            </div>
          </template>
        </el-table-column>
      </el-table>

      <div class="flex justify-end mt-4">
        <el-pagination
          v-model:current-page="pagination.page"
          v-model:page-size="pagination.pageSize"
          :total="confirmationStore.total"
          :page-sizes="[10, 20, 50]"
          layout="total, sizes, prev, pager, next"
          @size-change="handleSearch"
          @current-change="handleSearch"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { reactive, onMounted } from 'vue'
import { useConfirmationStore } from '@/stores/confirmation'
import { useAuthStore } from '@/stores/auth'
import StatusTag from '@/components/StatusTag.vue'
import { STATUS_LABELS } from '@/types'

const confirmationStore = useConfirmationStore()
const authStore = useAuthStore()

const filters = reactive({
  status: '',
  keyword: '',
})

const pagination = reactive({
  page: 1,
  pageSize: 10,
})

function handleSearch() {
  confirmationStore.fetchForms({
    page: pagination.page,
    page_size: pagination.pageSize,
    status: filters.status || undefined,
    keyword: filters.keyword || undefined,
  })
}

function handleReset() {
  filters.status = ''
  filters.keyword = ''
  pagination.page = 1
  handleSearch()
}

onMounted(() => {
  handleSearch()
})
</script>
