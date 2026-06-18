<template>
  <div v-if="detail" class="space-y-6">
    <div class="bg-white rounded-lg border border-gray-200 p-6">
      <div class="flex items-center justify-between mb-6">
        <div class="flex items-center gap-4">
          <h2 class="text-lg font-bold text-gray-900">{{ detail.guide_dispatch.group_no }}</h2>
          <StatusBadge :status="detail.guide_dispatch.status" />
          <ExpiryBadge :status="detail.guide_dispatch.expiry_status" />
          <div class="flex items-center gap-2 text-sm">
            <span class="text-gray-500">责任人：</span>
            <span class="font-medium text-gray-900">{{ detail.guide_dispatch.created_by_name || '-' }}</span>
            <ExpiryBadge v-if="detail.guide_dispatch.expiry_status !== 'normal'" :status="detail.guide_dispatch.expiry_status" class="ml-2" />
          </div>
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

      <div v-if="operationError" class="mb-6 p-4 rounded-lg border border-red-200 bg-red-50">
        <div class="flex items-start justify-between mb-3">
          <div class="flex items-center gap-2">
            <svg class="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <div>
              <p class="text-sm font-medium text-red-800">{{ errorTitle }}</p>
              <p class="text-xs text-red-600 mt-0.5">{{ errorSubtitle }}</p>
            </div>
          </div>
          <button
            class="text-red-400 hover:text-red-600 transition-colors"
            @click="emit('clearError')"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div v-if="operationError.errors && operationError.errors.length > 0" class="space-y-1.5">
          <p class="text-xs font-medium text-red-700">字段级错误：</p>
          <ul class="pl-5 list-disc space-y-0.5">
            <li v-for="fe in operationError.errors" :key="fe.field + fe.message" class="text-xs text-red-600">
              <span class="font-medium">{{ fe.field }}</span>：{{ fe.message }}
            </li>
          </ul>
        </div>
        <div v-if="operationError.message" class="text-xs text-red-700 mt-1">
          {{ operationError.message }}
        </div>
        <p class="text-xs text-red-500 mt-3">
          💡 失败原因已记录到下方「操作轨迹」，可向下查看详情
        </p>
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
        <h3 class="text-sm font-bold text-gray-800">导游信息</h3>
        <div class="grid grid-cols-2 gap-4">
          <div>
            <p class="text-xs text-gray-500">导游姓名</p>
            <p class="text-sm font-medium text-gray-900 mt-1">{{ detail.guide_dispatch.guide_name || '-' }}</p>
          </div>
          <div>
            <p class="text-xs text-gray-500">导游电话</p>
            <p class="text-sm font-medium text-gray-900 mt-1">{{ detail.guide_dispatch.guide_phone || '-' }}</p>
          </div>
          <div>
            <p class="text-xs text-gray-500">导游身份证号</p>
            <p class="text-sm font-medium text-gray-900 mt-1">{{ detail.dispatch_info?.guide_id_card || '-' }}</p>
          </div>
          <div>
            <p class="text-xs text-gray-500">导游证号</p>
            <p class="text-sm font-medium text-gray-900 mt-1">{{ detail.dispatch_info?.guide_license_no || '-' }}</p>
          </div>
          <div>
            <p class="text-xs text-gray-500">派遣日期</p>
            <p class="text-sm font-medium text-gray-900 mt-1">{{ detail.dispatch_info?.dispatch_date || '-' }}</p>
          </div>
        </div>
        <div>
          <p class="text-xs text-gray-500">派单备注</p>
          <p class="text-sm text-gray-900 mt-1">{{ detail.dispatch_info?.dispatch_remark || '-' }}</p>
        </div>

        <div class="border-t border-gray-200 pt-4 mt-4">
          <h3 class="text-sm font-bold text-gray-800 mb-3">派单信息</h3>
          <div class="grid grid-cols-2 gap-4">
            <div>
              <p class="text-xs text-gray-500">团号</p>
              <p class="text-sm font-medium text-gray-900 mt-1">{{ detail.guide_dispatch.group_no || '-' }}</p>
            </div>
            <div>
              <p class="text-xs text-gray-500">路线名称</p>
              <p class="text-sm font-medium text-gray-900 mt-1">{{ detail.guide_dispatch.route_name || '-' }}</p>
            </div>
            <div>
              <p class="text-xs text-gray-500">出发日期</p>
              <p class="text-sm font-medium text-gray-900 mt-1">{{ detail.guide_dispatch.departure_date || '-' }}</p>
            </div>
            <div>
              <p class="text-xs text-gray-500">返回日期</p>
              <p class="text-sm font-medium text-gray-900 mt-1">{{ detail.guide_dispatch.return_date || '-' }}</p>
            </div>
            <div>
              <p class="text-xs text-gray-500">游客人数</p>
              <p class="text-sm font-medium text-gray-900 mt-1">{{ detail.guide_dispatch.tourist_count || '-' }}</p>
            </div>
            <div>
              <p class="text-xs text-gray-500">截止日期</p>
              <p class="text-sm font-medium text-gray-900 mt-1">{{ detail.guide_dispatch.due_date || '-' }}</p>
            </div>
          </div>
        </div>

        <div class="border-t border-gray-200 pt-4 mt-4">
          <div class="flex items-center justify-between mb-3">
            <h3 class="text-sm font-bold text-gray-800">附件</h3>
            <span v-if="detail.attachments.length > 0" class="text-xs text-gray-400">{{ detail.attachments.length }} 个附件</span>
          </div>

          <div v-if="showUploadArea" class="mb-4">
            <div class="flex items-center gap-3">
              <label class="flex-1 flex items-center gap-2 px-3 py-2 border border-dashed border-gray-300 rounded-lg cursor-pointer hover:border-primary hover:bg-primary-50/30 transition-colors">
                <svg class="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                </svg>
                <span class="text-sm text-gray-500">{{ selectedFileName || '点击选择文件' }}</span>
                <input
                  type="file"
                  class="hidden"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.zip,.rar"
                  @change="handleFileSelect"
                />
              </label>
              <button
                class="px-4 py-2 bg-primary text-white rounded-lg text-sm hover:bg-primary-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                :disabled="!selectedFile || uploading"
                @click="handleUploadClick"
              >
                {{ uploading ? '上传中...' : '上传' }}
              </button>
            </div>
            <p class="text-xs text-gray-400 mt-1.5">
              支持 PDF/Word/Excel/图片/压缩包，单文件最大 10MB
            </p>
          </div>

          <div v-if="attachmentError" class="mb-4 p-3 rounded-lg border border-red-200 bg-red-50">
            <div class="flex items-start justify-between">
              <div class="flex items-start gap-2">
                <svg class="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <div>
                  <p class="text-xs font-medium text-red-800">{{ attachmentErrorTitle }}</p>
                  <div v-if="attachmentError.errors && attachmentError.errors.length > 0" class="mt-1.5 space-y-0.5">
                    <p v-for="fe in attachmentError.errors" :key="fe.field + fe.message" class="text-xs text-red-600">
                      · {{ fe.message }}
                    </p>
                  </div>
                  <p v-if="attachmentError.message && (!attachmentError.errors || attachmentError.errors.length === 0)" class="text-xs text-red-600 mt-1">
                    {{ attachmentError.message }}
                  </p>
                  <p class="text-xs text-red-400 mt-1.5">
                    💡 失败原因已写入下方操作轨迹
                  </p>
                </div>
              </div>
              <button
                class="text-red-400 hover:text-red-600 transition-colors"
                @click="emit('clearAttachmentError')"
              >
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>

          <div v-if="detail.attachments.length > 0" class="flex flex-wrap gap-2">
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
          <div v-else class="py-3 text-center">
            <p class="text-xs text-gray-400">暂无附件</p>
          </div>
        </div>

        <div v-if="detail.guide_dispatch.status === 'pending_correction'" class="mt-6 pt-4 border-t border-gray-200">
          <div class="flex items-center justify-between">
            <div>
              <p class="text-sm font-medium text-gray-900">补正入口</p>
              <p class="text-xs text-gray-500 mt-1">补充缺失的必填字段后提交复核</p>
            </div>
            <NuxtLink
              :to="`/dispatch/${detail.guide_dispatch.id}/edit`"
              class="px-4 py-2 bg-accent text-white rounded text-sm hover:opacity-90 transition-opacity"
            >
              去补正
            </NuxtLink>
          </div>
        </div>
      </div>

      <div v-if="activeTab === 'confirmation'" class="space-y-4">
        <div v-if="!detail.itinerary_confirmation" class="py-12 text-center">
          <svg class="w-12 h-12 mx-auto text-gray-300 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <p class="text-gray-500 text-sm">暂未确认</p>
        </div>
        <div v-else class="grid grid-cols-2 gap-4">
          <div>
            <p class="text-xs text-gray-500">确认日期</p>
            <p class="text-sm font-medium text-gray-900 mt-1">{{ detail.itinerary_confirmation.confirmation_date || '-' }}</p>
          </div>
          <div>
            <p class="text-xs text-gray-500">确认人</p>
            <p class="text-sm font-medium text-gray-900 mt-1">{{ detail.itinerary_confirmation.confirmed_by || '-' }}</p>
          </div>
          <div>
            <p class="text-xs text-gray-500">是否确认</p>
            <p class="text-sm font-medium mt-1" :class="detail.itinerary_confirmation.is_confirmed ? 'text-green-600' : 'text-gray-500'">
              {{ detail.itinerary_confirmation.is_confirmed ? '已确认' : '未确认' }}
            </p>
          </div>
        </div>
        <div v-if="detail.itinerary_confirmation">
          <p class="text-xs text-gray-500">确认备注</p>
          <p class="text-sm text-gray-900 mt-1">{{ detail.itinerary_confirmation.confirmation_remark || '-' }}</p>
        </div>
      </div>

      <div v-if="activeTab === 'evaluation'" class="space-y-4">
        <div v-if="!detail.post_evaluation" class="py-12 text-center">
          <svg class="w-12 h-12 mx-auto text-gray-300 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
          </svg>
          <p class="text-gray-500 text-sm">暂未评价</p>
        </div>
        <div v-else class="grid grid-cols-2 gap-4">
          <div>
            <p class="text-xs text-gray-500">评价日期</p>
            <p class="text-sm font-medium text-gray-900 mt-1">{{ detail.post_evaluation.evaluation_date || '-' }}</p>
          </div>
          <div>
            <p class="text-xs text-gray-500">评价人</p>
            <p class="text-sm font-medium text-gray-900 mt-1">{{ detail.post_evaluation.evaluator || '-' }}</p>
          </div>
          <div class="col-span-2">
            <p class="text-xs text-gray-500">评价分数</p>
            <div class="flex items-center gap-2 mt-1">
              <div class="flex">
                <svg
                  v-for="i in 5"
                  :key="i"
                  class="w-5 h-5"
                  :class="i <= detail.post_evaluation.evaluation_score ? 'text-yellow-400' : 'text-gray-300'"
                  fill="currentColor"
                  viewBox="0 0 20 20"
                >
                  <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                </svg>
              </div>
              <span class="text-sm font-medium text-gray-900">{{ detail.post_evaluation.evaluation_score }} 分</span>
            </div>
          </div>
        </div>
        <div v-if="detail.post_evaluation">
          <p class="text-xs text-gray-500">评价内容</p>
          <p class="text-sm text-gray-900 mt-1">{{ detail.post_evaluation.evaluation_content || '-' }}</p>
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
import type { DispatchDetailResponse, ApiErrorResponse } from '~/types'
import { useAuthStore } from '~/stores/auth'
import StatusBadge from '~/components/StatusBadge.vue'
import ExpiryBadge from '~/components/ExpiryBadge.vue'
import AuditTimeline from '~/components/AuditTimeline.vue'

const props = defineProps<{
  detail: DispatchDetailResponse
  operationError: ApiErrorResponse | null
  attachmentError: ApiErrorResponse | null
}>()

const emit = defineEmits<{
  submit: []
  review: []
  confirm: []
  return: []
  clearError: []
  uploadAttachment: [file: File]
  clearAttachmentError: []
}>()

const authStore = useAuthStore()
const activeTab = ref('dispatch')
const selectedFile = ref<File | null>(null)
const uploading = ref(false)

const tabs = [
  { key: 'dispatch', label: '导游派遣' },
  { key: 'confirmation', label: '行程确认' },
  { key: 'evaluation', label: '团后评价' }
]

const selectedFileName = computed(() => selectedFile.value?.name || '')

const showUploadArea = computed(() =>
  props.detail.guide_dispatch.status === 'pending_correction' && authStore.userRole === 'ops_specialist'
)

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

const errorTitle = computed(() => {
  const map: Record<string, string> = {
    validation_error: '字段校验失败',
    auth_error: '认证失败',
    permission_error: '权限不足',
    state_conflict: '状态冲突',
    not_found: '数据不存在',
    internal_error: '系统错误',
    business_error: '操作异常'
  }
  return map[props.operationError?.type || ''] || '操作失败'
})

const errorSubtitle = computed(() => {
  const map: Record<string, string> = {
    validation_error: '请检查并修正以下字段后重试',
    auth_error: '登录状态已失效，请重新登录',
    permission_error: '当前账号不具备该操作权限',
    state_conflict: '派单状态已变化，无法执行该操作',
    not_found: '派单数据不存在或已被删除',
    internal_error: '系统异常，请稍后重试或联系管理员',
    business_error: '请求参数有误，请检查后重试'
  }
  return map[props.operationError?.type || ''] || '请查看下方详细原因'
})

const attachmentErrorTitle = computed(() => {
  const map: Record<string, string> = {
    validation_error: '附件校验失败',
    permission_error: '无上传权限',
    state_conflict: '当前状态禁止上传',
    not_found: '派单不存在',
    internal_error: '上传异常',
    auth_error: '认证失败',
    business_error: '上传参数异常'
  }
  return map[props.attachmentError?.type || ''] || '附件上传失败'
})

function handleFileSelect(e: Event) {
  const input = e.target as HTMLInputElement
  selectedFile.value = input.files?.[0] || null
}

function handleUploadClick() {
  if (!selectedFile.value || uploading.value) return
  uploading.value = true
  emit('uploadAttachment', selectedFile.value)
  selectedFile.value = null
}

function handleSubmit() { emit('submit') }
function handleReview() { emit('review') }
function handleConfirm() { emit('confirm') }
function handleReturn() { emit('return') }
</script>
