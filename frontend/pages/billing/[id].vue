<template>
  <div>
    <div v-if="loading" class="flex justify-center py-16">
      <div class="inline-block animate-spin rounded-full h-12 w-12 border-4 border-blue-600 border-t-transparent"></div>
    </div>

    <div v-else-if="currentItem">
      <div class="mb-6">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-4">
            <button @click="navigateTo('/')" class="text-gray-500 hover:text-gray-700">
              <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
              </svg>
            </button>
            <div>
              <h2 class="text-xl font-bold text-gray-900">{{ currentItem.order_no }}</h2>
              <p class="text-sm text-gray-500">{{ currentItem.station_name }} · {{ ChangeTypeMap[currentItem.change_type] || currentItem.change_type }}</p>
            </div>
          </div>
          <div class="flex items-center gap-3">
            <span :class="['status-badge text-sm', StatusMap[currentItem.status].color]">
              {{ StatusMap[currentItem.status].label }}
            </span>
            <span v-if="currentItem.expiration_warning" class="text-sm" :class="{ 'text-red-600 font-medium': currentItem.is_overdue, 'text-orange-600': !currentItem.is_overdue && currentItem.expiration_warning }">
              {{ currentItem.expiration_warning }}
            </span>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-3 gap-6 mb-6">
        <div class="card p-6">
          <div class="flex items-center gap-3 mb-4">
            <div class="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center">
              <svg class="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </div>
            <div>
              <h3 class="font-semibold">基本信息</h3>
              <p class="text-xs text-gray-500">单据核心数据</p>
            </div>
          </div>
          <div class="space-y-3 text-sm">
            <div class="flex justify-between">
              <span class="text-gray-500">站点名称</span>
              <span class="font-medium">{{ currentItem.station_name }}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-gray-500">充电桩号</span>
              <span class="font-medium">{{ currentItem.charger_no }}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-gray-500">变更类型</span>
              <span class="font-medium">{{ ChangeTypeMap[currentItem.change_type] || currentItem.change_type }}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-gray-500">电价调整</span>
              <span>
                <span class="text-red-500 font-medium">{{ currentItem.old_rate }}</span>
                <span class="mx-1 text-gray-400">→</span>
                <span class="text-green-500 font-medium">{{ currentItem.new_rate }}</span>
                <span class="text-gray-500 ml-1">元/度</span>
              </span>
            </div>
            <div class="flex justify-between">
              <span class="text-gray-500">生效日期</span>
              <span class="font-medium">{{ formatDate(currentItem.effective_date) }}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-gray-500">版本号</span>
              <span class="font-mono text-gray-600">v{{ currentItem.version }}</span>
            </div>
          </div>
        </div>

        <div class="card p-6">
          <div class="flex items-center gap-3 mb-4">
            <div class="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center">
              <svg class="w-5 h-5 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
            </div>
            <div>
              <h3 class="font-semibold">处理流程</h3>
              <p class="text-xs text-gray-500">当前处理节点</p>
            </div>
          </div>
          <div class="space-y-3 text-sm">
            <div class="flex justify-between">
              <span class="text-gray-500">创建人</span>
              <div class="flex items-center gap-2">
                <div class="w-6 h-6 rounded-full bg-gray-200 flex items-center justify-center text-xs">
                  {{ currentItem.created_by_name?.charAt(0) }}
                </div>
                <span class="font-medium">{{ currentItem.created_by_name }}</span>
              </div>
            </div>
            <div class="flex justify-between">
              <span class="text-gray-500">当前处理人</span>
              <div class="flex items-center gap-2">
                <div class="w-6 h-6 rounded-full bg-blue-100 flex items-center justify-center text-xs text-blue-600">
                  {{ currentItem.current_handler_name?.charAt(0) }}
                </div>
                <span class="font-medium">{{ currentItem.current_handler_name }}</span>
                <span :class="['badge text-xs', RoleMap[currentItem.current_handler_role].color]">
                  {{ RoleMap[currentItem.current_handler_role].label }}
                </span>
              </div>
            </div>
            <div class="flex justify-between">
              <span class="text-gray-500">核验截止</span>
              <span :class="{ 'text-red-600 font-medium': isVerifyOverdue }">
                {{ formatDate(currentItem.verify_deadline) }}
              </span>
            </div>
            <div class="flex justify-between">
              <span class="text-gray-500">复核截止</span>
              <span :class="{ 'text-red-600 font-medium': isReviewOverdue }">
                {{ formatDate(currentItem.review_deadline) }}
              </span>
            </div>
            <div class="flex justify-between">
              <span class="text-gray-500">创建时间</span>
              <span>{{ formatDateTime(currentItem.created_at) }}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-gray-500">更新时间</span>
              <span>{{ formatDateTime(currentItem.updated_at) }}</span>
            </div>
          </div>
        </div>

        <div class="card p-6">
          <div class="flex items-center gap-3 mb-4">
            <div class="w-10 h-10 rounded-full bg-orange-100 flex items-center justify-center">
              <svg class="w-5 h-5 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <div>
              <h3 class="font-semibold">变更原因</h3>
              <p class="text-xs text-gray-500">申请说明</p>
            </div>
          </div>
          <div class="text-sm text-gray-700 bg-gray-50 p-4 rounded-lg">
            {{ currentItem.reason || '暂无说明' }}
          </div>
          <div v-if="currentItem.remarks" class="mt-4">
            <p class="text-xs text-gray-500 mb-2">备注信息</p>
            <div class="text-sm text-gray-700 bg-blue-50 p-4 rounded-lg">
              {{ currentItem.remarks }}
            </div>
          </div>
        </div>
      </div>

      <div v-if="canHandle" class="card p-6 mb-6 bg-gradient-to-r from-blue-50 to-purple-50 border-blue-200">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center">
              <svg class="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <div>
              <h3 class="font-semibold text-gray-900">待办理事项</h3>
              <p class="text-sm text-gray-600">
                {{ handleHint }}
              </p>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <button
              v-if="currentItem.status === 'to_verify'"
              @click="showVerifyModal = true"
              class="btn btn-success"
            >
              核验通过
            </button>
            <button
              v-if="currentItem.status === 'to_verify'"
              @click="showVerifyFailModal = true"
              class="btn btn-danger"
            >
              核验失败
            </button>
            <button
              v-if="currentItem.status === 'to_review'"
              @click="showReviewModal = true"
              class="btn btn-success"
            >
              复核通过
            </button>
            <button
              v-if="currentItem.status === 'to_review'"
              @click="showReviewFailModal = true"
              class="btn btn-danger"
            >
              复核失败
            </button>
            <button
              v-if="currentItem.status === 'verify_fail'"
              @click="showReturnModal = true"
              class="btn btn-warning"
            >
              重新提交核验
            </button>
            <button
              v-if="currentItem.status === 'review_fail'"
              @click="showReturnModal = true"
              class="btn btn-warning"
            >
              重新提交复核
            </button>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-6 mb-6">
        <div class="card">
          <div class="px-6 py-4 border-b border-gray-200">
            <h3 class="font-semibold flex items-center gap-2">
              <svg class="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
              </svg>
              附件证据
              <span class="text-sm text-gray-500 font-normal">({{ attachments.length }})</span>
            </h3>
          </div>
          <div class="p-6">
            <div v-if="attachments.length === 0" class="text-center py-8 text-gray-500">
              暂无附件
            </div>
            <div v-else class="space-y-3">
              <div
                v-for="att in attachments"
                :key="att.id"
                class="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
              >
                <div class="flex items-center gap-3">
                  <div class="w-10 h-10 rounded-lg bg-white border border-gray-200 flex items-center justify-center">
                    <svg class="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                  </div>
                  <div>
                    <p class="font-medium text-sm">{{ att.file_name }}</p>
                    <p class="text-xs text-gray-500">
                      <span class="badge text-xs bg-blue-100 text-blue-800">{{ att.evidence_type_display || getEvidenceDisplayName(att.evidence_type) }}</span>
                      <span class="ml-2">{{ formatFileSize(att.file_size) }}</span>
                      <span class="ml-2">{{ att.uploaded_by_name }}</span>
                    </p>
                  </div>
                </div>
                <span class="text-xs text-gray-400">{{ formatDateTime(att.uploaded_at) }}</span>
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="px-6 py-4 border-b border-gray-200">
            <h3 class="font-semibold flex items-center gap-2">
              <svg class="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              异常原因
              <span class="text-sm text-gray-500 font-normal">({{ exceptionReasons.length }})</span>
            </h3>
          </div>
          <div class="p-6">
            <div v-if="exceptionReasons.length === 0" class="text-center py-8 text-gray-500">
              暂无异常记录
            </div>
            <div v-else class="space-y-3">
              <div
                v-for="ex in exceptionReasons"
                :key="ex.id"
                class="p-4 rounded-lg border"
                :class="ex.is_resolved ? 'border-green-200 bg-green-50' : 'border-red-200 bg-red-50'"
              >
                <div class="flex items-start justify-between mb-2">
                  <div class="flex items-center gap-2">
                    <span class="badge text-xs" :class="ex.is_resolved ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'">
                      {{ ex.is_resolved ? '已解决' : '未解决' }}
                    </span>
                    <span class="text-xs font-mono text-gray-500">{{ ex.exception_code }}</span>
                  </div>
                  <span class="text-xs text-gray-400">{{ formatDateTime(ex.reported_at) }}</span>
                </div>
                <p class="text-sm font-medium">{{ getExceptionTypeDisplay(ex.exception_type) }}</p>
                <p class="text-sm text-gray-600 mt-1">{{ ex.description }}</p>
                <p class="text-xs text-gray-500 mt-2">
                  上报人：{{ ex.reported_by_name }}
                  <span v-if="ex.is_resolved" class="ml-4">解决时间：{{ formatDateTime(ex.resolved_at || '') }}</span>
                </p>
                <div v-if="ex.is_resolved && ex.resolution" class="mt-2 p-2 bg-white rounded text-sm text-gray-700">
                  <span class="text-gray-500">解决方案：</span>{{ ex.resolution }}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-6">
        <div class="card">
          <div class="px-6 py-4 border-b border-gray-200">
            <h3 class="font-semibold flex items-center gap-2">
              <svg class="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
              处理记录
            </h3>
          </div>
          <div class="p-6">
            <div v-if="processingRecords.length === 0" class="text-center py-8 text-gray-500">
              暂无处理记录
            </div>
            <div v-else class="relative">
              <div class="absolute left-4 top-0 bottom-0 w-0.5 bg-gray-200"></div>
              <div class="space-y-6">
                <div
                  v-for="(record, index) in processingRecords"
                  :key="record.id"
                  class="relative pl-10"
                >
                  <div class="absolute left-0 top-1 w-8 h-8 rounded-full flex items-center justify-center"
                    :class="index === 0 ? 'bg-blue-100 text-blue-600' : 'bg-gray-100 text-gray-500'"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <div class="bg-gray-50 p-4 rounded-lg">
                    <div class="flex items-center justify-between mb-2">
                      <div class="flex items-center gap-2">
                        <span class="font-medium text-sm">{{ record.action }}</span>
                        <span :class="['badge text-xs', StatusMap[record.to_status].color]">
                          {{ StatusMap[record.to_status].label }}
                        </span>
                      </div>
                      <span class="text-xs text-gray-400">{{ formatDateTime(record.processed_at) }}</span>
                    </div>
                    <div class="flex items-center gap-2 text-xs text-gray-500 mb-2">
                      <span>{{ record.operator_name }}</span>
                      <span>·</span>
                      <span>{{ RoleMap[record.operator_role].label }}</span>
                      <span>·</span>
                      <span>v{{ record.version }}</span>
                      <span v-if="record.processing_time_seconds > 0">
                        · 处理耗时 {{ record.processing_time_seconds }}秒
                      </span>
                    </div>
                    <p v-if="record.comments" class="text-sm text-gray-700">{{ record.comments }}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="px-6 py-4 border-b border-gray-200">
            <h3 class="font-semibold flex items-center gap-2">
              <svg class="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
              审计轨迹
            </h3>
          </div>
          <div class="p-6">
            <div v-if="auditTrails.length === 0" class="text-center py-8 text-gray-500">
              暂无审计记录
            </div>
            <div v-else class="space-y-3">
              <div
                v-for="trail in auditTrails"
                :key="trail.id"
                class="p-3 bg-gray-50 rounded-lg"
              >
                <div class="flex items-center justify-between mb-1">
                  <div class="flex items-center gap-2">
                    <span class="font-medium text-sm">{{ trail.action }}</span>
                    <span :class="['badge text-xs', StatusMap[trail.status].color]">
                      {{ StatusMap[trail.status].label }}
                    </span>
                  </div>
                  <span class="text-xs text-gray-400">{{ formatDateTime(trail.operated_at) }}</span>
                </div>
                <div class="flex items-center gap-2 text-xs text-gray-500">
                  <span>{{ trail.operator_name }}</span>
                  <span>·</span>
                  <span>{{ RoleMap[trail.operator_role].label }}</span>
                  <span v-if="trail.ip_address">·</span>
                  <span v-if="trail.ip_address" class="font-mono">{{ trail.ip_address }}</span>
                </div>
                <p v-if="trail.remarks" class="text-sm text-gray-700 mt-2 pt-2 border-t border-gray-200">
                  <span class="text-gray-500">审计备注：</span>{{ trail.remarks }}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div v-if="showVerifyModal" class="modal-overlay" @click.self="showVerifyModal = false">
        <div class="modal-content max-w-lg">
          <div class="p-6 border-b border-gray-200">
            <h3 class="text-lg font-semibold">核验通过</h3>
            <p class="text-sm text-gray-500 mt-1">单据：{{ currentItem?.order_no }}</p>
          </div>
          <div class="p-6">
            <div v-if="missingEvidenceTypes.length > 0" class="mb-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
              <p class="text-sm text-yellow-800 font-medium">缺少必要证据：</p>
              <p class="text-sm text-yellow-700 mt-1">{{ missingEvidenceTypes.join('、') }}</p>
            </div>
            <div>
              <label class="label">核验意见</label>
              <textarea v-model="verifyForm.comments" class="input" rows="3" placeholder="请输入核验通过意见（选填）"></textarea>
            </div>
          </div>
          <div class="p-6 border-t border-gray-200 bg-gray-50 flex justify-end gap-3">
            <button @click="showVerifyModal = false" class="btn btn-secondary">取消</button>
            <button @click="submitVerify(true)" class="btn btn-success" :disabled="loading">
              {{ loading ? '提交中...' : '确认核验通过' }}
            </button>
          </div>
        </div>
      </div>

      <div v-if="showVerifyFailModal" class="modal-overlay" @click.self="showVerifyFailModal = false">
        <div class="modal-content max-w-lg">
          <div class="p-6 border-b border-gray-200">
            <h3 class="text-lg font-semibold">核验失败</h3>
            <p class="text-sm text-gray-500 mt-1">单据：{{ currentItem?.order_no }}</p>
          </div>
          <div class="p-6">
            <div>
              <label class="label">失败原因 <span class="text-red-500">*</span></label>
              <textarea v-model="verifyForm.comments" class="input" rows="3" placeholder="请输入核验失败原因（必填）"></textarea>
            </div>
            <div class="mt-4">
              <label class="label">异常类型</label>
              <select v-model="verifyForm.exception_type" class="select">
                <option value="missing_evidence">缺少证据材料</option>
                <option value="invalid_data">数据填写有误</option>
                <option value="policy_violation">不符合政策规定</option>
                <option value="rate_exceed">调整幅度过大</option>
                <option value="other">其他原因</option>
              </select>
            </div>
          </div>
          <div class="p-6 border-t border-gray-200 bg-gray-50 flex justify-end gap-3">
            <button @click="showVerifyFailModal = false" class="btn btn-secondary">取消</button>
            <button @click="submitVerify(false)" class="btn btn-danger" :disabled="loading">
              {{ loading ? '提交中...' : '确认核验失败' }}
            </button>
          </div>
        </div>
      </div>

      <div v-if="showReviewModal" class="modal-overlay" @click.self="showReviewModal = false">
        <div class="modal-content max-w-lg">
          <div class="p-6 border-b border-gray-200">
            <h3 class="text-lg font-semibold">复核通过</h3>
            <p class="text-sm text-gray-500 mt-1">单据：{{ currentItem?.order_no }}</p>
          </div>
          <div class="p-6">
            <div>
              <label class="label">复核意见</label>
              <textarea v-model="reviewForm.comments" class="input" rows="3" placeholder="请输入复核通过意见（选填）"></textarea>
            </div>
          </div>
          <div class="p-6 border-t border-gray-200 bg-gray-50 flex justify-end gap-3">
            <button @click="showReviewModal = false" class="btn btn-secondary">取消</button>
            <button @click="submitReview(true)" class="btn btn-success" :disabled="loading">
              {{ loading ? '提交中...' : '确认复核通过' }}
            </button>
          </div>
        </div>
      </div>

      <div v-if="showReviewFailModal" class="modal-overlay" @click.self="showReviewFailModal = false">
        <div class="modal-content max-w-lg">
          <div class="p-6 border-b border-gray-200">
            <h3 class="text-lg font-semibold">复核失败</h3>
            <p class="text-sm text-gray-500 mt-1">单据：{{ currentItem?.order_no }}</p>
          </div>
          <div class="p-6">
            <div>
              <label class="label">失败原因 <span class="text-red-500">*</span></label>
              <textarea v-model="reviewForm.comments" class="input" rows="3" placeholder="请输入复核失败原因（必填）"></textarea>
            </div>
            <div class="mt-4">
              <label class="label">异常类型</label>
              <select v-model="reviewForm.exception_type" class="select">
                <option value="rate_exceed">调整幅度过大</option>
                <option value="invalid_evidence">核验证据无效</option>
                <option value="procedure_error">流程不合规</option>
                <option value="other">其他原因</option>
              </select>
            </div>
          </div>
          <div class="p-6 border-t border-gray-200 bg-gray-50 flex justify-end gap-3">
            <button @click="showReviewFailModal = false" class="btn btn-secondary">取消</button>
            <button @click="submitReview(false)" class="btn btn-danger" :disabled="loading">
              {{ loading ? '提交中...' : '确认复核失败' }}
            </button>
          </div>
        </div>
      </div>

      <div v-if="showReturnModal" class="modal-overlay" @click.self="showReturnModal = false">
        <div class="modal-content max-w-lg">
          <div class="p-6 border-b border-gray-200">
            <h3 class="text-lg font-semibold">
              {{ currentItem?.status === 'verify_fail' ? '重新提交核验' : '重新提交复核' }}
            </h3>
            <p class="text-sm text-gray-500 mt-1">单据：{{ currentItem?.order_no }}</p>
          </div>
          <div class="p-6">
            <div class="mb-4 p-4 rounded-lg bg-yellow-50 border border-yellow-200">
              <p class="text-sm text-yellow-800" v-if="currentItem?.status === 'verify_fail'">
                请确认已补充缺失的附件证据（申请单、运行日志、官方文件），提交后将由运维工程师重新核验。
              </p>
              <p class="text-sm text-yellow-800" v-else>
                请确认已修正复核指出的问题，提交后将由运营经理重新复核。
              </p>
            </div>
            <div>
              <label class="label">说明 <span class="text-red-500">*</span></label>
              <textarea
                v-model="returnForm.comments"
                class="input"
                rows="3"
                :placeholder="currentItem?.status === 'verify_fail' ? '请描述已补充的内容（必填）' : '请描述已修正的内容（必填）'"
              ></textarea>
            </div>
          </div>
          <div class="p-6 border-t border-gray-200 bg-gray-50 flex justify-end gap-3">
            <button @click="showReturnModal = false" class="btn btn-secondary">取消</button>
            <button @click="submitReturn" class="btn btn-warning" :disabled="loading">
              {{ loading ? '提交中...' : (currentItem?.status === 'verify_fail' ? '确认重新提交核验' : '确认重新提交复核') }}
            </button>
          </div>
        </div>
      </div>

      <div v-if="success" class="fixed bottom-4 right-4 max-w-md alert alert-success">
        <div class="flex items-center justify-between gap-4">
          <span>{{ success }}</span>
          <div class="flex items-center gap-2">
            <button @click="navigateTo('/')" class="text-green-700 hover:text-green-900 text-sm font-medium underline">
              返回列表
            </button>
            <button @click="success = ''" class="text-green-600 hover:text-green-800">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      <div v-if="error" class="fixed bottom-4 right-4 max-w-md alert alert-error">
        <div class="flex items-center justify-between">
          <span>{{ error }}</span>
          <button @click="error = ''" class="text-red-600 hover:text-red-800">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>
    </div>

    <div v-else class="text-center py-16">
      <svg class="w-16 h-16 text-gray-300 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
      <p class="text-gray-500">单据不存在或已被删除</p>
      <button @click="navigateTo('/')" class="btn btn-primary mt-4">返回列表</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { StatusMap, RoleMap, ChangeTypeMap, getEvidenceDisplayName, getExceptionTypeDisplay, type BillingChange, type Attachment, type ProcessingRecord, type AuditTrail, type ExceptionReason } from '~/types'

const route = useRoute()
const auth = useAuthStore()
const billing = useBillingStore()

const currentItem = computed(() => billing.currentItem)
const attachments = computed(() => billing.attachments)
const processingRecords = computed(() => billing.processingRecords)
const auditTrails = computed(() => billing.auditTrails)
const exceptionReasons = computed(() => billing.exceptionReasons)
const loading = computed(() => billing.loading)

const error = ref('')
const success = ref('')

const showVerifyModal = ref(false)
const showVerifyFailModal = ref(false)
const showReviewModal = ref(false)
const showReviewFailModal = ref(false)
const showReturnModal = ref(false)

const verifyForm = ref({
  comments: '',
  exception_type: 'missing_evidence'
})

const reviewForm = ref({
  comments: '',
  exception_type: 'rate_exceed'
})

const returnForm = ref({
  comments: '',
  requirements: [] as string[]
})

const canHandle = computed(() => {
  if (!currentItem.value) return false
  if (currentItem.value.current_handler !== auth.user?.id) return false
  const handleableStatuses = ['to_verify', 'to_review', 'verify_fail', 'review_fail']
  if (!handleableStatuses.includes(currentItem.value.status)) return false
  if (currentItem.value.status === 'to_verify' && auth.user?.role !== 'maintenance_engineer') return false
  if (currentItem.value.status === 'to_review' && auth.user?.role !== 'operation_manager') return false
  if (currentItem.value.status === 'verify_fail' && auth.user?.role !== 'station_attendant') return false
  if (currentItem.value.status === 'review_fail' && auth.user?.role !== 'maintenance_engineer') return false
  return true
})

const handleHint = computed(() => {
  if (!currentItem.value) return ''
  const status = currentItem.value.status
  if (status === 'to_verify') return '作为运维工程师，请核验单据信息和附件证据是否完整有效'
  if (status === 'to_review') return '作为运营经理，请复核核验结果和调整幅度是否合规'
  if (status === 'verify_fail') return '作为站点值班员，请补充缺失的附件证据后，点击【重新提交核验】'
  if (status === 'review_fail') return '作为运维工程师，请修正复核指出的问题后，点击【重新提交复核】'
  return ''
})

const isVerifyOverdue = computed(() => {
  if (!currentItem.value) return false
  return new Date(currentItem.value.verify_deadline) < new Date()
})

const isReviewOverdue = computed(() => {
  if (!currentItem.value) return false
  return new Date(currentItem.value.review_deadline) < new Date()
})

const missingEvidenceTypes = computed(() => {
  if (!currentItem.value) return []
  const requiredKeys = ['application_form', 'operation_log', 'official_document']
  const requiredLabels = ['申请单', '运行日志', '官方文件']
  const existingTypes = attachments.value.map(a => a.evidence_type)
  const missing: string[] = []
  const aliasMap: Record<string, string[]> = {
    application_form: ['application_form', '申请单', '调价申请单'],
    operation_log: ['operation_log', '运行日志', '设备运行日志'],
    official_document: ['official_document', '官方文件', '官方调价文件']
  }
  for (let i = 0; i < requiredKeys.length; i++) {
    const aliases = aliasMap[requiredKeys[i]] || [requiredKeys[i]]
    const found = aliases.some(a => existingTypes.includes(a))
    if (!found) missing.push(requiredLabels[i])
  }
  return missing
})

function formatDate(dateStr: string): string {
  if (!dateStr) return '-'
  return new Date(dateStr).toLocaleDateString('zh-CN')
}

function formatDateTime(dateStr: string): string {
  if (!dateStr) return '-'
  return new Date(dateStr).toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}

async function loadDetail() {
  try {
    const id = route.params.id as string
    await Promise.all([
      billing.fetchDetail(id),
      billing.fetchAuditTrails(id)
    ])
  } catch (e: any) {
    error.value = e.data?.error || '加载详情失败'
  }
}

async function submitVerify(pass: boolean) {
  if (!pass && !verifyForm.value.comments.trim()) {
    error.value = '请输入核验失败原因'
    return
  }
  if (!currentItem.value) return

  try {
    await billing.verify(currentItem.value.id, {
      pass,
      comments: verifyForm.value.comments,
      version: currentItem.value.version
    })
    showVerifyModal.value = false
    showVerifyFailModal.value = false
    verifyForm.value = { comments: '', exception_type: 'missing_evidence' }
    error.value = ''
    success.value = pass ? '核验完成，已推送至运营经理复核' : '核验失败处理完成'
    await loadDetail()
  } catch (e: any) {
    error.value = e.data?.error || '核验失败'
  }
}

async function submitReview(pass: boolean) {
  if (!pass && !reviewForm.value.comments.trim()) {
    error.value = '请输入复核失败原因'
    return
  }
  if (!currentItem.value) return

  try {
    await billing.review(currentItem.value.id, {
      pass,
      comments: reviewForm.value.comments,
      version: currentItem.value.version
    })
    showReviewModal.value = false
    showReviewFailModal.value = false
    reviewForm.value = { comments: '', exception_type: 'rate_exceed' }
    error.value = ''
    success.value = pass ? '复核完成，单据已归档' : '复核失败处理完成'
    await loadDetail()
  } catch (e: any) {
    error.value = e.data?.error || '复核失败'
  }
}

async function submitReturn() {
  if (!returnForm.value.comments.trim()) {
    error.value = '请输入退回原因'
    return
  }
  if (!currentItem.value) return

  const comments = returnForm.value.requirements.length > 0
    ? `${returnForm.value.comments}\n补正要求：${returnForm.value.requirements.join('、')}`
    : returnForm.value.comments

  try {
    await billing.returnBilling(currentItem.value.id, {
      comments,
      version: currentItem.value.version
    })
    showReturnModal.value = false
    returnForm.value = { comments: '', requirements: [] }
    error.value = ''
    success.value = '退回补正成功'
    await loadDetail()
  } catch (e: any) {
    error.value = e.data?.error || '退回失败'
  }
}

onMounted(() => {
  loadDetail()
})
</script>
