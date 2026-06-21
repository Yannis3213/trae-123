<template>
  <el-timeline>
    <el-timeline-item
      v-for="item in trails"
      :key="item.id"
      :timestamp="item.created_at"
      :type="timelineType(item)"
      :icon="timelineIcon(item)"
      placement="top"
      :hollow="isVersionConflict(item.exception_reason)"
    >
      <div
        class="rounded-lg p-4 shadow-sm border"
        :style="cardStyle(item)"
      >
        <div class="flex flex-wrap items-center gap-2 mb-2">
          <el-tag
            :type="badgeType(item)"
            size="small"
            effect="dark"
            round
          >
            {{ actionLabelWithPrefix(item) }}
          </el-tag>

          <el-tag
            v-if="isVersionConflict(item.exception_reason)"
            type="warning"
            size="small"
            effect="light"
            class="ml-1"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5 inline-block mr-1" viewBox="0 0 20 20" fill="currentColor">
              <path fill-rule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
            </svg>
            版本冲突
          </el-tag>

          <el-tag
            v-if="item.action === 'batch_advance' && item.exception_reason && !isVersionConflict(item.exception_reason)"
            type="danger"
            size="small"
            effect="light"
            class="ml-1"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5 inline-block mr-1" viewBox="0 0 20 20" fill="currentColor">
              <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clip-rule="evenodd" />
            </svg>
            失败原因
          </el-tag>

          <el-tag
            v-if="hasVersionInException(item.exception_reason)"
            type="info"
            size="small"
            effect="plain"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5 inline-block mr-1" viewBox="0 0 20 20" fill="currentColor">
              <path fill-rule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4z" clip-rule="evenodd" />
            </svg>
            客户端版本
          </el-tag>

          <span class="text-sm font-medium" style="color: #1B2A4A;">{{ item.operator }}</span>
          <span class="text-xs" style="color: #6B7280;">({{ item.operator_role }})</span>
        </div>

        <div class="text-sm mb-2" style="color: #374151;">
          <span class="font-mono font-semibold mr-2" style="color: #1B2A4A;">{{ item.form_no }}</span>
          <span>：</span>
          <span v-if="item.from_status" class="inline-block">
            <el-tag size="small" effect="plain" type="info">
              {{ statusLabel(item.from_status) }}
            </el-tag>
          </span>
          <span v-if="item.from_status && item.to_status" class="mx-2 inline-flex items-center" style="color: #9CA3AF;">
            <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
            </svg>
          </span>
          <span v-if="item.to_status" class="inline-block">
            <el-tag size="small" effect="light" :type="toStatusTagType(item.to_status)">
              {{ statusLabel(item.to_status) }}
            </el-tag>
          </span>
        </div>

        <div v-if="item.evidence_ids" class="text-xs mb-2" style="color: #6B7280;">
          <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5 inline-block mr-1" viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd" d="M8 4a3 3 0 00-3 3v4a5 5 0 0010 0V7a1 1 0 112 0v4a7 7 0 11-14 0V7a5 5 0 0110 0v4a3 3 0 11-6 0V7a1 1 0 012 0v4a1 1 0 102 0V7a3 3 0 00-3-3z" clip-rule="evenodd" />
          </svg>
          证据编号：<span class="font-mono">{{ item.evidence_ids }}</span>
        </div>

        <div
          v-if="item.exception_reason"
          class="mt-2 text-xs rounded-lg px-3 py-2 border flex items-start gap-2"
          :style="exceptionStyle(item.exception_reason)"
        >
          <svg
            v-if="isVersionConflict(item.exception_reason)"
            xmlns="http://www.w3.org/2000/svg"
            class="w-4 h-4 flex-shrink-0 mt-0.5"
            :style="{ color: '#D97706' }"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            stroke-width="2"
          >
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <svg
            v-else
            xmlns="http://www.w3.org/2000/svg"
            class="w-4 h-4 flex-shrink-0 mt-0.5"
            :style="{ color: '#DC2626' }"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            stroke-width="2"
          >
            <path stroke-linecap="round" stroke-linejoin="round" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <div>
            <span class="font-semibold" :style="exceptionLabelColor(item.exception_reason)">
              {{ isVersionConflict(item.exception_reason) ? '[版本冲突]' : '[失败原因]' }}
            </span>
            <span class="ml-1">{{ item.exception_reason }}</span>
          </div>
        </div>
      </div>
    </el-timeline-item>
  </el-timeline>
  <el-empty v-if="!trails.length" description="暂无审计记录" />
</template>

<script setup lang="ts">
import type { AuditTrail, AuditAction, FormStatus } from '@/types'
import { ACTION_LABELS, STATUS_LABELS } from '@/types'
import type { Component } from 'vue'

defineProps<{
  trails: AuditTrail[]
}>()

function statusLabel(status: string): string {
  return STATUS_LABELS[status as FormStatus] || status
}

function toStatusTagType(status: string): string {
  const map: Record<string, string> = {
    draft: 'info',
    pending_rectify: 'warning',
    rectifying: '',
    pending_process: 'warning',
    processing: '',
    pending_review: 'warning',
    reviewing: '',
    archived: 'success',
    rejected: 'danger',
  }
  return map[status] || 'info'
}

function actionLabel(action: AuditAction) {
  return ACTION_LABELS[action] || action
}

function isVersionConflict(reason: string): boolean {
  if (!reason) return false
  const lower = reason.toLowerCase()
  return lower.includes('版本冲突') ||
    lower.includes('version_conflict') ||
    lower.includes('version conflict') ||
    (lower.includes('版本') && (lower.includes('冲突') || lower.includes('不一致') || lower.includes('过期') || lower.includes('旧版本')))
}

function hasVersionInException(reason: string): boolean {
  if (!reason) return false
  return reason.includes('客户端版本') || reason.includes('版本')
}

function actionLabelWithPrefix(item: AuditTrail): string {
  const base = actionLabel(item.action)
  if (!item.exception_reason) return base
  if (isVersionConflict(item.exception_reason)) {
    return `[版本冲突] ${base}`
  }
  if (item.action === 'batch_advance') {
    return `[失败原因] ${base}`
  }
  return base
}

function cardStyle(item: AuditTrail): Record<string, string> {
  if (item.exception_reason && isVersionConflict(item.exception_reason)) {
    return {
      background: 'linear-gradient(135deg, #FFFBEB 0%, #FEF3C7 100%)',
      borderColor: '#FCD34D',
    }
  }
  if (item.exception_reason) {
    return {
      background: 'linear-gradient(135deg, #FEF2F2 0%, #FEE2E2 100%)',
      borderColor: '#FCA5A5',
    }
  }
  if (item.action === 'batch_advance') {
    return {
      background: '#EFF6FF',
      borderColor: '#BFDBFE',
    }
  }
  return {
    background: '#FFFFFF',
    borderColor: '#F3F4F6',
  }
}

function exceptionStyle(reason: string): Record<string, string> {
  if (isVersionConflict(reason)) {
    return {
      background: '#FFFBEB',
      borderColor: '#FBBF24',
      color: '#92400E',
    }
  }
  return {
    background: '#FEF2F2',
    borderColor: '#FCA5A5',
    color: '#991B1B',
  }
}

function exceptionLabelColor(reason: string): string {
  if (isVersionConflict(reason)) {
    return '#D97706'
  }
  return '#DC2626'
}

function badgeType(item: AuditTrail): string {
  if (item.exception_reason && isVersionConflict(item.exception_reason)) {
    return 'warning'
  }
  if (item.exception_reason) {
    return 'danger'
  }
  return timelineActionType(item.action)
}

function timelineActionType(action: AuditAction): string {
  const map: Record<AuditAction, string> = {
    create: 'info',
    rectify: 'warning',
    process: 'primary',
    review: 'success',
    reject: 'danger',
    batch_import: 'warning',
    batch_advance: 'primary',
  }
  return map[action] || 'info'
}

function timelineType(item: AuditTrail): string {
  if (item.exception_reason && isVersionConflict(item.exception_reason)) {
    return 'warning'
  }
  if (item.exception_reason) {
    return 'danger'
  }
  return timelineActionType(item.action)
}

function timelineIcon(item: AuditTrail): Component | null {
  if (item.exception_reason && isVersionConflict(item.exception_reason)) {
    return null
  }
  if (item.exception_reason) {
    return null
  }
  return null
}
</script>

<style scoped>
:deep(.el-timeline-item__wrapper) {
  padding-bottom: 24px;
}
:deep(.el-timeline-item__timestamp) {
  color: #6B7280;
  font-size: 12px;
  font-weight: 500;
}
:deep(.el-timeline-item__node--warning) {
  background-color: #F59E0B;
  border-color: #F59E0B;
}
:deep(.el-timeline-item__node--danger) {
  background-color: #EF4444;
  border-color: #EF4444;
}
:deep(.el-timeline-item__node--primary) {
  background-color: #1B2A4A;
  border-color: #1B2A4A;
}
:deep(.el-timeline-item__tail) {
  background-color: #E5E7EB;
}
</style>
