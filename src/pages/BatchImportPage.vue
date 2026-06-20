<template>
  <div class="p-6">
    <div class="bg-white rounded-lg shadow-sm p-6 mb-6">
      <h2 class="text-lg font-bold text-primary mb-4">批量导入发布确认单</h2>

      <div class="mb-6">
        <el-upload
          ref="uploadRef"
          :auto-upload="false"
          :limit="1"
          accept=".csv"
          :on-change="handleFileChange"
          :on-exceed="handleExceed"
          drag
        >
          <div class="py-4">
            <el-icon class="text-4xl text-gray-300"><UploadFilled /></el-icon>
            <div class="text-sm text-gray-500 mt-2">将CSV文件拖拽到此处，或点击上传</div>
            <div class="text-xs text-gray-400 mt-1">CSV格式，表头：form_no,title</div>
          </div>
        </el-upload>
        <div class="mt-4 flex gap-3 items-center">
          <el-button
            type="warning"
            class="el-button--accent"
            :loading="importing"
            :disabled="!parsedItems.length"
            @click="handleImport"
          >
            开始导入
          </el-button>
          <span v-if="parsedItems.length" class="text-sm text-gray-500">
            已解析 {{ parsedItems.length }} 条记录
          </span>
        </div>
      </div>
    </div>

    <div v-if="importResult" class="bg-white rounded-lg shadow-sm p-6">
      <h3 class="text-base font-bold text-primary mb-4">导入结果</h3>

      <div class="grid grid-cols-3 gap-4 mb-4">
        <div class="bg-gray-50 rounded-lg p-4 text-center">
          <div class="text-2xl font-bold text-gray-700">{{ importResult.total }}</div>
          <div class="text-sm text-gray-500 mt-1">总数</div>
        </div>
        <div class="bg-green-50 rounded-lg p-4 text-center">
          <div class="text-2xl font-bold text-green-600">{{ importResult.success_count }}</div>
          <div class="text-sm text-gray-500 mt-1">成功</div>
        </div>
        <div class="bg-red-50 rounded-lg p-4 text-center">
          <div class="text-2xl font-bold text-red-500">{{ importResult.fail_count }}</div>
          <div class="text-sm text-gray-500 mt-1">失败</div>
        </div>
      </div>

      <div v-if="importResult.items && importResult.items.length" class="mt-4">
        <el-table :data="importResult.items" stripe border size="small">
          <el-table-column prop="form_no" label="编号" width="160" />
          <el-table-column prop="title" label="标题" min-width="200" show-overflow-tooltip />
          <el-table-column prop="result" label="结果" width="80" align="center">
            <template #default="{ row }">
              <el-tag :type="row.result === 'success' ? 'success' : 'danger'" size="small">
                {{ row.result === 'success' ? '成功' : '失败' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="fail_detail" label="失败详情" min-width="200" show-overflow-tooltip />
        </el-table>
      </div>
    </div>

    <div class="bg-white rounded-lg shadow-sm p-6 mt-6">
      <h3 class="text-base font-bold text-primary mb-4">历史导入记录</h3>
      <el-table :data="batchList" v-loading="loadingBatch" stripe border>
        <el-table-column prop="batch_no" label="批次号" width="160" />
        <el-table-column prop="total" label="总数" width="80" align="center" />
        <el-table-column prop="success_count" label="成功" width="80" align="center">
          <template #default="{ row }">
            <span class="text-green-600 font-bold">{{ row.success_count }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="fail_count" label="失败" width="80" align="center">
          <template #default="{ row }">
            <span class="text-red-500 font-bold">{{ row.fail_count }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="status" label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="row.status === 'completed' ? 'success' : 'warning'" size="small">
              {{ row.status === 'completed' ? '已完成' : '导入中' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="created_at" label="导入时间" width="170" />
        <el-table-column label="操作" width="100" align="center">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="$router.push(`/batch-result/${row.id}`)">
              查看详情
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { UploadFilled } from '@element-plus/icons-vue'
import type { UploadInstance, UploadFile, UploadRawFile } from 'element-plus'
import { batchImport, getBatchImports } from '@/api/batch'
import type { BatchImport } from '@/types'

const uploadRef = ref<UploadInstance>()
const parsedItems = ref<{ form_no: string; title: string }[]>([])
const importing = ref(false)
const importResult = ref<any>(null)
const batchList = ref<BatchImport[]>([])
const loadingBatch = ref(false)

function parseCSV(text: string): { form_no: string; title: string }[] {
  const lines = text.trim().split('\n')
  if (lines.length < 2) return []
  const results: { form_no: string; title: string }[] = []
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map(s => s.trim().replace(/^"|"$/g, ''))
    if (cols.length >= 2 && cols[0] && cols[1]) {
      results.push({ form_no: cols[0], title: cols[1] })
    }
  }
  return results
}

function handleFileChange(uploadFile: UploadFile) {
  if (!uploadFile.raw) return
  const reader = new FileReader()
  reader.onload = (e) => {
    const text = e.target?.result as string
    parsedItems.value = parseCSV(text)
    if (parsedItems.value.length === 0) {
      ElMessage.warning('未解析到有效记录，请检查CSV格式（表头：form_no,title）')
    }
  }
  reader.readAsText(uploadFile.raw)
}

function handleExceed() {
  ElMessage.warning('只能上传一个文件，请先删除当前文件')
}

async function handleImport() {
  if (!parsedItems.value.length) return
  importing.value = true
  try {
    const { data } = await batchImport(parsedItems.value)
    importResult.value = data
    ElMessage.success('导入完成')
    parsedItems.value = []
    fetchBatchList()
  } catch {
    ElMessage.error('导入失败')
  } finally {
    importing.value = false
  }
}

async function fetchBatchList() {
  loadingBatch.value = true
  try {
    const { data } = await getBatchImports()
    batchList.value = data.items || []
  } finally {
    loadingBatch.value = false
  }
}

onMounted(() => {
  fetchBatchList()
})
</script>
