'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import {
  ArrowLeft,
  User,
  Phone,
  Calendar,
  FileText,
  CreditCard,
  Receipt,
  Upload,
  Download,
  Trash2,
  Send,
  RotateCcw,
  CheckCircle2,
  FileCheck,
  Archive,
  MessageSquare,
  AlertTriangle,
  Clock,
  Loader2,
  X,
  DollarSign,
  Package,
  Database,
  User as UserIcon,
} from 'lucide-react'
import dayjs from 'dayjs'
import ProtectedRoute from '@/components/ProtectedRoute'
import Layout from '@/components/Layout'
import ProcessingTimeline from '@/components/ProcessingTimeline'
import { getDisplayStatus, getDisplayStatusColor, ABNORMAL_TYPE_LABELS } from '@/components/QuoteCard'
import { quotesApi } from '@/lib/api'
import { useAuthStore, getRoleLabel } from '@/lib/auth'
import type { RepairQuote, AttachmentType, ProcessingRecord, AuditNote, QuoteStatus } from '@/types'

const EVIDENCE_TABS: {
  type: AttachmentType
  label: string
  icon: typeof FileText
  color: string
}[] = [
  { type: 'quote_confirm', label: '报价确认', icon: FileText, color: 'blue' },
  { type: 'payment', label: '客户支付', icon: CreditCard, color: 'green' },
  { type: 'invoice', label: '发票回写', icon: Receipt, color: 'purple' },
]

const COLOR_MAP: Record<string, { bg: string; text: string; border: string; hover: string }> = {
  blue: { bg: 'bg-blue-50', text: 'text-blue-600', border: 'border-blue-200', hover: 'hover:bg-blue-100' },
  green: { bg: 'bg-green-50', text: 'text-green-600', border: 'border-green-200', hover: 'hover:bg-green-100' },
  purple: { bg: 'bg-purple-50', text: 'text-purple-600', border: 'border-purple-200', hover: 'hover:bg-purple-100' },
}

export default function QuoteDetailPage() {
  const params = useParams()
  const router = useRouter()
  const { role, user } = useAuthStore()
  const quoteId = params.id as string

  const [quote, setQuote] = useState<RepairQuote | null>(null)
  const [loading, setLoading] = useState(true)
  const [activeEvidenceTab, setActiveEvidenceTab] = useState<AttachmentType>('quote_confirm')
  const [showReturnModal, setShowReturnModal] = useState(false)
  const [returnOpinion, setReturnOpinion] = useState('')
  const [showSupplementModal, setShowSupplementModal] = useState(false)
  const [supplementReason, setSupplementReason] = useState('')
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [auditNotes, setAuditNotes] = useState<AuditNote[]>([])
  const [processingRecords, setProcessingRecords] = useState<ProcessingRecord[]>([])
  const [showAmountModal, setShowAmountModal] = useState(false)
  const [actualAmountInput, setActualAmountInput] = useState('')

  useEffect(() => {
    fetchQuoteDetail()
  }, [quoteId])

  const fetchQuoteDetail = async () => {
    setLoading(true)
    try {
      const response = await quotesApi.get(quoteId)
      setQuote(response.data.data)
      setAuditNotes(response.data.data.audit_notes || [])
      setProcessingRecords(response.data.data.processing_records || [])
    } catch (e) {
      console.error('获取报价单详情失败', e)
      setQuote(null)
    } finally {
      setLoading(false)
    }
  }

  const getTargetStatus = (action: 'submit' | 'return' | 'audit' | 'review' | 'archive'): QuoteStatus => {
    switch (action) {
      case 'submit':
        return 'pending_review'
      case 'return':
        return 'returned'
      case 'audit':
        return 'audited'
      case 'review':
        return 'completed'
      case 'archive':
        return 'archived'
    }
  }

  const handleAction = async (action: 'submit' | 'return' | 'audit' | 'review' | 'archive') => {
    if (action === 'return') {
      setShowReturnModal(true)
      return
    }
    if (action === 'submit' && quote?.status === 'returned') {
      setShowSupplementModal(true)
      return
    }
    if (!quote) return

    setActionLoading(action)
    try {
      const to_status = getTargetStatus(action)
      const allAttachmentIds = (quote.attachments || []).map((a) => a.id)
      const response = await quotesApi.transition(quoteId, {
        to_status,
        version: quote.version,
        remark: '',
        return_opinion: '',
        supplement_reason: '',
        evidence_ids: allAttachmentIds,
      })
      if (response?.data?.data) {
        setQuote(response.data.data)
      }
      await fetchQuoteDetail()
    } catch (e: any) {
      console.error(`执行${action}失败`, e)
      alert(e?.response?.data?.message || '操作失败')
    } finally {
      setActionLoading(null)
    }
  }

  const handleReturnSubmit = async () => {
    if (!returnOpinion.trim()) {
      alert('请填写退回意见')
      return
    }
    if (!quote) return
    setActionLoading('return')
    try {
      const allAttachmentIds = (quote.attachments || []).map((a) => a.id)
      await quotesApi.transition(quoteId, {
        to_status: 'returned',
        version: quote.version,
        remark: '',
        return_opinion: returnOpinion,
        supplement_reason: '',
        evidence_ids: allAttachmentIds,
      })
      setShowReturnModal(false)
      setReturnOpinion('')
      await fetchQuoteDetail()
    } catch (e: any) {
      console.error('退回失败', e)
      alert(e?.response?.data?.message || '退回失败')
    } finally {
      setActionLoading(null)
    }
  }

  const handleSupplementSubmit = async () => {
    if (!supplementReason.trim()) {
      alert('请填写补正说明')
      return
    }
    if (!quote) return
    setActionLoading('submit')
    try {
      const allAttachmentIds = (quote.attachments || []).map((a) => a.id)
      await quotesApi.transition(quoteId, {
        to_status: 'pending_review',
        version: quote.version,
        remark: '',
        return_opinion: '',
        supplement_reason: supplementReason,
        evidence_ids: allAttachmentIds,
      })
      setShowSupplementModal(false)
      setSupplementReason('')
      await fetchQuoteDetail()
    } catch (e: any) {
      console.error('补正提交失败', e)
      alert(e?.response?.data?.message || '补正提交失败')
    } finally {
      setActionLoading(null)
    }
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !quote) return
    try {
      await quotesApi.uploadAttachment(quoteId, {
        type: activeEvidenceTab,
        file_name: file.name,
        file_path: '/uploads/' + file.name,
        file_size: file.size,
      })
      await fetchQuoteDetail()
    } catch (err: any) {
      console.error('上传失败', err)
      alert(err?.response?.data?.message || '上传失败')
    }
  }

  const handleDeleteAttachment = async (attachmentId: number) => {
    if (!confirm('确定要删除该附件吗？')) {
      return
    }
    try {
      await quotesApi.deleteAttachment(quoteId, attachmentId)
      await fetchQuoteDetail()
    } catch (e: any) {
      console.error('删除失败', e)
      alert(e?.response?.data?.message || '删除失败')
    }
  }

  const canEditAmount = (): boolean => {
    if (!quote || !user) return false
    if (role === 'manager') return true
    if (role === 'registrar' && quote.created_by === user.id) return true
    return false
  }

  const handleOpenAmountModal = () => {
    if (!quote) return
    setActualAmountInput(quote.actual_amount ? String(quote.actual_amount) : '')
    setShowAmountModal(true)
  }

  const handleAmountSubmit = async () => {
    if (!quote) return
    const amount = parseFloat(actualAmountInput)
    if (isNaN(amount) || amount <= 0) {
      alert('请输入大于 0 的金额')
      return
    }
    setActionLoading('amount')
    try {
      const response = await quotesApi.updateActualAmount(quoteId, {
        actual_amount: amount,
        version: quote.version,
      })
      if (response.data.code === 0) {
        setShowAmountModal(false)
        await fetchQuoteDetail()
      }
    } catch (e: any) {
      console.error('更新金额失败', e)
      alert(e?.response?.data?.message || '更新金额失败')
    } finally {
      setActionLoading(null)
    }
  }

  if (loading) {
    return (
      <ProtectedRoute>
        <Layout>
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
          </div>
        </Layout>
      </ProtectedRoute>
    )
  }

  if (!quote) {
    return (
      <ProtectedRoute>
        <Layout>
          <div className="text-center py-20 text-gray-500">
            <FileText className="w-12 h-12 mx-auto mb-2 opacity-50" />
            <p>未找到该报价单</p>
          </div>
        </Layout>
      </ProtectedRoute>
    )
  }

  const attachments = quote.attachments || []
  const filteredAttachments = attachments.filter((a) => a.type === activeEvidenceTab)
  const availableActions = getAvailableActions(role, quote.status)

  return (
    <ProtectedRoute>
      <Layout>
        <div className="space-y-6">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <button
                onClick={() => router.back()}
                className="p-2 rounded-lg border border-gray-300 hover:bg-gray-50 transition-colors"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div>
                <div className="flex items-center gap-3">
                  <h1 className="text-xl font-bold text-gray-900">{quote.quote_no}</h1>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getDisplayStatusColor(quote.status)}`}
                  >
                    {getDisplayStatus(quote.status)}
                  </span>
                  {quote.is_overdue && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700">
                      <AlertTriangle className="w-3 h-3" />
                      已逾期
                    </span>
                  )}
                </div>
                <p className="text-sm text-gray-500 mt-0.5">版本 v{quote.version}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {availableActions.submit && (
                <ActionButton
                  label={quote.status === 'returned' ? '补正提交' : '提交审核'}
                  icon={Send}
                  color="blue"
                  loading={actionLoading === 'submit'}
                  onClick={() => handleAction('submit')}
                />
              )}
              {availableActions.return && (
                <ActionButton
                  label="退回补正"
                  icon={RotateCcw}
                  color="red"
                  loading={actionLoading === 'return'}
                  onClick={() => handleAction('return')}
                />
              )}
              {availableActions.audit && (
                <ActionButton
                  label="审核通过"
                  icon={CheckCircle2}
                  color="green"
                  loading={actionLoading === 'audit'}
                  onClick={() => handleAction('audit')}
                />
              )}
              {availableActions.review && (
                <ActionButton
                  label="复核通过"
                  icon={FileCheck}
                  color="indigo"
                  loading={actionLoading === 'review'}
                  onClick={() => handleAction('review')}
                />
              )}
              {availableActions.archive && (
                <ActionButton
                  label="归档"
                  icon={Archive}
                  color="gray"
                  loading={actionLoading === 'archive'}
                  onClick={() => handleAction('archive')}
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              <div className="bg-white rounded-xl border border-gray-200 p-6">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">基本信息</h2>
                <div className="grid grid-cols-2 gap-4">
                  <InfoItem icon={User} label="客户姓名" value={quote.customer_name} />
                  <InfoItem icon={Phone} label="联系电话" value={quote.phone} />
                  <InfoItem icon={Package} label="设备类型" value={quote.device_type} />
                  <InfoItem icon={FileText} label="设备型号" value={quote.device_model} />
                  <InfoItem
                    icon={DollarSign}
                    label="预估金额"
                    value={`¥${quote.estimated_amount.toFixed(2)}`}
                  />
                  <InfoItem
                    icon={DollarSign}
                    label="实际金额"
                    value={quote.actual_amount ? `¥${quote.actual_amount.toFixed(2)}` : '—'}
                  />
                  <InfoItem
                    icon={Calendar}
                    label="创建时间"
                    value={dayjs(quote.created_at).format('YYYY-MM-DD HH:mm')}
                  />
                  <InfoItem
                    icon={Clock}
                    label="截止时间"
                    value={quote.deadline_at ? dayjs(quote.deadline_at).format('YYYY-MM-DD HH:mm') : '—'}
                  />
                </div>
                <div className="mt-4 pt-4 border-t border-gray-100">
                  <div className="text-sm text-gray-500 mb-1">故障描述</div>
                  <div className="text-sm text-gray-900">{quote.fault_desc}</div>
                </div>

                {(quote.import_batch?.batch_no || quote.import_batch_no || quote.data_source === 'import' || quote.offline_ledger_no || (quote.abnormal_reasons && quote.abnormal_reasons.length > 0)) && (
                  <div className="mt-4 pt-4 border-t border-gray-100">
                    <div className="text-sm font-medium text-gray-900 mb-3">导入信息</div>
                    <div className="grid grid-cols-2 gap-4">
                      {(quote.import_batch?.batch_no || quote.import_batch_no) && (
                        <InfoItem
                          icon={Database}
                          label="导入批次号"
                          value={quote.import_batch?.batch_no || quote.import_batch_no || ''}
                        />
                      )}
                      {quote.data_source && (
                        <InfoItem
                          icon={Upload}
                          label="数据来源"
                          value={quote.data_source === 'import' ? '批量导入' : quote.data_source === 'online' ? '线上录入' : quote.data_source}
                        />
                      )}
                      {quote.offline_ledger_no && (
                        <InfoItem
                          icon={FileText}
                          label="离线台账号"
                          value={quote.offline_ledger_no}
                        />
                      )}
                      {quote.import_batch?.importer?.name && (
                        <InfoItem
                          icon={UserIcon}
                          label="批次导入人"
                          value={quote.import_batch.importer.name}
                        />
                      )}
                      {quote.import_batch?.imported_at && (
                        <InfoItem
                          icon={Calendar}
                          label="批次导入时间"
                          value={dayjs(quote.import_batch.imported_at).format('YYYY-MM-DD HH:mm')}
                        />
                      )}
                    </div>

                    {quote.abnormal_reasons && quote.abnormal_reasons.length > 0 && (
                      <div className="mt-4 pt-4 border-t border-gray-100">
                        <div className="flex items-center gap-2 mb-3">
                          <AlertTriangle className="w-4 h-4 text-red-500" />
                          <span className="text-sm font-medium text-gray-900">异常原因</span>
                        </div>
                        <div className="space-y-2">
                          {quote.abnormal_reasons.map((reason) => (
                            <div
                              key={reason.id}
                              className={`p-3 rounded-lg border ${
                                reason.resolved
                                  ? 'bg-green-50 border-green-200'
                                  : 'bg-red-50 border-red-200'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex-1">
                                  <div className="flex items-center gap-2 mb-1">
                                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-red-100 text-red-700">
                                      {ABNORMAL_TYPE_LABELS[reason.type] || reason.type}
                                    </span>
                                    <span
                                      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                                        reason.resolved
                                          ? 'bg-green-100 text-green-700'
                                          : 'bg-orange-100 text-orange-700'
                                      }`}
                                    >
                                      {reason.resolved ? '已解决' : '未解决'}
                                    </span>
                                  </div>
                                  <div className="text-sm text-gray-700">{reason.description}</div>
                                </div>
                                <div className="text-xs text-gray-400 flex-shrink-0">
                                  {dayjs(reason.created_at).format('MM-DD HH:mm')}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="bg-white rounded-xl border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-semibold text-gray-900">证据材料</h2>
                  <label className="inline-flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-blue-600 bg-blue-50 rounded-lg hover:bg-blue-100 cursor-pointer transition-colors">
                    <Upload className="w-4 h-4" />
                    上传文件
                    <input
                      type="file"
                      className="hidden"
                      onChange={handleFileUpload}
                      accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                    />
                  </label>
                </div>

                <div className="flex items-center gap-2 mb-4 border-b border-gray-200 pb-2">
                  {EVIDENCE_TABS.map((tab) => {
                    const Icon = tab.icon
                    const count = attachments.filter((a) => a.type === tab.type).length
                    return (
                      <button
                        key={tab.type}
                        onClick={() => setActiveEvidenceTab(tab.type)}
                        className={`flex items-center gap-1.5 px-4 py-2 rounded-t-lg text-sm font-medium border-b-2 -mb-[9px] transition-all ${
                          activeEvidenceTab === tab.type
                            ? 'border-blue-600 text-blue-600'
                            : 'border-transparent text-gray-500 hover:text-gray-700'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        {tab.label}
                        <span
                          className={`ml-1 px-1.5 py-0.5 text-xs rounded-full ${
                            count > 0 ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-500'
                          }`}
                        >
                          {count}
                        </span>
                      </button>
                    )
                  })}
                </div>

                {activeEvidenceTab === 'quote_confirm' && (
                  <div className="mb-4 p-4 bg-blue-50 rounded-xl">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-sm text-gray-600 mb-1">实际金额</div>
                        <div className="text-2xl font-bold text-gray-900">
                          {quote.actual_amount ? `¥${quote.actual_amount.toFixed(2)}` : '未录入'}
                        </div>
                      </div>
                      {canEditAmount() && (
                        <button
                          onClick={handleOpenAmountModal}
                          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors"
                        >
                          <DollarSign className="w-4 h-4" />
                          {quote.actual_amount ? '更新金额' : '录入金额'}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  {filteredAttachments.length === 0 ? (
                    <div className="text-center py-8 text-gray-400">
                      <FileText className="w-10 h-10 mx-auto mb-2 opacity-50" />
                      <p>暂无{EVIDENCE_TABS.find((t) => t.type === activeEvidenceTab)?.label}材料</p>
                    </div>
                  ) : (
                    filteredAttachments.map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <div className="p-2 bg-white rounded-lg border border-gray-200">
                            <FileText className="w-5 h-5 text-gray-500" />
                          </div>
                          <div>
                            <div className="text-sm font-medium text-gray-900">{att.file_name}</div>
                            <div className="text-xs text-gray-500 mt-0.5">
                              {(att.file_size / 1024).toFixed(1)} KB ·{' '}
                              {dayjs(att.uploaded_at).format('MM-DD HH:mm')}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <button className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors">
                            <Download className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteAttachment(att.id)}
                            className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="bg-white rounded-xl border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-semibold text-gray-900">审计备注</h2>
                </div>

                <div className="space-y-3">
                  {auditNotes.length === 0 ? (
                    <div className="text-center py-4 text-gray-400 text-sm">
                      暂无审计备注
                    </div>
                  ) : (
                    auditNotes.map((note) => {
                      const isImportConflict = note.content.includes('导入失败') ||
                        note.content.includes('重复导入') ||
                        note.content.includes('导入冲突') ||
                        note.content.includes('重复')

                      return (
                        <div key={note.id} className="flex gap-3">
                          <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center flex-shrink-0">
                            <User className="w-4 h-4 text-blue-600" />
                          </div>
                          <div className="flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-medium text-gray-900">{note.operator_name}</span>
                              <span className="text-xs text-gray-400">
                                {dayjs(note.created_at).format('YYYY-MM-DD HH:mm')}
                              </span>
                              {isImportConflict && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-orange-100 text-orange-700">
                                  导入冲突
                                </span>
                              )}
                            </div>
                            <p className="text-sm text-gray-600 mt-1">{note.content}</p>
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-6">
              <div className="bg-white rounded-xl border border-gray-200 p-6">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">处理流程</h2>
                <div className="space-y-3">
                  {(['pending_review', 'returned', 'completed_group'] as const).map((s, idx) => {
                    const isCompletedGroup = s === 'completed_group'
                    const actualStatuses: QuoteStatus[] = isCompletedGroup ? ['audited', 'completed', 'archived'] : [s as QuoteStatus]
                    const isCurrent = isCompletedGroup
                      ? actualStatuses.includes(quote.status)
                      : quote.status === s
                    const isDone = isCompletedGroup
                      ? actualStatuses.includes(quote.status)
                      : (['pending_review', 'returned', 'audited', 'completed', 'archived'].indexOf(quote.status) >=
                         ['pending_review', 'returned', 'audited', 'completed', 'archived'].indexOf(s as QuoteStatus))
                    const displayLabel = isCompletedGroup ? '签收完成' : getDisplayStatus(s as QuoteStatus)

                    return (
                      <div key={s} className="flex items-center gap-3">
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                            isDone
                              ? isCurrent
                                ? 'bg-blue-600 text-white ring-4 ring-blue-100'
                                : 'bg-green-500 text-white'
                              : 'bg-gray-100 text-gray-400'
                          }`}
                        >
                          {isDone && !isCurrent ? (
                            <CheckCircle2 className="w-5 h-5" />
                          ) : (
                            idx + 1
                          )}
                        </div>
                        <div>
                          <div
                            className={`text-sm font-medium ${
                              isCurrent
                                ? 'text-blue-600'
                                : isDone
                                ? 'text-gray-900'
                                : 'text-gray-400'
                            }`}
                          >
                            {displayLabel}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              <ProcessingTimeline records={processingRecords} />
            </div>
          </div>
        </div>

        {showReturnModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
              <div className="flex items-center justify-between p-6 border-b border-gray-100">
                <h3 className="text-lg font-semibold text-gray-900">退回补正</h3>
                <button
                  onClick={() => setShowReturnModal(false)}
                  className="p-1 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-6">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  退回意见 / 补正原因
                </label>
                <textarea
                  value={returnOpinion}
                  onChange={(e) => setReturnOpinion(e.target.value)}
                  rows={4}
                  placeholder="请详细说明需要补正的内容..."
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none resize-none"
                />
              </div>
              <div className="flex items-center justify-end gap-3 p-6 border-t border-gray-100">
                <button
                  onClick={() => setShowReturnModal(false)}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                >
                  取消
                </button>
                <button
                  onClick={handleReturnSubmit}
                  disabled={actionLoading === 'return' || !returnOpinion.trim()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {actionLoading === 'return' && <Loader2 className="w-4 h-4 animate-spin" />}
                  确认退回
                </button>
              </div>
            </div>
          </div>
        )}

        {showSupplementModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
              <div className="flex items-center justify-between p-6 border-b border-gray-100">
                <h3 className="text-lg font-semibold text-gray-900">补正提交</h3>
                <button
                  onClick={() => setShowSupplementModal(false)}
                  className="p-1 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-6">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  补正原因
                </label>
                <textarea
                  value={supplementReason}
                  onChange={(e) => setSupplementReason(e.target.value)}
                  rows={4}
                  placeholder="请填写补正说明..."
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none resize-none"
                />
              </div>
              <div className="flex items-center justify-end gap-3 p-6 border-t border-gray-100">
                <button
                  onClick={() => setShowSupplementModal(false)}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                >
                  取消
                </button>
                <button
                  onClick={handleSupplementSubmit}
                  disabled={actionLoading === 'submit' || !supplementReason.trim()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {actionLoading === 'submit' && <Loader2 className="w-4 h-4 animate-spin" />}
                  确认提交
                </button>
              </div>
            </div>
          </div>
        )}

        {showAmountModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
              <div className="flex items-center justify-between p-6 border-b border-gray-100">
                <h3 className="text-lg font-semibold text-gray-900">
                  {quote?.actual_amount ? '更新实际金额' : '录入实际金额'}
                </h3>
                <button
                  onClick={() => setShowAmountModal(false)}
                  className="p-1 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-6">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  实际金额（元）
                </label>
                <input
                  type="number"
                  value={actualAmountInput}
                  onChange={(e) => setActualAmountInput(e.target.value)}
                  placeholder="请输入实际金额"
                  min="0.01"
                  step="0.01"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none text-lg"
                  autoFocus
                />
                <p className="text-xs text-gray-500 mt-2">金额必须大于 0</p>
              </div>
              <div className="flex items-center justify-end gap-3 p-6 border-t border-gray-100">
                <button
                  onClick={() => setShowAmountModal(false)}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                >
                  取消
                </button>
                <button
                  onClick={handleAmountSubmit}
                  disabled={
                    actionLoading === 'amount' ||
                    !actualAmountInput.trim() ||
                    parseFloat(actualAmountInput) <= 0
                  }
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {actionLoading === 'amount' && <Loader2 className="w-4 h-4 animate-spin" />}
                  确认
                </button>
              </div>
            </div>
          </div>
        )}
      </Layout>
    </ProtectedRoute>
  )
}

function InfoItem({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof User
  label: string
  value: string
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="p-2 bg-gray-50 rounded-lg">
        <Icon className="w-4 h-4 text-gray-500" />
      </div>
      <div>
        <div className="text-xs text-gray-500">{label}</div>
        <div className="text-sm font-medium text-gray-900 mt-0.5">{value}</div>
      </div>
    </div>
  )
}

function ActionButton({
  label,
  icon: Icon,
  color,
  loading,
  onClick,
}: {
  label: string
  icon: typeof Send
  color: 'blue' | 'red' | 'green' | 'indigo' | 'gray'
  loading?: boolean
  onClick?: () => void
}) {
  const colorClasses = {
    blue: 'bg-blue-600 hover:bg-blue-700 text-white',
    red: 'bg-red-600 hover:bg-red-700 text-white',
    green: 'bg-green-600 hover:bg-green-700 text-white',
    indigo: 'bg-indigo-600 hover:bg-indigo-700 text-white',
    gray: 'bg-gray-600 hover:bg-gray-700 text-white',
  }[color]

  return (
    <button
      onClick={onClick}
      disabled={loading}
      className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg disabled:opacity-50 disabled:cursor-not-allowed transition-colors ${colorClasses}`}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Icon className="w-4 h-4" />}
      {label}
    </button>
  )
}

function getAvailableActions(role: string | null, status: string) {
  return {
    submit: (role === 'registrar' || role === 'manager') && (status === 'returned'),
    return: (role === 'auditor' || role === 'reviewer' || role === 'manager') && status === 'pending_review',
    audit: (role === 'auditor' || role === 'manager') && status === 'pending_review',
    review: (role === 'reviewer' || role === 'manager') && status === 'audited',
    archive: (role === 'reviewer' || role === 'manager') && status === 'completed',
  }
}


