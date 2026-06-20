<template>
  <div class="p-6">
    <div v-if="confirmationStore.currentForm" class="space-y-6">
      <div class="bg-white rounded-lg shadow-sm p-6">
        <div class="flex items-center justify-between mb-4">
          <h2 class="text-lg font-bold text-primary">发布确认单详情</h2>
          <el-button @click="$router.back()">返回列表</el-button>
        </div>

        <el-descriptions :column="3" border>
          <el-descriptions-item label="编号">{{ confirmationStore.currentForm.form_no }}</el-descriptions-item>
          <el-descriptions-item label="标题">{{ confirmationStore.currentForm.title }}</el-descriptions-item>
          <el-descriptions-item label="版本">
            <span class="font-bold text-primary">v{{ confirmationStore.currentForm.version }}</span>
          </el-descriptions-item>
          <el-descriptions-item label="状态">
            <StatusTag :status="confirmationStore.currentForm.status" />
          </el-descriptions-item>
          <el-descriptions-item label="创建人">{{ confirmationStore.currentForm.created_by }}</el-descriptions-item>
          <el-descriptions-item label="当前处理人">{{ confirmationStore.currentForm.current_handler }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ confirmationStore.currentForm.created_at }}</el-descriptions-item>
          <el-descriptions-item label="更新时间">{{ confirmationStore.currentForm.updated_at }}</el-descriptions-item>
        </el-descriptions>

        <div
          v-if="confirmationStore.currentForm.conflict_type"
          class="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg"
        >
          <div class="flex items-center gap-2 text-red-600 font-bold text-sm">
            <el-icon><WarningFilled /></el-icon>
            {{ conflictLabel }}
          </div>
          <div class="text-sm text-red-500 mt-1">{{ confirmationStore.currentForm.conflict_reason }}</div>
        </div>
      </div>

      <div class="bg-white rounded-lg shadow-sm p-6">
        <h3 class="text-base font-bold text-primary mb-4">操作区</h3>
        <div class="flex gap-3">
          <el-button
            v-if="confirmationStore.canRectify(confirmationStore.currentForm.status, authStore.role)"
            type="warning"
            class="el-button--accent"
            @click="rectifyVisible = true"
          >
            补正
          </el-button>
          <el-button
            v-if="confirmationStore.canProcess(confirmationStore.currentForm.status, authStore.role)"
            type="primary"
            class="el-button--primary-custom"
            @click="processVisible = true"
          >
            办理
          </el-button>
          <el-button
            v-if="confirmationStore.canReview(confirmationStore.currentForm.status, authStore.role)"
            type="success"
            class="el-button--success-custom"
            @click="reviewVisible = true"
          >
            复核归档
          </el-button>
          <span v-if="!hasAction" class="text-gray-400 text-sm">当前角色无可用操作</span>
        </div>
      </div>

      <div class="bg-white rounded-lg shadow-sm p-6">
        <h3 class="text-base font-bold text-primary mb-4">证据附件</h3>
        <div class="mb-4">
          <el-upload
            :auto-upload="false"
            :show-file-list="false"
            @change="handleUploadEvidence"
          >
            <el-button type="primary" size="small">上传证据</el-button>
          </el-upload>
        </div>
        <el-table v-if="confirmationStore.evidenceList.length" :data="confirmationStore.evidenceList" border size="small">
          <el-table-column prop="file_name" label="文件名" />
          <el-table-column prop="uploaded_by" label="上传人" width="120" />
          <el-table-column prop="uploaded_at" label="上传时间" width="170" />
        </el-table>
        <el-empty v-else description="暂无证据附件" :image-size="60" />
      </div>

      <div class="bg-white rounded-lg shadow-sm p-6">
        <h3 class="text-base font-bold text-primary mb-4">审计轨迹</h3>
        <AuditTimeline :trails="confirmationStore.auditTrails" />
      </div>
    </div>

    <div v-else class="flex items-center justify-center py-20">
      <el-spin size="large" />
    </div>

    <RectifyDialog v-model="rectifyVisible" :form-id="Number($route.params.id)" @success="refreshDetail" />
    <ProcessDialog v-model="processVisible" :form-id="Number($route.params.id)" @success="refreshDetail" />
    <ReviewDialog v-model="reviewVisible" :form-id="Number($route.params.id)" @success="refreshDetail" />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { WarningFilled } from '@element-plus/icons-vue'
import { useConfirmationStore } from '@/stores/confirmation'
import { useAuthStore } from '@/stores/auth'
import StatusTag from '@/components/StatusTag.vue'
import AuditTimeline from '@/components/AuditTimeline.vue'
import RectifyDialog from '@/components/RectifyDialog.vue'
import ProcessDialog from '@/components/ProcessDialog.vue'
import ReviewDialog from '@/components/ReviewDialog.vue'

const route = useRoute()
const confirmationStore = useConfirmationStore()
const authStore = useAuthStore()

const rectifyVisible = ref(false)
const processVisible = ref(false)
const reviewVisible = ref(false)

const conflictLabel = computed(() => {
  if (!confirmationStore.currentForm?.conflict_type) return ''
  const map: Record<string, string> = {
    version_conflict: '版本冲突',
    status_conflict: '状态冲突',
  }
  return map[confirmationStore.currentForm.conflict_type] || '冲突'
})

const hasAction = computed(() => {
  const form = confirmationStore.currentForm
  if (!form) return false
  return (
    confirmationStore.canRectify(form.status, authStore.role) ||
    confirmationStore.canProcess(form.status, authStore.role) ||
    confirmationStore.canReview(form.status, authStore.role)
  )
})

async function refreshDetail() {
  const id = Number(route.params.id)
  await confirmationStore.fetchForm(id)
  await confirmationStore.fetchAuditTrails(id)
  await confirmationStore.fetchEvidence(id)
}

async function handleUploadEvidence(uploadFile: any) {
  const id = Number(route.params.id)
  try {
    await confirmationStore.doUploadEvidence(id, uploadFile.raw)
    ElMessage.success('证据上传成功')
  } catch {
    ElMessage.error('证据上传失败')
  }
}

onMounted(() => {
  refreshDetail()
})
</script>
