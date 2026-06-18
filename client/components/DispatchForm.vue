<template>
  <form @submit.prevent="handleSubmit" class="bg-white rounded-lg border border-gray-200 p-6">
    <div class="grid grid-cols-2 gap-6">
      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1">
          团号 <span class="text-expiry-overdue">*</span>
        </label>
        <input
          v-model="form.group_no"
          type="text"
          class="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
          :class="{ 'border-expiry-overdue': errors.group_no }"
          @blur="validateField('group_no')"
        />
        <p v-if="errors.group_no" class="text-xs text-expiry-overdue mt-1">{{ errors.group_no }}</p>
        <p v-if="getFieldError('group_no')" class="text-xs text-red-500 mt-1">{{ getFieldError('group_no') }}</p>
      </div>
      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1">
          导游姓名 <span class="text-expiry-overdue">*</span>
        </label>
        <input
          v-model="form.guide_name"
          type="text"
          class="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
          :class="{ 'border-expiry-overdue': errors.guide_name }"
          @blur="validateField('guide_name')"
        />
        <p v-if="errors.guide_name" class="text-xs text-expiry-overdue mt-1">{{ errors.guide_name }}</p>
        <p v-if="getFieldError('guide_name')" class="text-xs text-red-500 mt-1">{{ getFieldError('guide_name') }}</p>
      </div>
      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1">
          导游电话 <span class="text-expiry-overdue">*</span>
        </label>
        <input
          v-model="form.guide_phone"
          type="text"
          class="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
          :class="{ 'border-expiry-overdue': errors.guide_phone }"
          @blur="validateField('guide_phone')"
        />
        <p v-if="errors.guide_phone" class="text-xs text-expiry-overdue mt-1">{{ errors.guide_phone }}</p>
        <p v-if="getFieldError('guide_phone')" class="text-xs text-red-500 mt-1">{{ getFieldError('guide_phone') }}</p>
      </div>
      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1">
          路线名称 <span class="text-expiry-overdue">*</span>
        </label>
        <input
          v-model="form.route_name"
          type="text"
          class="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
          :class="{ 'border-expiry-overdue': errors.route_name }"
          @blur="validateField('route_name')"
        />
        <p v-if="errors.route_name" class="text-xs text-expiry-overdue mt-1">{{ errors.route_name }}</p>
        <p v-if="getFieldError('route_name')" class="text-xs text-red-500 mt-1">{{ getFieldError('route_name') }}</p>
      </div>
      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1">
          出发日期 <span class="text-expiry-overdue">*</span>
        </label>
        <input
          v-model="form.departure_date"
          type="date"
          class="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
          :class="{ 'border-expiry-overdue': errors.departure_date }"
          @blur="validateField('departure_date')"
        />
        <p v-if="errors.departure_date" class="text-xs text-expiry-overdue mt-1">{{ errors.departure_date }}</p>
        <p v-if="getFieldError('departure_date')" class="text-xs text-red-500 mt-1">{{ getFieldError('departure_date') }}</p>
      </div>
      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1">
          返回日期 <span class="text-expiry-overdue">*</span>
        </label>
        <input
          v-model="form.return_date"
          type="date"
          class="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
          :class="{ 'border-expiry-overdue': errors.return_date }"
          @blur="validateField('return_date')"
        />
        <p v-if="errors.return_date" class="text-xs text-expiry-overdue mt-1">{{ errors.return_date }}</p>
        <p v-if="getFieldError('return_date')" class="text-xs text-red-500 mt-1">{{ getFieldError('return_date') }}</p>
      </div>
      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1">
          游客人数 <span class="text-expiry-overdue">*</span>
        </label>
        <input
          v-model.number="form.tourist_count"
          type="number"
          min="1"
          class="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
          :class="{ 'border-expiry-overdue': errors.tourist_count }"
          @blur="validateField('tourist_count')"
        />
        <p v-if="errors.tourist_count" class="text-xs text-expiry-overdue mt-1">{{ errors.tourist_count }}</p>
        <p v-if="getFieldError('tourist_count')" class="text-xs text-red-500 mt-1">{{ getFieldError('tourist_count') }}</p>
      </div>
      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1">
          截止日期 <span class="text-expiry-overdue">*</span>
        </label>
        <input
          v-model="form.due_date"
          type="date"
          class="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
          :class="{ 'border-expiry-overdue': errors.due_date }"
          @blur="validateField('due_date')"
        />
        <p v-if="errors.due_date" class="text-xs text-expiry-overdue mt-1">{{ errors.due_date }}</p>
        <p v-if="getFieldError('due_date')" class="text-xs text-red-500 mt-1">{{ getFieldError('due_date') }}</p>
      </div>
      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1">
          导游身份证号
        </label>
        <input
          v-model="form.guide_id_card"
          type="text"
          class="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
        />
        <p v-if="getFieldError('guide_id_card')" class="text-xs text-red-500 mt-1">{{ getFieldError('guide_id_card') }}</p>
      </div>
      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1">
          导游证号
        </label>
        <input
          v-model="form.guide_license_no"
          type="text"
          class="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
        />
        <p v-if="getFieldError('guide_license_no')" class="text-xs text-red-500 mt-1">{{ getFieldError('guide_license_no') }}</p>
      </div>
      <div class="col-span-2">
        <label class="block text-sm font-medium text-gray-700 mb-1">
          派单备注
        </label>
        <textarea
          v-model="form.dispatch_remark"
          rows="3"
          class="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary resize-none"
        ></textarea>
        <p v-if="getFieldError('dispatch_remark')" class="text-xs text-red-500 mt-1">{{ getFieldError('dispatch_remark') }}</p>
      </div>
      <div class="col-span-2">
        <label class="block text-sm font-medium text-gray-700 mb-1">附件上传</label>
        <input
          type="file"
          multiple
          accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.zip,.rar"
          class="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:font-medium file:bg-primary-50 file:text-primary hover:file:bg-primary-100"
          @change="handleFileChange"
        />
        <p class="text-xs text-gray-400 mt-1">支持 PDF/Word/Excel/图片/压缩包，单文件最大 10MB</p>
        <div v-if="props.attachmentError" class="mt-2 p-3 rounded-lg border border-red-200 bg-red-50">
          <div class="flex items-start gap-2">
            <svg class="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <div>
              <p class="text-xs font-medium text-red-800">
                {{ props.attachmentError.type === 'validation_error' ? '附件校验失败' : '附件上传失败' }}
              </p>
              <div v-if="props.attachmentError.errors && props.attachmentError.errors.length > 0" class="mt-1 space-y-0.5">
                <p v-for="fe in props.attachmentError.errors" :key="fe.field + fe.message" class="text-xs text-red-600">· {{ fe.message }}</p>
              </div>
              <p v-if="props.attachmentError.message && (!props.attachmentError.errors || props.attachmentError.errors.length === 0)" class="text-xs text-red-600 mt-1">
                {{ props.attachmentError.message }}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div class="flex justify-end gap-3 mt-6 pt-4 border-t border-gray-200">
      <button
        type="button"
        class="px-4 py-2 border border-gray-300 text-gray-700 rounded text-sm hover:bg-gray-50 transition-colors"
        @click="$router.back()"
      >
        取消
      </button>
      <button
        type="submit"
        class="px-4 py-2 bg-primary text-white rounded text-sm hover:bg-primary-600 transition-colors"
        :disabled="submitting"
      >
        {{ submitting ? '提交中...' : (isEdit ? '保存修改' : '创建派单') }}
      </button>
    </div>
  </form>
</template>

<script setup lang="ts">
import type { GuideDispatch, DispatchInfo, FieldError, ApiErrorResponse } from '~/types'

type FormData = GuideDispatch & Partial<DispatchInfo> & { attachments?: any[] }

const props = defineProps<{
  initialData?: Partial<GuideDispatch & DispatchInfo>
  fieldErrors?: FieldError[]
  attachmentError?: ApiErrorResponse | null
  isEdit?: boolean
}>()

const emit = defineEmits<{
  submit: [form: any, files: File[]]
}>()

const submitting = ref(false)
const files = ref<File[]>([])

const form = reactive({
  group_no: props.initialData?.group_no || '',
  guide_name: props.initialData?.guide_name || '',
  guide_phone: props.initialData?.guide_phone || '',
  route_name: props.initialData?.route_name || '',
  departure_date: props.initialData?.departure_date || '',
  return_date: props.initialData?.return_date || '',
  tourist_count: props.initialData?.tourist_count || 1,
  due_date: props.initialData?.due_date || '',
  guide_id_card: props.initialData?.guide_id_card || '',
  guide_license_no: props.initialData?.guide_license_no || '',
  dispatch_remark: props.initialData?.dispatch_remark || ''
})

const errors = reactive<Record<string, string>>({})

const requiredFields = ['group_no', 'guide_name', 'guide_phone', 'route_name', 'departure_date', 'return_date', 'tourist_count', 'due_date']

function validateField(field: string) {
  const value = (form as any)[field]
  if (requiredFields.includes(field) && !value) {
    errors[field] = '此字段为必填项'
    return false
  }
  if (field === 'tourist_count' && value < 1) {
    errors[field] = '游客人数至少为1'
    return false
  }
  if (field === 'guide_phone' && value && !/^1[3-9]\d{9}$/.test(value)) {
    errors[field] = '请输入正确的手机号码'
    return false
  }
  delete errors[field]
  return true
}

function validateAll() {
  let valid = true
  for (const field of requiredFields) {
    if (!validateField(field)) valid = false
  }
  return valid
}

function getFieldError(field: string): string {
  const err = props.fieldErrors?.find(e => e.field === field)
  return err?.message || ''
}

function handleFileChange(e: Event) {
  const input = e.target as HTMLInputElement
  if (input.files) {
    files.value = Array.from(input.files)
  }
}

async function handleSubmit() {
  if (!validateAll()) return
  submitting.value = true
  try {
    emit('submit', { ...form }, files.value)
  } finally {
    submitting.value = false
  }
}
</script>
