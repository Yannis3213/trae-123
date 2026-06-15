<template>
  <div class="process-timeline">
    <el-timeline v-if="records && records.length > 0">
      <el-timeline-item
        v-for="record in records"
        :key="record.id"
        :timestamp="formatTime(record.time)"
        placement="top"
        :type="getType(record)"
        :color="getColor(record)"
        :hollow="false"
      >
        <div class="timeline-card">
          <div class="timeline-header">
            <span class="action-text">
              <el-icon :size="16" style="margin-right: 4px; vertical-align: middle">
                <component :is="getIcon(record)" />
              </el-icon>
              <strong>{{ record.action }}</strong>
            </span>
            <span class="operator">
              <el-icon :size="14"><User /></el-icon>
              {{ record.operator }}
            </span>
          </div>
          
          <div v-if="record.fromStatus || record.toStatus" class="status-flow">
            <el-tag size="small" :type="getStatusType(record.fromStatus)">
              {{ getStatusLabel(record.fromStatus) }}
            </el-tag>
            <el-icon class="arrow-icon"><Right /></el-icon>
            <el-tag size="small" :type="getStatusType(record.toStatus)">
              {{ getStatusLabel(record.toStatus) }}
            </el-tag>
          </div>
          
          <div v-if="record.result" class="result-text">
            <span class="label">处理结果：</span>
            <span>{{ record.result }}</span>
          </div>
          
          <div v-if="record.rejectReason" class="reject-reason">
            <el-icon style="color: var(--danger-color); margin-right: 4px"><WarningFilled /></el-icon>
            <span style="color: var(--danger-color); font-weight: 500">退回原因：</span>
            <span style="color: var(--danger-color)">{{ record.rejectReason }}</span>
          </div>
          
          <div v-if="record.evidenceFiles && record.evidenceFiles.length > 0" class="evidence-files">
            <span class="label">证据文件：</span>
            <el-link
              v-for="(url, idx) in record.evidenceFiles"
              :key="idx"
              type="primary"
              :underline="false"
              style="margin-right: 12px"
              @click="handlePreview(url)"
            >
              <el-icon><Paperclip /></el-icon>
              {{ getFileName(url) }}
            </el-link>
          </div>
          
          <div v-if="record.remark" class="remark-text">
            <span class="label">备注：</span>
            <span>{{ record.remark }}</span>
          </div>
        </div>
      </el-timeline-item>
    </el-timeline>
    <el-empty v-else description="暂无处理记录" :image-size="120" />
  </div>
</template>

<script setup lang="ts">
import dayjs from 'dayjs'
import type { ProcessRecord } from '@/api/receipt'
import { StatusMap } from '@/utils/constants'
import { ReceiptStatus } from '@/utils/constants'

const props = defineProps<{
  records: ProcessRecord[]
}>()

const emit = defineEmits<{
  (e: 'preview', url: string): void
}>()

function formatTime(t: string) {
  return dayjs(t).format('YYYY-MM-DD HH:mm:ss')
}

function getType(r: ProcessRecord) {
  if (r.rejectReason) return 'danger'
  if (r.toStatus === ReceiptStatus.SIGN_COMPLETED) return 'success'
  if (r.toStatus === ReceiptStatus.ARCHIVED) return 'info'
  return 'primary'
}

function getColor(r: ProcessRecord) {
  if (r.rejectReason) return '#dc2626'
  if (r.toStatus === ReceiptStatus.SIGN_COMPLETED) return '#16a34a'
  if (r.toStatus === ReceiptStatus.ARCHIVED) return '#6b7280'
  return '#1d4ed8'
}

function getIcon(r: ProcessRecord) {
  if (r.rejectReason) return 'Close'
  if (r.toStatus === ReceiptStatus.SIGN_COMPLETED) return 'Check'
  if (r.toStatus === ReceiptStatus.ARCHIVED) return 'FolderChecked'
  return 'Document'
}

function getStatusLabel(s?: ReceiptStatus) {
  if (!s) return ''
  return StatusMap[s]?.label || s
}

function getStatusType(s?: ReceiptStatus) {
  if (!s) return 'info'
  return StatusMap[s]?.type || 'info'
}

function handlePreview(url: string) {
  emit('preview', url)
}

function getFileName(url: string) {
  const parts = url.split('/')
  return parts[parts.length - 1] || url
}
</script>

<style lang="scss" scoped>
.timeline-card {
  background: #fff;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  padding: 16px;
  box-shadow: 0 1px 2px rgba(0,0,0,0.03);
}

.timeline-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
  
  .action-text {
    font-size: 15px;
    color: var(--text-primary);
  }
  
  .operator {
    font-size: 13px;
    color: var(--text-secondary);
    display: flex;
    align-items: center;
    gap: 4px;
  }
}

.status-flow {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
  
  .arrow-icon {
    color: var(--text-secondary);
  }
}

.result-text, .remark-text, .reject-reason, .evidence-files {
  margin-bottom: 8px;
  font-size: 13px;
  line-height: 1.7;
  
  .label {
    color: var(--text-secondary);
  }
}

.evidence-files {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
}
</style>
