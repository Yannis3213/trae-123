<template>
  <div class="page-container">
    <el-card class="page-card mb-20" shadow="never">
      <el-form :inline="true" :model="searchForm" class="search-form">
        <el-form-item label="案件号">
          <el-input
            v-model="searchForm.caseNo"
            placeholder="请输入案件号"
            clearable
            style="width: 200px"
          />
        </el-form-item>
        <el-form-item label="证据名称">
          <el-input
            v-model="searchForm.evidenceName"
            placeholder="请输入证据名称"
            clearable
            style="width: 200px"
          />
        </el-form-item>
        <el-form-item label="是否提供">
          <el-select
            v-model="searchForm.provided"
            placeholder="请选择"
            clearable
            style="width: 140px"
          >
            <el-option label="已提供" :value="true" />
            <el-option label="未提供" :value="false" />
          </el-select>
        </el-form-item>
        <el-form-item label="是否核对">
          <el-select
            v-model="searchForm.checked"
            placeholder="请选择"
            clearable
            style="width: 140px"
          >
            <el-option label="已核对" :value="true" />
            <el-option label="未核对" :value="false" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card class="page-card" shadow="never">
      <div class="table-toolbar">
        <div class="toolbar-left">
          <el-button type="primary" :icon="Plus">新增证据</el-button>
          <el-button type="success" :icon="UploadFilled">批量导入证据</el-button>
          <el-button type="warning" :icon="Download" :disabled="selectedRows.length === 0">
            导出选中 ({{ selectedRows.length }})
          </el-button>
        </div>
        <div class="toolbar-right">
          <span class="stats-info">
            总计：<strong>{{ allEvidence.length }}</strong> 项，
            已提供：<strong style="color: #67C23A">{{ providedCount }}</strong> 项，
            已核对：<strong style="color: #409EFF">{{ checkedCount }}</strong> 项
          </span>
        </div>
      </div>

      <el-table
        :data="tableData"
        v-loading="loading"
        border
        stripe
        @selection-change="handleSelectionChange"
      >
        <el-table-column type="selection" width="50" align="center" />
        <el-table-column label="序号" type="index" width="60" align="center" />
        <el-table-column label="案件号" prop="caseNo" width="160" />
        <el-table-column label="案件标题" prop="caseTitle" min-width="200" show-overflow-tooltip />
        <el-table-column label="证据名称" prop="name" min-width="180" />
        <el-table-column label="证据类型" prop="type" width="120" align="center" />
        <el-table-column label="是否提供" width="100" align="center">
          <template #default="{ row }">
            <el-switch
              v-model="row.provided"
              active-text="是"
              inactive-text="否"
              @change="handleProvidedChange(row)"
            />
          </template>
        </el-table-column>
        <el-table-column label="是否核对" width="100" align="center">
          <template #default="{ row }">
            <el-switch
              v-model="row.checked"
              active-text="是"
              inactive-text="否"
              @change="handleCheckedChange(row)"
            />
          </template>
        </el-table-column>
        <el-table-column label="备注" prop="remark" min-width="180" show-overflow-tooltip />
        <el-table-column label="操作" width="160" align="center" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="handleEdit(row)">编辑</el-button>
            <el-button link type="danger" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination-wrapper">
        <el-pagination
          v-model:current-page="pagination.page"
          v-model:page-size="pagination.pageSize"
          :page-sizes="[10, 20, 50, 100]"
          :total="pagination.total"
          layout="total, sizes, prev, pager, next, jumper"
          background
        />
      </div>
    </el-card>

    <el-dialog v-model="editDialog.visible" title="编辑证据" width="500px">
      <el-form :model="editDialog.form" label-width="100px">
        <el-form-item label="证据名称">
          <el-input v-model="editDialog.form.name" placeholder="请输入证据名称" />
        </el-form-item>
        <el-form-item label="证据类型">
          <el-select v-model="editDialog.form.type" placeholder="请选择证据类型" style="width: 100%">
            <el-option label="书证" value="书证" />
            <el-option label="物证" value="物证" />
            <el-option label="视听资料" value="视听资料" />
            <el-option label="电子数据" value="电子数据" />
            <el-option label="证人证言" value="证人证言" />
            <el-option label="鉴定意见" value="鉴定意见" />
          </el-select>
        </el-form-item>
        <el-form-item label="是否提供">
          <el-switch v-model="editDialog.form.provided" active-text="是" inactive-text="否" />
        </el-form-item>
        <el-form-item label="是否核对">
          <el-switch v-model="editDialog.form.checked" active-text="是" inactive-text="否" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input
            v-model="editDialog.form.remark"
            type="textarea"
            :rows="3"
            placeholder="请输入备注"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editDialog.visible = false">取消</el-button>
        <el-button type="primary" @click="confirmEdit">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, UploadFilled, Download } from '@element-plus/icons-vue'
import { getMockData } from '@/utils/mock'

const loading = ref(false)
const selectedRows = ref([])
const allEvidence = ref([])

const searchForm = reactive({
  caseNo: '',
  evidenceName: '',
  provided: '',
  checked: ''
})

const pagination = reactive({
  page: 1,
  pageSize: 10,
  total: 0
})

const editDialog = reactive({
  visible: false,
  currentId: null,
  form: {
    name: '',
    type: '',
    provided: false,
    checked: false,
    remark: ''
  }
})

const providedCount = computed(() => allEvidence.value.filter(e => e.provided).length)
const checkedCount = computed(() => allEvidence.value.filter(e => e.checked).length)

const tableData = computed(() => {
  let data = [...allEvidence.value]
  if (searchForm.caseNo) {
    data = data.filter(e => e.caseNo.includes(searchForm.caseNo))
  }
  if (searchForm.evidenceName) {
    data = data.filter(e => e.name.includes(searchForm.evidenceName))
  }
  if (searchForm.provided !== '') {
    data = data.filter(e => e.provided === searchForm.provided)
  }
  if (searchForm.checked !== '') {
    data = data.filter(e => e.checked === searchForm.checked)
  }
  pagination.total = data.length
  const start = (pagination.page - 1) * pagination.pageSize
  return data.slice(start, start + pagination.pageSize)
})

function loadData() {
  loading.value = true
  try {
    const materials = getMockData()
    const list = []
    materials.forEach(m => {
      ;(m.evidenceList || []).forEach(e => {
        list.push({
          ...e,
          caseNo: m.caseNo,
          caseTitle: m.title
        })
      })
    })
    allEvidence.value = list
    pagination.total = list.length
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  pagination.page = 1
}

function handleReset() {
  searchForm.caseNo = ''
  searchForm.evidenceName = ''
  searchForm.provided = ''
  searchForm.checked = ''
  pagination.page = 1
}

function handleSelectionChange(selection) {
  selectedRows.value = selection
}

function handleProvidedChange(row) {
  ElMessage.success('已更新提供状态')
}

function handleCheckedChange(row) {
  ElMessage.success('已更新核对状态')
}

function handleEdit(row) {
  editDialog.visible = true
  editDialog.currentId = row.id
  editDialog.form = {
    name: row.name,
    type: row.type,
    provided: row.provided,
    checked: row.checked,
    remark: row.remark
  }
}

function confirmEdit() {
  ElMessage.success('证据信息已更新')
  editDialog.visible = false
}

async function handleDelete(row) {
  try {
    await ElMessageBox.confirm(`确定删除证据 "${row.name}" 吗？`, '提示', { type: 'warning' })
    allEvidence.value = allEvidence.value.filter(e => e.id !== row.id)
    ElMessage.success('删除成功')
  } catch (e) {
    console.log('取消删除')
  }
}

onMounted(() => {
  loadData()
})
</script>

<style scoped>
.search-form {
  display: flex;
  flex-wrap: wrap;
}

.table-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
}

.toolbar-left {
  display: flex;
  gap: 12px;
}

.stats-info {
  font-size: 14px;
  color: #606266;
}

.pagination-wrapper {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}
</style>
