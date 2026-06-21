import { useNavigate, useParams, useLocation } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { useAuth } from '../App'
import { recordApi, validateRecord } from '../lib/api'
import type {
  RecordDetail,
  OperationLog,
  RegistrationRequest,
  ReviewRequest,
} from '../lib/types'
import {
  STATUS_LABELS,
  STAGE_LABELS,
  WARNING_LABELS,
  ABNORMAL_TYPE_LABELS,
  ROLE_LABELS,
} from '../lib/types'

function RecordDetailPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const params = useParams({ from: '/records/$id' })
  const location = useLocation()
  const statusFilter = (location.state as any)?.statusFilter
  const [record, setRecord] = useState<RecordDetail | null>(null)
  const [logs, setLogs] = useState<OperationLog[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'plan' | 'registration' | 'review'>('plan')
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [showEditModal, setShowEditModal] = useState(false)
  const [showRejectModal, setShowRejectModal] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [editForm, setEditForm] = useState({
    vaccine_type: '',
    vaccine_batch: '',
    animal_type: '',
    animal_count: 0,
    inoculation_date: '',
    operator: '',
    is_abnormal: false,
    abnormal_reason: '',
    correction_reason: '',
  })
  const [registrationForm, setRegistrationForm] = useState<RegistrationRequest>({
    actual_count: 0,
    vaccination_site: '',
    vaccine_manufacturer: '',
    operator_signature: '',
    remarks: '',
  })
  const [reviewForm, setReviewForm] = useState<ReviewRequest>({
    abnormal_type: 'other',
    abnormal_count: 0,
    handling_measures: '',
    review_result: '',
    reviewer_signature: '',
  })

  useEffect(() => {
    if (!user) {
      navigate({ to: '/' })
      return
    }
    loadRecord()
  }, [user, navigate, params.id])

  const loadRecord = async () => {
    try {
      const [recordData, logsData] = await Promise.all([
        recordApi.getDetail(parseInt(params.id)),
        recordApi.getLogs(parseInt(params.id)),
      ])
      setRecord(recordData)
      setLogs(logsData)
      setActiveTab(recordData.current_stage)

      setEditForm({
        vaccine_type: recordData.vaccine_type,
        vaccine_batch: recordData.vaccine_batch,
        animal_type: recordData.animal_type,
        animal_count: recordData.animal_count,
        inoculation_date: recordData.inoculation_date,
        operator: recordData.operator,
        is_abnormal: recordData.is_abnormal,
        abnormal_reason: recordData.abnormal_reason || '',
        correction_reason: '',
      })

      if (recordData.registration) {
        setRegistrationForm({
          actual_count: recordData.registration.actual_count,
          vaccination_site: recordData.registration.vaccination_site,
          vaccine_manufacturer: recordData.registration.vaccine_manufacturer,
          operator_signature: recordData.registration.operator_signature,
          remarks: recordData.registration.remarks || '',
        })
      }

      if (recordData.review) {
        setReviewForm({
          abnormal_type: recordData.review.abnormal_type,
          abnormal_count: recordData.review.abnormal_count,
          handling_measures: recordData.review.handling_measures,
          review_result: recordData.review.review_result,
          reviewer_signature: recordData.review.reviewer_signature,
        })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载记录失败')
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async () => {
    if (!record) return
    setError(null)
    try {
      await recordApi.submit(record.id)
      setSuccess('提交成功')
      loadRecord()
    } catch (err) {
      setError(err instanceof Error ? err.message : '提交失败')
    }
  }

  const handleCorrect = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!record) return
    setError(null)

    const validationError = validateRecord({
      animal_count: editForm.animal_count,
      vaccine_batch: editForm.vaccine_batch,
      inoculation_date: editForm.inoculation_date,
      is_abnormal: editForm.is_abnormal,
      abnormal_reason: editForm.abnormal_reason,
    })
    if (validationError) {
      setError(validationError)
      return
    }

    try {
      await recordApi.correct(record.id, editForm)
      setShowEditModal(false)
      setSuccess('补正成功')
      loadRecord()
    } catch (err) {
      setError(err instanceof Error ? err.message : '补正失败')
    }
  }

  const handleAudit = async (pass: boolean) => {
    if (!record) return
    setError(null)
    try {
      const reason = pass ? undefined : rejectReason
      await recordApi.audit(record.id, { 
        result: pass ? 'pass' : 'reject', 
        remark: pass ? '审核通过' : reason,
        correction_reason: reason 
      })
      setShowRejectModal(false)
      setRejectReason('')
      setSuccess(pass ? '审核通过' : '已退回补正')
      loadRecord()
    } catch (err) {
      setError(err instanceof Error ? err.message : '审核失败')
    }
  }

  const handleReview = async (pass: boolean) => {
    if (!record) return
    setError(null)
    try {
      const reason = pass ? undefined : rejectReason
      await recordApi.review(record.id, { 
        result: pass ? 'pass' : 'reject', 
        remark: pass ? '复核通过' : reason,
        correction_reason: reason 
      })
      setShowRejectModal(false)
      setRejectReason('')
      setSuccess(pass ? '复核通过，已办结' : '已退回补正')
      loadRecord()
    } catch (err) {
      setError(err instanceof Error ? err.message : '复核失败')
    }
  }

  const handleArchive = async () => {
    if (!record) return
    setError(null)
    try {
      await recordApi.archive(record.id)
      setSuccess('归档成功')
      loadRecord()
    } catch (err) {
      setError(err instanceof Error ? err.message : '归档失败')
    }
  }

  const handleSaveRegistration = async () => {
    if (!record) return
    setError(null)

    if (registrationForm.actual_count <= 0) {
      setError('接种数量不能为0或负数')
      return
    }

    try {
      await recordApi.saveRegistration(record.id, registrationForm)
      setSuccess('接种登记保存成功')
      loadRecord()
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败')
    }
  }

  const handleSaveReview = async () => {
    if (!record) return
    setError(null)

    if (reviewForm.abnormal_count < 0) {
      setError('异常数量不能为负数')
      return
    }
    if (!reviewForm.handling_measures.trim()) {
      setError('处理措施不能为空')
      return
    }
    if (!reviewForm.review_result.trim()) {
      setError('复查结果不能为空')
      return
    }

    try {
      await recordApi.saveReview(record.id, reviewForm)
      setSuccess('复查数据保存成功')
      loadRecord()
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败')
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">加载中...</div>
      </div>
    )
  }

  if (!record) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-500">记录不存在</p>
        <button
          onClick={() => navigate({ to: '/records', search: statusFilter ? { status: statusFilter } : {} })}
          className="mt-4 text-blue-600 hover:text-blue-800"
        >
          返回列表
        </button>
      </div>
    )
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending_correction':
        return 'bg-yellow-100 text-yellow-800'
      case 'reviewing':
        return 'bg-blue-100 text-blue-800'
      case 'completed':
        return 'bg-green-100 text-green-800'
      default:
        return 'bg-gray-100 text-gray-800'
    }
  }

  const getWarningColor = (level: string) => {
    switch (level) {
      case 'normal':
        return 'bg-green-100 text-green-800'
      case 'approaching':
        return 'bg-yellow-100 text-yellow-800'
      case 'overdue':
        return 'bg-red-100 text-red-800'
      default:
        return 'bg-gray-100 text-gray-800'
    }
  }

  const allowedOps = record.allowed_operations || []
  const canEdit = allowedOps.includes('edit')
  const canSubmit = allowedOps.includes('submit')
  const canAudit = allowedOps.includes('audit_pass') && allowedOps.includes('audit_reject')
  const canReview = allowedOps.includes('review_pass') && allowedOps.includes('review_reject')
  const canInoculate = allowedOps.includes('inoculate')
  const canAbnormalReview = allowedOps.includes('abnormal_review')
  const canArchive = allowedOps.includes('archive')

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <button
            onClick={() => navigate({ to: '/records', search: statusFilter ? { status: statusFilter } : {} })}
            className="text-gray-500 hover:text-gray-700"
          >
            ← 返回
          </button>
          <h1 className="text-2xl font-bold text-gray-900">
            免疫记录详情
          </h1>
          <span className="text-lg text-gray-500">{record.record_no}</span>
        </div>
        <div className="flex items-center space-x-2">
          <span className={`px-3 py-1 text-sm font-medium rounded-full ${getStatusColor(record.status)}`}>
            {STATUS_LABELS[record.status]}
          </span>
          <span className={`px-3 py-1 text-sm font-medium rounded-full ${getWarningColor(record.warning_level)}`}>
            {WARNING_LABELS[record.warning_level]}
          </span>
          {record.is_abnormal && (
            <span className="px-3 py-1 text-sm font-medium rounded-full bg-red-100 text-red-800">
              异常
            </span>
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg">
          {error}
        </div>
      )}
      {success && (
        <div className="p-4 bg-green-50 border border-green-200 text-green-700 rounded-lg">
          {success}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-xl shadow-sm border border-gray-100">
            <div className="border-b border-gray-100">
              <nav className="flex">
                {(['plan', 'registration', 'review'] as const).map((stage) => (
                  <button
                    key={stage}
                    onClick={() => setActiveTab(stage)}
                    className={`px-6 py-4 text-sm font-medium border-b-2 transition-colors ${
                      activeTab === stage
                        ? 'border-blue-600 text-blue-600'
                        : 'border-transparent text-gray-500 hover:text-gray-700'
                    } ${
                      record.current_stage === stage
                        ? 'bg-blue-50'
                        : ''
                    }`}
                  >
                    {STAGE_LABELS[stage]}
                    {record.current_stage === stage && (
                      <span className="ml-2 w-2 h-2 inline-block bg-blue-600 rounded-full"></span>
                    )}
                  </button>
                ))}
              </nav>
            </div>

            <div className="p-6">
              {activeTab === 'plan' && (
                <div className="space-y-4">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">免疫计划信息</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-500">疫苗类型</label>
                      <p className="mt-1 text-gray-900">{record.vaccine_type}</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-500">疫苗批次</label>
                      <p className="mt-1 text-gray-900">{record.vaccine_batch}</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-500">动物类型</label>
                      <p className="mt-1 text-gray-900">{record.animal_type}</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-500">接种数量</label>
                      <p className="mt-1 text-gray-900">{record.animal_count} 头/羽</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-500">接种日期</label>
                      <p className="mt-1 text-gray-900">{record.inoculation_date}</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-500">操作员</label>
                      <p className="mt-1 text-gray-900">{record.operator}</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-500">截止日期</label>
                      <p className="mt-1 text-gray-900">{record.due_date}</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-500">补正次数</label>
                      <p className="mt-1 text-gray-900">{record.correction_count} 次</p>
                    </div>
                  </div>
                  {record.is_abnormal && (
                    <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg">
                      <label className="block text-sm font-medium text-red-700">异常原因</label>
                      <p className="mt-1 text-red-900">{record.abnormal_reason}</p>
                    </div>
                  )}
                  {record.correction_reason && (
                    <div className="mt-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                      <label className="block text-sm font-medium text-yellow-700">补正原因</label>
                      <p className="mt-1 text-yellow-900">{record.correction_reason}</p>
                    </div>
                  )}
                  {record.plan && (
                    <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                      <h4 className="font-medium text-blue-900 mb-2">关联计划</h4>
                      <p className="text-sm text-blue-700">
                        {record.plan.plan_no} - {record.plan.plan_name}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'registration' && (
                <div className="space-y-4">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">接种登记信息</h3>
                  {record.registration ? (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-sm font-medium text-gray-500">实际接种数量</label>
                          <p className="mt-1 text-gray-900">{record.registration.actual_count} 头/羽</p>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-500">接种部位</label>
                          <p className="mt-1 text-gray-900">{record.registration.vaccination_site}</p>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-500">疫苗生产厂家</label>
                          <p className="mt-1 text-gray-900">{record.registration.vaccine_manufacturer}</p>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-500">操作员签字</label>
                          <p className="mt-1 text-gray-900">{record.registration.operator_signature}</p>
                        </div>
                      </div>
                      {record.registration.remarks && (
                        <div>
                          <label className="block text-sm font-medium text-gray-500">备注</label>
                          <p className="mt-1 text-gray-900">{record.registration.remarks}</p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <p className="text-gray-500">暂无接种登记信息</p>
                      {canInoculate && (
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">实际接种数量</label>
                            <input
                              type="number"
                              value={registrationForm.actual_count}
                              onChange={(e) => setRegistrationForm({ ...registrationForm, actual_count: parseInt(e.target.value) })}
                              min="1"
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">接种部位</label>
                            <input
                              type="text"
                              value={registrationForm.vaccination_site}
                              onChange={(e) => setRegistrationForm({ ...registrationForm, vaccination_site: e.target.value })}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                              placeholder="例如：颈部肌肉注射"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">疫苗生产厂家</label>
                            <input
                              type="text"
                              value={registrationForm.vaccine_manufacturer}
                              onChange={(e) => setRegistrationForm({ ...registrationForm, vaccine_manufacturer: e.target.value })}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">操作员签字</label>
                            <input
                              type="text"
                              value={registrationForm.operator_signature}
                              onChange={(e) => setRegistrationForm({ ...registrationForm, operator_signature: e.target.value })}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            />
                          </div>
                          <div className="col-span-2">
                            <label className="block text-sm font-medium text-gray-700 mb-1">备注</label>
                            <textarea
                              value={registrationForm.remarks}
                              onChange={(e) => setRegistrationForm({ ...registrationForm, remarks: e.target.value })}
                              rows={3}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                  {canInoculate && !record.registration && (
                    <button
                      onClick={handleSaveRegistration}
                      className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                    >
                      保存接种登记
                    </button>
                  )}
                </div>
              )}

              {activeTab === 'review' && (
                <div className="space-y-4">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">异常复查信息</h3>
                  {record.review ? (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-sm font-medium text-gray-500">异常类型</label>
                          <p className="mt-1 text-gray-900">{ABNORMAL_TYPE_LABELS[record.review.abnormal_type]}</p>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-500">异常数量</label>
                          <p className="mt-1 text-gray-900">{record.review.abnormal_count} 头/羽</p>
                        </div>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-500">处理措施</label>
                        <p className="mt-1 text-gray-900">{record.review.handling_measures}</p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-500">复查结果</label>
                        <p className="mt-1 text-gray-900">{record.review.review_result}</p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-500">复查人签字</label>
                        <p className="mt-1 text-gray-900">{record.review.reviewer_signature}</p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <p className="text-gray-500">暂无复查信息</p>
                      {canAbnormalReview && (
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">异常类型</label>
                            <select
                              value={reviewForm.abnormal_type}
                              onChange={(e) => setReviewForm({ ...reviewForm, abnormal_type: e.target.value as any })}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            >
                              <option value="vaccine_reaction">疫苗反应</option>
                              <option value="material_shortage">缺料</option>
                              <option value="other">其他</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">异常数量</label>
                            <input
                              type="number"
                              value={reviewForm.abnormal_count}
                              onChange={(e) => setReviewForm({ ...reviewForm, abnormal_count: parseInt(e.target.value) })}
                              min="0"
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            />
                          </div>
                          <div className="col-span-2">
                            <label className="block text-sm font-medium text-gray-700 mb-1">处理措施</label>
                            <textarea
                              value={reviewForm.handling_measures}
                              onChange={(e) => setReviewForm({ ...reviewForm, handling_measures: e.target.value })}
                              rows={3}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                              placeholder="请描述采取的处理措施"
                            />
                          </div>
                          <div className="col-span-2">
                            <label className="block text-sm font-medium text-gray-700 mb-1">复查结果</label>
                            <textarea
                              value={reviewForm.review_result}
                              onChange={(e) => setReviewForm({ ...reviewForm, review_result: e.target.value })}
                              rows={3}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                              placeholder="请描述复查结果"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">复查人签字</label>
                            <input
                              type="text"
                              value={reviewForm.reviewer_signature}
                              onChange={(e) => setReviewForm({ ...reviewForm, reviewer_signature: e.target.value })}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                  {canAbnormalReview && !record.review && (
                    <button
                      onClick={handleSaveReview}
                      className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                    >
                      保存复查数据
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-gray-100">
            <div className="p-6 border-b border-gray-100">
              <h3 className="text-lg font-semibold text-gray-900">操作日志</h3>
            </div>
            <div className="p-6 space-y-4 max-h-96 overflow-y-auto">
              {logs.map((log, index) => {
                const operatorName = log.operator_name || log.operator?.real_name
                return (
                  <div key={log.id} className="flex items-start space-x-4">
                    <div className="relative">
                      <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 text-sm font-medium">
                        {operatorName?.charAt(0) || '操'}
                      </div>
                      {index < logs.length - 1 && (
                        <div className="absolute top-8 left-1/2 w-0.5 h-8 bg-gray-200 -translate-x-1/2"></div>
                      )}
                    </div>
                    <div className="flex-1 pb-6">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-medium text-gray-900">
                          {operatorName || '未知用户'}
                          <span className="text-gray-500 font-normal ml-2">
                            ({log.operator ? ROLE_LABELS[log.operator.role] : ''})
                          </span>
                        </p>
                        <p className="text-xs text-gray-400">{log.created_at}</p>
                      </div>
                      <p className="text-sm text-gray-600 mt-1">{log.remark}</p>
                      {log.from_status && log.to_status && (
                        <p className="text-xs text-gray-400 mt-1">
                          {STATUS_LABELS[log.from_status as keyof typeof STATUS_LABELS]} →{' '}
                          {STATUS_LABELS[log.to_status as keyof typeof STATUS_LABELS]}
                        </p>
                      )}
                    </div>
                  </div>
                )
              })}
              {logs.length === 0 && (
                <p className="text-gray-500 text-center py-4">暂无操作日志</p>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">操作</h3>
            <div className="space-y-3">
              {canEdit && (
                <button
                  onClick={() => setShowEditModal(true)}
                  className="w-full px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 transition-colors font-medium"
                >
                  编辑/补正
                </button>
              )}
              {canSubmit && (
                <button
                  onClick={handleSubmit}
                  className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
                >
                  提交审核
                </button>
              )}
              {canAudit && (
                <>
                  <button
                    onClick={() => handleAudit(true)}
                    className="w-full px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors font-medium"
                  >
                    审核通过
                  </button>
                  <button
                    onClick={() => setShowRejectModal(true)}
                    className="w-full px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-medium"
                  >
                    退回补正
                  </button>
                </>
              )}
              {canReview && (
                <>
                  <button
                    onClick={() => handleReview(true)}
                    className="w-full px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors font-medium"
                  >
                    复核通过（办结）
                  </button>
                  <button
                    onClick={() => setShowRejectModal(true)}
                    className="w-full px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-medium"
                  >
                    退回补正
                  </button>
                </>
              )}
              {canArchive && (
                <button
                  onClick={handleArchive}
                  className="w-full px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors font-medium"
                >
                  归档
                </button>
              )}
              {!canEdit && !canSubmit && !canAudit && !canReview && !canArchive && !canInoculate && !canAbnormalReview && (
                <p className="text-gray-500 text-center py-4">暂无可操作项</p>
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">记录时间线</h3>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500">创建时间</span>
                <span className="text-gray-900">{record.created_at}</span>
              </div>
              {record.registered_at && (
                <div className="flex justify-between">
                  <span className="text-gray-500">登记时间</span>
                  <span className="text-gray-900">{record.registered_at}</span>
                </div>
              )}
              {record.audited_at && (
                <div className="flex justify-between">
                  <span className="text-gray-500">审核时间</span>
                  <span className="text-gray-900">{record.audited_at}</span>
                </div>
              )}
              {record.reviewed_at && (
                <div className="flex justify-between">
                  <span className="text-gray-500">复核时间</span>
                  <span className="text-gray-900">{record.reviewed_at}</span>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">责任人信息</h3>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500">登记员</span>
                <span className="text-gray-900">{record.registrar_name || '待指派'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">审核主管</span>
                <span className="text-gray-900">{record.auditor_name || '待审核'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">场长复核</span>
                <span className="text-gray-900">{record.reviewer_name || '待复核'}</span>
              </div>
            </div>
          </div>


          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">📋 待办提示</h3>
            {record.status === 'completed' ? (
              <span className="px-3 py-1 bg-green-100 text-green-800 text-sm font-medium rounded-full">
                已办结
              </span>
            ) : (
              <div className="space-y-3 text-sm">
                {record.role_scope && (
                  <div className="flex justify-between">
                    <span className="text-gray-500">当前责任范围</span>
                    <span className="text-gray-900">{record.role_scope}</span>
                  </div>
                )}
                {record.next_owner_role && (
                  <div className="flex justify-between">
                    <span className="text-gray-500">下一责任人</span>
                    <span className="text-gray-900">{ROLE_LABELS[record.next_owner_role as keyof typeof ROLE_LABELS] || record.next_owner_role}</span>
                  </div>
                )}
                {record.next_action_label && (
                  <div className="flex justify-between">
                    <span className="text-gray-500">推荐动作</span>
                    <span
                      className={`px-2 py-1 text-xs font-medium rounded-full ${
                        record.status === 'pending_correction'
                          ? 'bg-yellow-100 text-yellow-800'
                          : record.status === 'reviewing'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-green-100 text-green-800'
                      }`}
                    >
                      {record.next_action_label}
                    </span>
                  </div>
                )}
                {!record.role_scope && !record.next_owner_role && !record.next_action_label && (
                  <p className="text-gray-500 text-center py-4">暂无待办信息</p>
                )}
              </div>
            )}
          </div>

          {record.material_shortage && (
            <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-6">
              <h4 className="font-medium text-yellow-800 mb-2">⚠️ 缺料提醒</h4>
              <p className="text-sm text-yellow-700">该记录存在材料短缺情况，请及时补充疫苗库存。</p>
            </div>
          )}
          {record.timeout && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-6">
              <h4 className="font-medium text-red-800 mb-2">⚠️ 超时提醒</h4>
              <p className="text-sm text-red-700">该记录已超时：{record.timeout_reason}</p>
            </div>
          )}
        </div>
      </div>

      {showEditModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl p-8 max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            <h2 className="text-xl font-bold text-gray-900 mb-6">
              {record.correction_count > 0 ? '补正记录' : '编辑记录'}
            </h2>
            <form onSubmit={handleCorrect} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">疫苗类型</label>
                  <input
                    type="text"
                    value={editForm.vaccine_type}
                    onChange={(e) => setEditForm({ ...editForm, vaccine_type: e.target.value })}
                    required
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">疫苗批次</label>
                  <input
                    type="text"
                    value={editForm.vaccine_batch}
                    onChange={(e) => setEditForm({ ...editForm, vaccine_batch: e.target.value })}
                    required
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">动物类型</label>
                  <input
                    type="text"
                    value={editForm.animal_type}
                    onChange={(e) => setEditForm({ ...editForm, animal_type: e.target.value })}
                    required
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">接种数量</label>
                  <input
                    type="number"
                    value={editForm.animal_count}
                    onChange={(e) => setEditForm({ ...editForm, animal_count: parseInt(e.target.value) })}
                    required
                    min="1"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">接种日期</label>
                  <input
                    type="date"
                    value={editForm.inoculation_date}
                    onChange={(e) => setEditForm({ ...editForm, inoculation_date: e.target.value })}
                    required
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">操作员</label>
                  <input
                    type="text"
                    value={editForm.operator}
                    onChange={(e) => setEditForm({ ...editForm, operator: e.target.value })}
                    required
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
              </div>
              <div className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  id="is_abnormal"
                  checked={editForm.is_abnormal}
                  onChange={(e) => setEditForm({ ...editForm, is_abnormal: e.target.checked })}
                  className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                />
                <label htmlFor="is_abnormal" className="text-sm font-medium text-gray-700">
                  是否异常
                </label>
              </div>
              {editForm.is_abnormal && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">异常原因</label>
                  <textarea
                    value={editForm.abnormal_reason}
                    onChange={(e) => setEditForm({ ...editForm, abnormal_reason: e.target.value })}
                    rows={3}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="请详细描述异常原因"
                  />
                </div>
              )}
              {record.correction_count > 0 && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">补正说明</label>
                  <textarea
                    value={editForm.correction_reason}
                    onChange={(e) => setEditForm({ ...editForm, correction_reason: e.target.value })}
                    rows={3}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="请说明本次补正的内容"
                  />
                </div>
              )}
              <div className="flex space-x-4 pt-4">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  保存
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showRejectModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl p-8 max-w-lg w-full mx-4">
            <h2 className="text-xl font-bold text-gray-900 mb-6">退回补正</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">退回原因</label>
                <textarea
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  rows={4}
                  required
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="请详细说明退回原因"
                />
              </div>
              <div className="flex space-x-4">
                <button
                  onClick={() => {
                    setShowRejectModal(false)
                    setRejectReason('')
                  }}
                  className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  取消
                </button>
                <button
                  onClick={() => {
                    if (canAudit) {
                      handleAudit(false)
                    } else if (canReview) {
                      handleReview(false)
                    }
                  }}
                  disabled={!rejectReason.trim()}
                  className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
                >
                  确认退回
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default RecordDetailPage
