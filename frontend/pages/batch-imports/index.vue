<script setup lang="ts">
const { currentUser } = useAuth()
const { get, upload } = useApi()

const pageData = ref<any>({ list: [], total: 0, page: 1, pageSize: 10 })
const loading = ref(false)
const showUploadModal = ref(false)
const selectedFile = ref<File | null>(null)
const uploading = ref(false)

const loadData = async () => {
  if (!currentUser.value) return
  loading.value = true
  try {
    const res = await get('/batch-imports', {
      page: pageData.value.page,
      pageSize: pageData.value.pageSize
    })
    pageData.value = res.data
  } catch (err: any) {
    alert(err.message)
  } finally {
    loading.value = false
  }
}

const handleFileSelect = (e: Event) => {
  const target = e.target as HTMLInputElement
  if (target.files && target.files[0]) {
    selectedFile.value = target.files[0]
  }
}

const handleUpload = async () => {
  if (!selectedFile.value) {
    alert('请选择要上传的Excel文件')
    return
  }
  if (!currentUser.value) {
    alert('请先选择身份')
    return
  }

  uploading.value = true
  try {
    const formData = new FormData()
    formData.append('file', selectedFile.value)
    const res = await upload('/batch-imports', formData)
    if (res.success) {
      alert(`导入完成：共${res.data.batch.total_count}条，成功${res.data.batch.success_count}条，失败${res.data.batch.fail_count}条，异常${res.data.batch.exception_count}条`)
      showUploadModal.value = false
      selectedFile.value = null
      loadData()
      navigateTo(`/batch-imports/${res.data.batch.batch_no}`)
    } else {
      alert(res.error)
    }
  } catch (err: any) {
    alert(err.message)
  } finally {
    uploading.value = false
  }
}

const goToDetail = (batchNo: string) => {
  navigateTo(`/batch-imports/${batchNo}`)
}

watch(() => currentUser.value, () => {
  if (currentUser.value) {
    loadData()
  }
}, { immediate: true })
</script>

<template>
  <div>
    <AppHeader />
    <div class="container">
      <div class="card">
        <div class="card-header">
          <h2>📥 批量导入结果</h2>
          <button v-if="currentUser?.role === 'admin_staff'" class="btn btn-primary" @click="showUploadModal = true">
            上传导入文件
          </button>
        </div>

        <div v-if="!currentUser" class="alert alert-warning">
          ⚠️ 请先在上方选择登录身份后再操作
        </div>

        <div v-if="loading" class="loading">加载中...</div>

        <div v-else-if="pageData.list.length === 0" class="empty-state">
          <div class="empty-state-icon">📭</div>
          <div class="empty-state-text">暂无批量导入记录</div>
          <div class="empty-state-hint">点击右上角按钮上传Excel文件进行批量导入</div>
        </div>

        <div v-else class="data-table-container">
          <table class="table">
            <thead>
              <tr>
                <th>批次号</th>
                <th>文件名</th>
                <th>总条数</th>
                <th>成功</th>
                <th>失败</th>
                <th>异常</th>
                <th>操作人</th>
                <th>导入时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in pageData.list" :key="item.id">
                <td><strong>{{ item.batch_no }}</strong></td>
                <td>{{ item.file_name }}</td>
                <td>{{ item.total_count }}</td>
                <td><span style="color: #10b981;">{{ item.success_count }}</span></td>
                <td><span style="color: #ef4444;">{{ item.fail_count }}</span></td>
                <td><span style="color: #f59e0b;">{{ item.exception_count }}</span></td>
                <td>{{ item.operator_name }}</td>
                <td>{{ item.created_at?.slice(0, 16) }}</td>
                <td>
                  <button class="btn btn-default btn-sm" @click="goToDetail(item.batch_no)">查看详情</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="pageData.total > 0" class="pagination">
          <div class="pagination-info">
            共 {{ pageData.total }} 条记录，第 {{ pageData.page }} / {{ Math.ceil(pageData.total / pageData.pageSize) }} 页
          </div>
          <div class="pagination-controls">
            <button :disabled="pageData.page <= 1" @click="pageData.page--; loadData()">上一页</button>
            <button v-for="p in Math.min(5, Math.ceil(pageData.total / pageData.pageSize))" :key="p"
              :class="{ active: p === pageData.page }"
              @click="pageData.page = p; loadData()">
              {{ p }}
            </button>
            <button :disabled="pageData.page >= Math.ceil(pageData.total / pageData.pageSize)" @click="pageData.page++; loadData()">下一页</button>
          </div>
        </div>
      </div>
    </div>

    <div v-if="showUploadModal" class="modal-overlay" @click.self="showUploadModal = false">
      <div class="modal">
        <div class="modal-header">
          <h3>批量导入用车申请单</h3>
          <button class="modal-close" @click="showUploadModal = false">&times;</button>
        </div>
        <div class="modal-body">
          <div class="alert alert-info" style="margin-bottom: 16px;">
            ℹ️ 请上传Excel文件（.xlsx格式），需包含以下必填字段：用车申请单号、申请部门、申请人、用车日期、开始时间、结束时间、出发地、目的地
          </div>
          <label class="upload-area" @click="$refs.fileInput.click()">
            <div class="upload-icon">📁</div>
            <div class="upload-text">
              {{ selectedFile ? selectedFile.name : '点击或拖拽Excel文件到此处' }}
            </div>
            <div class="upload-hint">支持 .xlsx 格式，单次最多导入100条</div>
            <input ref="fileInput" type="file" accept=".xlsx" style="display: none;" @change="handleFileSelect" />
          </label>
        </div>
        <div class="modal-footer">
          <button class="btn btn-default" @click="showUploadModal = false">取消</button>
          <button class="btn btn-primary" @click="handleUpload" :disabled="!selectedFile || uploading">
            {{ uploading ? '导入中...' : '确认导入' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
