<template>
  <div v-if="detail" class="space-y-6">
    <div class="bg-white rounded-lg border border-gray-200 p-6">
      <div class="flex items-center justify-between mb-6">
        <div class="flex items-center gap-4">
          <h2 class="text-lg font-bold text-gray-900">{{ detail.guide_dispatch.group_no }}</h2>
          <StatusBadge :status="detail.guide_dispatch.status" />
          <ExpiryBadge :status="detail.guide_dispatch.expiry_status" />
        </div>
        <div class="flex gap-2">
          <button
            v-if="showSubmitBtn"
            class="px-4 py-2 bg-primary text-white rounded text-sm hover:bg-primary-600 transition-colors"
            @click="handleSubmit"
          >
            提交
          </button>
          <NuxtLink
            v-if="showEditBtn"
            :to="`/dispatch/${detail.guide_dispatch.id}/edit`"
            class="px-4 py-2 border border-accent text-accent rounded text-sm hover:bg-accent/10 transition-colors"
          >
            编辑
          </NuxtLink>
          <button
            v-if="showReviewBtn"
            class="px-4 py-2 bg-status-completed text-white rounded text-sm hover:opacity-90 transition-colors"
            @click="handleReview"
          >
            复核通过
          </button>
          <button
            v-if="showConfirmBtn"
            class="px-4 py-2 bg-status-completed text-white rounded text-sm hover:opacity-90 transition-colors"
            @click="handleConfirm"
          >
            确认办结
          </button>
          <button
            v-if="showReturnBtn"
            class="px-4 py-2 border border-expiry-overdue text-expiry-overdue rounded text-sm hover:bg-red-50 transition-colors"
            @click="handleReturn"
          >
            退回补正
          </button>
        </div>
      </div>

      <div class="border-b border-gray-200 mb-6">
        <nav class="flex -mb-px">
          <button
            v-for="tab in tabs"
            :key="tab.key"
            class="px-4 py-3 text-sm font-medium border-b-2 transition-colors"
            :class="activeTab === tab.key
              ? 'border-primary text-primary'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'"
            @click="activeTab = tab.key"
          >
            {{ tab.label }}
          </button>
        </nav>
      </div>

      <div v-if="activeTab === 'dispatch'" class="space-y-4">
        <div class="grid grid-cols-2 gap-4">
          <div>
            <p class="text-xs text-gray-500">导游姓名</p>
            <p class="text-sm font-medium text-gray-900 mt-1">{{ detail.dispatch_info?.guide_name || '-' }}</p>
          </div>
          <div>
            <p class="text-xs text-gray-500">导游电话</p>
            <p class="text-sm font-medium text-gray-900 mt-1">{{ detail.dispatch_info?.guide_phone || '-' }}</p>
          </div>
          <div>
            <p class="text-xs text-gray-500">导游身份证号</p>
            <p class="text-sm font-medium text-gray-900 mt-1">{{ detail.dispatch_info?.guide_id_card || '-' }}</p>
          </div>
          <div>
            <p class="text-xs text-gray-500">导游证号</p>
            <p class="text-sm font-medium text-gray-900 mt-1">{{ detail.dispatch_info?.guide_license_no || '-' }}</p>
          </div>
        </div>
        <div>
          <p class="text-xs text-gray-500">派单备注</p>
          <p class="text-sm text-gray-900 mt-1">{{ detail.dispatch_info?.dispatch_remark || '-' }}</p>
        </div>
        <div v-if="detail.attachments.length > 0">
          <p class="text-xs text-gray-500 mb-2">附件</p>
          <div class="flex flex-wrap gap-2">
            <a
              v-for="att in detail.attachments"
              :key="att.id"
              :href="att.file_path"
              target="_blank"
              class="inline-flex items-center gap-1 px-3 py-1.5 bg-gray-100 rounded text-xs text-gray-700 hover:bg-gray-200 transition-colors"
            >
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
              </svg>
              {{ att.file_name }}
            </a>
          </div>
        </div>
      </div>

      <div v-if="activeTab === 'confirmation'" class="space-y-4">
        <div class="grid grid-cols-2 gap-4">
          <div>
            <p class="text-xs text-gray-500">路线名称</p>
            <p class="text-sm font-medium text-gray-900 mt-1">{{ detail.itinerary_confirmation?.route_name || detail.guide_dispatch.route_name }}</p>
          </div>
          <div>
            <p class="text-xs text-gray-500">游客人数</p>
            <p class="text-sm font-medium text-gray-900 mt-1">{{ detail.itinerary_confirmation?.tourist_count || detail.guide_dispatch.tourist_count }}</p>
          </div>
          <div>
            <p class="text-xs text-gray-500">出发日期</p>
            <p class="text-sm font-medium text-gray-900 mt-1">{{ detail.itinerary_confirmation?.departure_date || detail.guide_dispatch.departure_date }}</p>
          </div>
          <div>
            <p class="text-xs text-gray-500">返回日期</p>
            <p class="text-sm font-medium text-gray-900 mt-1">{{ detail.itinerary_confirmation?.return_date || detail.guide_dispatch.return_date }}</p>
          </div>
        </div>
      </div>

      <div v-if="activeTab === 'evaluation'" class="space-y-4">
        <div class="grid grid-cols-2 gap-4">
          <div>
            <p class="text-xs text-gray-500">当前阶段</p>
            <p class="text-sm font-medium text-gray-900 mt-1">{{ stageLabel }}</p>
          </div>
          <div>
            <p class="text-xs text-gray-500">截止日期</p>
            <p class="text-sm font-medium text-gray-900 mt-1">{{ detail.guide_dispatch.due_date }}</p>
          </div>
        </div>
        <div v-if="detail.post_evaluation">
          <div>
            <p class="text-xs text-gray-500">评价备注</p>
            <p class="text-sm text-gray-900 mt-1">{{ detail.post_evaluation.evaluation_remark || '-' }}</p>
          </div>
          <div v-if="detail.post_evaluation.evaluation_score !== null" class="mt-2">
            <p class="text-xs text-gray-500">评分</p>
            <p class="text-sm font-medium text-gray-900 mt-1">{{ detail.post_evaluation.evaluation_score }}</p>
          </div>
        </div>
      </div>
    </div>

    <div class="bg-white rounded-lg border border-gray-200 p-6">
      <h3 class="text-base font-bold text-gray-900 mb-4">操作轨迹</h3>
      <AuditTimeline :trails="detail.audit_trails || []" />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { DispatchDetailResponse } from '~/types'
import { useAuthStore } from '~/stores/auth'
import StatusBadge from '~/components/StatusBadge.vue'
import ExpiryBadge from '~/components/ExpiryBadge.vue'
import AuditTimeline from '~/components/AuditTimeline.vue'

const props = defineProps<{
  detail: DispatchDetailResponse
}>()

const emit = defineEmits<{
  submit: []
  review: []
  confirm: []
  return: []
}>()

const authStore = useAuthStore()
const activeTab = ref('dispatch')

const tabs = [
  { key: 'dispatch', label: '导游派遣' },
  { key: 'confirmation', label: '行程确认' },
  { key: 'evaluation', label: '团后评价' }
]

const stageLabel = computed(() => {
  const map: Record<string, string> = {
    dispatch: '导游派遣',
    confirmation: '行程确认',
    evaluation: '团后评价'
  }
  return map[props.detail.guide_dispatch.current_stage] || props.detail.guide_dispatch.current_stage
})

const showSubmitBtn = computed(() =>
  props.detail.guide_dispatch.status === 'pending_correction' && authStore.userRole === 'ops_specialist'
)
const showEditBtn = computed(() =>
  props.detail.guide_dispatch.status === 'pending_correction' && authStore.userRole === 'ops_specialist'
)
const showReviewBtn = computed(() =>
  props.detail.guide_dispatch.status === 'under_review' && authStore.userRole === 'guide_supervisor'
)
const showConfirmBtn = computed(() =>
  props.detail.guide_dispatch.status === 'under_review' && props.detail.guide_dispatch.current_stage === 'evaluation' && authStore.userRole === 'ops_manager'
)
const showReturnBtn = computed(() => {
  if (props.detail.guide_dispatch.status !== 'under_review') return false
  return authStore.userRole === 'guide_supervisor' || authStore.userRole === 'ops_manager'
})

function handleSubmit() { emit('submit') }
function handleReview() { emit('review') }
function handleConfirm() { emit('confirm') }
function handleReturn() { emit('return') }
</script>
