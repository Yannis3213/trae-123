"use client"

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Save, X } from 'lucide-react'
import Layout from '@/components/Layout'
import { createInspection } from '@/lib/api'
import { hasRole } from '@/lib/auth'
import type { CreateInspectionRequest, DataCategory } from '@/types'

const INSPECTION_TYPES = [
  '年度例行检查',
  '专项检查',
  '季度检查',
  '节前安全检查',
  '危化品专项检查',
  '开学安全检查',
]

const IMPORT_SOURCES = ['消防平台批量导入', 'Excel 批量导入']

const DATA_CATEGORY_OPTIONS: { label: string; value: DataCategory }[] = [
  { label: '顺利', value: 'smooth' },
  { label: '缺料', value: 'missing_material' },
  { label: '超时', value: 'timeout' },
  { label: '退回补正', value: 'return_correction' },
  { label: '状态冲突', value: 'status_conflict' },
]

interface FormState {
  batch_no: string
  unit_name: string
  unit_address: string
  unit_contact: string
  unit_phone: string
  inspection_type: string
  import_source: string
  data_category: string
  imported_record_json: string
  online_record_json: string
}

interface FormErrors {
  batch_no?: string
  unit_name?: string
  unit_address?: string
  unit_contact?: string
  unit_phone?: string
  inspection_type?: string
  import_source?: string
  data_category?: string
}

const initialFormState: FormState = {
  batch_no: '',
  unit_name: '',
  unit_address: '',
  unit_contact: '',
  unit_phone: '',
  inspection_type: '',
  import_source: '',
  data_category: '',
  imported_record_json: '',
  online_record_json: '',
}

export default function NewInspectionPage() {
  const router = useRouter()
  const [mounted, setMounted] = useState(false)
  const [form, setForm] = useState<FormState>(initialFormState)
  const [errors, setErrors] = useState<FormErrors>({})
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    setMounted(true)
    if (!hasRole('clerk')) {
      router.push('/dashboard')
    }
  }, [router])

  const handleChange = (
    field: keyof FormState,
    value: string
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }))
    if (errors[field as keyof FormErrors]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }))
    }
  }

  const validate = (): boolean => {
    const newErrors: FormErrors = {}
    if (!form.batch_no.trim()) newErrors.batch_no = '请输入批次号'
    if (!form.unit_name.trim()) newErrors.unit_name = '请输入单位名称'
    if (!form.unit_address.trim()) newErrors.unit_address = '请输入单位地址'
    if (!form.unit_contact.trim()) newErrors.unit_contact = '请输入联系人'
    if (!form.unit_phone.trim()) newErrors.unit_phone = '请输入联系电话'
    if (!form.inspection_type) newErrors.inspection_type = '请选择检查类型'
    if (!form.import_source) newErrors.import_source = '请选择导入来源'
    if (!form.data_category) newErrors.data_category = '请选择数据类别'
    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async () => {
    if (!validate()) return

    setSubmitting(true)
    try {
      const payload: CreateInspectionRequest = {
        batch_no: form.batch_no.trim(),
        unit_name: form.unit_name.trim(),
        unit_address: form.unit_address.trim(),
        unit_contact: form.unit_contact.trim(),
        unit_phone: form.unit_phone.trim(),
        inspection_type: form.inspection_type,
        import_source: form.import_source,
        data_category: form.data_category as DataCategory,
        imported_record_json: form.imported_record_json.trim() || undefined,
        online_record_json: form.online_record_json.trim() || undefined,
      }
      const result = await createInspection(payload)
      alert('检查单创建成功')
      router.push(`/inspections/${result.id}`)
    } catch (err) {
      console.error('Failed to create inspection:', err)
      alert('创建失败，请重试')
    } finally {
      setSubmitting(false)
    }
  }

  const handleCancel = () => {
    router.push('/dashboard')
  }

  if (!mounted || !hasRole('clerk')) {
    return (
      <Layout>
        <div className="flex items-center justify-center py-20">
          <span className="text-gray-600">加载中...</span>
        </div>
      </Layout>
    )
  }

  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <button
            onClick={handleCancel}
            className="inline-flex items-center px-3 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <ArrowLeft className="h-4 w-4 mr-1" />
            返回列表
          </button>
          <h1 className="text-xl font-bold text-gray-900">新建单位检查单</h1>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <FormField
              label="批次号"
              required
              error={errors.batch_no}
            >
              <input
                type="text"
                value={form.batch_no}
                onChange={(e) => handleChange('batch_no', e.target.value)}
                placeholder="请输入批次号"
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </FormField>

            <FormField
              label="单位名称"
              required
              error={errors.unit_name}
            >
              <input
                type="text"
                value={form.unit_name}
                onChange={(e) => handleChange('unit_name', e.target.value)}
                placeholder="请输入单位名称"
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </FormField>

            <FormField
              label="单位地址"
              required
              error={errors.unit_address}
            >
              <input
                type="text"
                value={form.unit_address}
                onChange={(e) => handleChange('unit_address', e.target.value)}
                placeholder="请输入单位地址"
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </FormField>

            <FormField
              label="联系人"
              required
              error={errors.unit_contact}
            >
              <input
                type="text"
                value={form.unit_contact}
                onChange={(e) => handleChange('unit_contact', e.target.value)}
                placeholder="请输入联系人"
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </FormField>

            <FormField
              label="联系电话"
              required
              error={errors.unit_phone}
            >
              <input
                type="text"
                value={form.unit_phone}
                onChange={(e) => handleChange('unit_phone', e.target.value)}
                placeholder="请输入联系电话"
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </FormField>

            <FormField
              label="检查类型"
              required
              error={errors.inspection_type}
            >
              <select
                value={form.inspection_type}
                onChange={(e) => handleChange('inspection_type', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
              >
                <option value="">请选择检查类型</option>
                {INSPECTION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField
              label="导入来源"
              required
              error={errors.import_source}
            >
              <select
                value={form.import_source}
                onChange={(e) => handleChange('import_source', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
              >
                <option value="">请选择导入来源</option>
                {IMPORT_SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField
              label="数据类别"
              required
              error={errors.data_category}
            >
              <select
                value={form.data_category}
                onChange={(e) => handleChange('data_category', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
              >
                <option value="">请选择数据类别</option>
                {DATA_CATEGORY_OPTIONS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField
              label="导入记录 JSON"
              className="md:col-span-2"
            >
              <textarea
                value={form.imported_record_json}
                onChange={(e) => handleChange('imported_record_json', e.target.value)}
                rows={6}
                placeholder="可填写导入记录 JSON，用于与线上记录对比"
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </FormField>

            <FormField
              label="线上记录 JSON"
              className="md:col-span-2"
            >
              <textarea
                value={form.online_record_json}
                onChange={(e) => handleChange('online_record_json', e.target.value)}
                rows={6}
                placeholder="可填写线上记录 JSON"
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </FormField>
          </div>

          <div className="flex items-center justify-end gap-3 mt-8 pt-6 border-t border-gray-200">
            <button
              onClick={handleCancel}
              disabled={submitting}
              className="inline-flex items-center px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-gray-500 disabled:opacity-50"
            >
              <X className="h-4 w-4 mr-1" />
              取消
            </button>
            <button
              onClick={handleSubmit}
              disabled={submitting}
              className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
            >
              <Save className="h-4 w-4 mr-1" />
              {submitting ? '提交中...' : '提交'}
            </button>
          </div>
        </div>
      </div>
    </Layout>
  )
}

interface FormFieldProps {
  label: string
  required?: boolean
  error?: string
  className?: string
  children: React.ReactNode
}

function FormField({ label, required, error, className = '', children }: FormFieldProps) {
  return (
    <div className={className}>
      <label className="block text-sm font-medium text-gray-700 mb-1.5">
        {label}
        {required && <span className="text-red-500 ml-0.5">*</span>}
      </label>
      {children}
      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
    </div>
  )
}
