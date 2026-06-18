"use client"

import { useEffect, useState, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import {
  ArrowLeft,
  RefreshCw,
  Clock,
  User,
  AlertCircle,
  CheckCircle2,
  Send,
  RotateCcw,
  X,
} from 'lucide-react'
import clsx from 'clsx'
import Layout from '@/components/Layout'
import StatusBadge from '@/components/StatusBadge'
import CategoryBadge from '@/components/CategoryBadge'
import {
  getInspection,
  getAuditLogs,
  transitionStatus,
  updateInspection,
} from '@/lib/api'
import { hasRole, getUser } from '@/lib/auth'
import type {
  InspectionDetail,
  AuditLog,
  InspectionStatus,
  UserRole,
  DataCategory,
} from '@/types'
import { statusLabel, roleLabel } from '@/types'

interface Toast {
  id: number
  type: 'success' | 'error'
  message: string
}

export default function InspectionDetailPage() {
  const router = useRouter()
  const params = useParams()
  const id = params.id as string
  const user = getUser()

  const [inspection, setInspection] = useState<InspectionDetail | null>(null)
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [savingA, setSavingA] = useState(false)
  const [savingB, setSavingB] = useState(false)
  const [toasts, setToasts] = useState<Toast[]>([])

  const [batchNo, setBatchNo] = useState('')
  const [unitName, setUnitName] = useState('')
  const [unitAddress, setUnitAddress] = useState('')
  const [unitContact, setUnitContact] = useState('')
  const [unitPhone, setUnitPhone] = useState('')
  const [inspectionType, setInspectionType] = useState('')
  const [importSource, setImportSource] = useState('')
  const [dataCategory, setDataCategory] = useState<DataCategory>('smooth')
  const [importedRecordJson, setImportedRecordJson] = useState('')
  const [onlineRecordJson, setOnlineRecordJson] = useState('')

  const [evidence, setEvidence] = useState('')
  const [exceptionReason, setExceptionReason] = useState('')
  const [correctionNote, setCorrectionNote] = useState('')

  const showToast = (type: 'success' | 'error', message: string) => {
    const id = Date.now()
    setToasts((prev) => [...prev, { id, type, message }])
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 3000)
  }

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [detail, logs] = await Promise.all([
        getInspection(id),
        getAuditLogs(id),
      ])
      setInspection(detail)
      setAuditLogs(logs)
      setBatchNo(detail.batch_no)
      setUnitName(detail.unit_name)
      setUnitAddress(detail.unit_address)
      setUnitContact(detail.unit_contact)
      setUnitPhone(detail.unit_phone)
      setInspectionType(detail.inspection_type)
      setImportSource(detail.import_source)
      setDataCategory(detail.data_category)
      setImportedRecordJson(detail.imported_record_json || '')
      setOnlineRecordJson(detail.online_record_json || '')
      setEvidence(detail.evidence || '')
      setExceptionReason(detail.exception_reason || '')
      setCorrectionNote(detail.correction_note || '')
    } catch (err) {
      console.error('Failed to load inspection detail:', err)
      showToast('error', '加载失败，请刷新页面重试')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleTransition = async (
    targetStatus: InspectionStatus,
    extra?: { evidence?: string; exception_reason?: string; correction_note?: string; remark?: string }
  ) => {
    if (targetStatus === 'exception_return' && !exceptionReason.trim()) {
      showToast('error', '请填写异常原因')
      return
    }

    setSubmitting(true)
    try {
      await transitionStatus(id, {
        target_status: targetStatus,
        evidence: evidence.trim() || undefined,
        exception_reason: exceptionReason.trim() || undefined,
        correction_note: correctionNote.trim() || undefined,
        ...extra,
      })
      showToast('success', '操作成功')
      await loadData()
    } catch (err) {
      console.error('Failed to transition status:', err)
      showToast('error', '操作失败，请重试')
    } finally {
      setSubmitting(false)
    }
  }

  const handleSaveRegistration = async () => {
    setSavingA(true)
    try {
      await updateInspection(id, {
        batch_no: batchNo.trim() || undefined,
        unit_name: unitName.trim() || undefined,
        unit_address: unitAddress.trim() || undefined,
        unit_contact: unitContact.trim() || undefined,
        unit_phone: unitPhone.trim() || undefined,
        inspection_type: inspectionType.trim() || undefined,
        import_source: importSource.trim() || undefined,
        data_category: dataCategory,
        imported_record_json: importedRecordJson.trim() || undefined,
        online_record_json: onlineRecordJson.trim() || undefined,
      })
      showToast('success', '登记信息保存成功')
      await loadData()
    } catch (err) {
      console.error('Failed to save registration:', err)
      showToast('error', '保存登记信息失败，请重试')
    } finally {
      setSavingA(false)
    }
  }

  const handleSaveVerification = async () => {
    setSavingB(true)
    try {
      await updateInspection(id, {
        evidence: evidence.trim() || undefined,
        exception_reason: exceptionReason.trim() || undefined,
        correction_note: correctionNote.trim() || undefined,
      })
      showToast('success', '核验信息保存成功')
      await loadData()
    } catch (err) {
      console.error('Failed to save verification:', err)
      showToast('error', '保存核验信息失败，请重试')
    } finally {
      setSavingB(false)
    }
  }

  const formatJson = (jsonStr: string | null) => {
    if (!jsonStr) return '—'
    try {
      const parsed = JSON.parse(jsonStr)
      return JSON.stringify(parsed, null, 2)
    } catch {
      return jsonStr
    }
  }

  const isClerk = hasRole('clerk')
  const isSupervisor = hasRole('supervisor')
  const isStationChief = hasRole('station_chief')

  const canShowAction =
    isClerk || isSupervisor || isStationChief

  if (loading) {
    return (
      <Layout>
        <div className="flex items-center justify-center py-20">
          <RefreshCw className="h-8 w-8 animate-spin text-blue-600" />
          <span className="ml-2 text-gray-600">加载中...</span>
        </div>
      </Layout>
    )
  }

  if (!inspection) {
    return (
      <Layout>
        <div className="text-center py-20 text-gray-600">未找到检查单数据</div>
      </Layout>
    )
  }

  const getSubStageLabel = (): { label: string; color: string } | null => {
    if (inspection.status !== 'pending_sign') return null
    if (inspection.reviewed_by) return { label: '站点负责人确认中', color: 'text-purple-700 bg-purple-100' }
    if (inspection.handled_by) return { label: '监督员已办理，待站点负责人确认', color: 'text-blue-700 bg-blue-100' }
    if (inspection.submitted_at) return { label: '已提交，待监督员办理', color: 'text-yellow-700 bg-yellow-100' }
    return null
  }

  const subStage = getSubStageLabel()

  return (
    <Layout>
      <div className="space-y-6">
        <div className="fixed top-4 right-4 z-50 space-y-2">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={clsx(
                'flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg text-white min-w-[240px] animate-in slide-in-from-right',
                toast.type === 'success' ? 'bg-green-600' : 'bg-red-600'
              )}
            >
              {toast.type === 'success' ? (
                <CheckCircle2 className="h-5 w-5 flex-shrink-0" />
              ) : (
                <AlertCircle className="h-5 w-5 flex-shrink-0" />
              )}
              <span className="flex-1 text-sm">{toast.message}</span>
              <button
                onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
                className="hover:opacity-80"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button
              onClick={() => router.push('/dashboard')}
              className="inline-flex items-center px-3 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <ArrowLeft className="h-4 w-4 mr-1" />
              返回列表
            </button>
            <div>
              <div>
                <h1 className="text-xl font-bold text-gray-900">
                  {inspection.unit_name}
                </h1>
                <div className="flex items-center gap-2 mt-1">
                  <CategoryBadge category={inspection.data_category} />
                  <StatusBadge status={inspection.status} />
                  {subStage && (
                    <span className={clsx('text-xs px-2 py-0.5 rounded-full font-medium', subStage.color)}>
                      {subStage.label}
                    </span>
                  )}
                  <span className="text-sm text-gray-500">
                    批次号：{inspection.batch_no}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white rounded-lg border border-gray-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-gray-100">
              <h2 className="text-base font-semibold text-gray-900 flex items-center">
                <User className="h-5 w-5 mr-2 text-blue-600" />
                A. 单位检查单登记
              </h2>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-gray-500 mb-1">批次号</label>
                <input
                  type="text"
                  value={batchNo}
                  onChange={(e) => setBatchNo(e.target.value)}
                  className="w-full px-3 py-1.5 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-500 mb-1">单位名称</label>
                <input
                  type="text"
                  value={unitName}
                  onChange={(e) => setUnitName(e.target.value)}
                  className="w-full px-3 py-1.5 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-500 mb-1">单位地址</label>
                <input
                  type="text"
                  value={unitAddress}
                  onChange={(e) => setUnitAddress(e.target.value)}
                  className="w-full px-3 py-1.5 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-500 mb-1">联系人</label>
                <input
                  type="text"
                  value={unitContact}
                  onChange={(e) => setUnitContact(e.target.value)}
                  className="w-full px-3 py-1.5 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-500 mb-1">电话</label>
                <input
                  type="text"
                  value={unitPhone}
                  onChange={(e) => setUnitPhone(e.target.value)}
                  className="w-full px-3 py-1.5 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-500 mb-1">检查类型</label>
                <input
                  type="text"
                  value={inspectionType}
                  onChange={(e) => setInspectionType(e.target.value)}
                  className="w-full px-3 py-1.5 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-500 mb-1">导入来源</label>
                <input
                  type="text"
                  value={importSource}
                  onChange={(e) => setImportSource(e.target.value)}
                  className="w-full px-3 py-1.5 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-500 mb-1">数据类别</label>
                <select
                  value={dataCategory}
                  onChange={(e) => setDataCategory(e.target.value as DataCategory)}
                  className="w-full px-3 py-1.5 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                >
                  <option value="smooth">顺利</option>
                  <option value="missing_material">缺料</option>
                  <option value="timeout">超时</option>
                  <option value="return_correction">退回补正</option>
                  <option value="status_conflict">状态冲突</option>
                </select>
              </div>
              <div>
                <label className="block text-sm text-gray-500 mb-1">导入记录 JSON</label>
                <textarea
                  value={importedRecordJson}
                  onChange={(e) => setImportedRecordJson(e.target.value)}
                  rows={6}
                  placeholder="请输入或粘贴导入记录 JSON..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-500 mb-1">线上记录 JSON</label>
                <textarea
                  value={onlineRecordJson}
                  onChange={(e) => setOnlineRecordJson(e.target.value)}
                  rows={6}
                  placeholder="请输入或粘贴线上记录 JSON..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
            <div className="pt-4 mt-4 border-t border-gray-100">
              <button
                onClick={handleSaveRegistration}
                disabled={savingA}
                className="w-full inline-flex items-center justify-center px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {savingA ? (
                  <>
                    <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                    保存中...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4 mr-2" />
                    保存登记信息
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-gray-100">
              <h2 className="text-base font-semibold text-gray-900 flex items-center">
                <AlertCircle className="h-5 w-5 mr-2 text-orange-600" />
                B. 过程核验区
              </h2>
            </div>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-500">当前状态</span>
                <StatusBadge status={inspection.status} />
              </div>
              <div>
                <label className="block text-sm text-gray-500 mb-1">证据</label>
                <textarea
                  value={evidence}
                  onChange={(e) => setEvidence(e.target.value)}
                  rows={3}
                  placeholder="请输入核验证据..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-500 mb-1">异常原因</label>
                <textarea
                  value={exceptionReason}
                  onChange={(e) => setExceptionReason(e.target.value)}
                  rows={3}
                  placeholder="如有异常请填写原因..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-500 mb-1">退回补正说明</label>
                <textarea
                  value={correctionNote}
                  onChange={(e) => setCorrectionNote(e.target.value)}
                  rows={3}
                  placeholder="退回补正的相关说明..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
            <div className="pt-4 mt-4 border-t border-gray-100">
              <button
                onClick={handleSaveVerification}
                disabled={savingB}
                className="w-full inline-flex items-center justify-center px-4 py-2 text-sm font-medium text-white bg-orange-600 rounded-md hover:bg-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-500 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {savingB ? (
                  <>
                    <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                    保存中...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4 mr-2" />
                    保存核验信息
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-gray-100">
              <h2 className="text-base font-semibold text-gray-900 flex items-center">
                <CheckCircle2 className="h-5 w-5 mr-2 text-green-600" />
                C. 复核归档区
              </h2>
            </div>
            <div className="space-y-3">
              <InfoRow label="创建人" value={inspection.created_by} />
              <InfoRow
                label="办理人"
                value={inspection.handled_by || '—'}
              />
              <InfoRow
                label="复核人"
                value={inspection.reviewed_by || '—'}
              />
              <div className="border-t border-gray-100 my-3" />
              <InfoRow
                label="创建时间"
                value={formatTime(inspection.created_at)}
              />
              <InfoRow
                label="更新时间"
                value={formatTime(inspection.updated_at)}
              />
              <InfoRow
                label="提交时间"
                value={inspection.submitted_at ? formatTime(inspection.submitted_at) : '—'}
              />
              <InfoRow
                label="办理时间"
                value={inspection.handled_at ? formatTime(inspection.handled_at) : '—'}
              />
              <InfoRow
                label="复核时间"
                value={inspection.reviewed_at ? formatTime(inspection.reviewed_at) : '—'}
              />
            </div>
          </div>
        </div>

        {inspection.has_diff && inspection.diff_fields.length > 0 && (
          <div className="bg-white rounded-lg border border-gray-200 p-5 shadow-sm">
            <h2 className="text-base font-semibold text-gray-900 mb-4 flex items-center">
              <AlertCircle className="h-5 w-5 mr-2 text-red-600" />
              差异字段对比
            </h2>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-red-50">
                  <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    字段名
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    导入值
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    线上值
                  </th>
                </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {inspection.diff_fields.map((field) => (
                    <tr key={field.field_name} className="bg-red-50">
                      <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-red-800">
                        {field.field_label}
                      </td>
                      <td className="px-4 py-3 text-sm text-red-700">
                        {field.imported_value || '—'}
                      </td>
                      <td className="px-4 py-3 text-sm text-red-700">
                        {field.online_value || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {canShowAction && (
          <div className="bg-white rounded-lg border border-gray-200 p-5 shadow-sm">
            <h2 className="text-base font-semibold text-gray-900 mb-4 flex items-center">
              <Send className="h-5 w-5 mr-2 text-blue-600" />
              业务操作
            </h2>
            <div className="flex flex-wrap gap-3">
              {isClerk && inspection.status === 'pending_sign' && (
                <button
                  onClick={() => handleTransition('pending_sign', { remark: '消防文员提交' })}
                  disabled={submitting}
                  className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
                >
                  <Send className="h-4 w-4 mr-1" />
                  提交给监督员
                </button>
              )}
              {isClerk && inspection.status === 'exception_return' && (
                <button
                  onClick={() => handleTransition('pending_sign', { correction_note: correctionNote || undefined })}
                  disabled={submitting}
                  className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-orange-600 rounded-md hover:bg-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-500 disabled:opacity-50"
                >
                  <RotateCcw className="h-4 w-4 mr-1" />
                  补正后重新提交
                </button>
              )}
              {isSupervisor && inspection.status === 'pending_sign' && !inspection.handled_by && (
                <>
                  <button
                    onClick={() => handleTransition('pending_sign', { remark: '监督员核验通过，流转至站点负责人确认' })}
                    disabled={submitting}
                    className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-green-600 rounded-md hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4 mr-1" />
                    核验通过进入下一环节
                  </button>
                  <button
                    onClick={() => handleTransition('exception_return')}
                    disabled={submitting || !exceptionReason.trim()}
                    className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-md hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 disabled:opacity-50"
                  >
                    <AlertCircle className="h-4 w-4 mr-1" />
                    异常回传
                  </button>
                </>
              )}
              {isStationChief && inspection.status === 'pending_sign' && inspection.handled_by && (
                <button
                  onClick={() => handleTransition('sign_completed', { remark: '站点负责人确认签收' })}
                  disabled={submitting}
                  className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-green-600 rounded-md hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4 mr-1" />
                  确认签收完成
                </button>
              )}
              {!isClerk && !isSupervisor && !isStationChief && (
                <span className="text-sm text-gray-500">当前角色无可用操作</span>
              )}
              {inspection.status === 'sign_completed' && (
                <span className="text-sm text-gray-500">该检查单已完成签收</span>
              )}
            </div>
          </div>
        )}

        <div className="bg-white rounded-lg border border-gray-200 p-5 shadow-sm">
          <h2 className="text-base font-semibold text-gray-900 mb-4 flex items-center">
            <Clock className="h-5 w-5 mr-2 text-gray-600" />
            审计轨迹
          </h2>
          <div className="relative">
            <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-gray-200" />
            <div className="space-y-6">
              {auditLogs.length === 0 ? (
                <div className="text-sm text-gray-500 pl-10">暂无操作记录</div>
              ) : (
                auditLogs.map((log) => (
                  <div key={log.id} className="relative pl-10">
                    <div className="absolute left-2 top-1.5 w-4 h-4 rounded-full bg-blue-500 border-4 border-white ring-2 ring-blue-200" />
                    <div className="bg-gray-50 rounded-lg p-4">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="font-medium text-gray-900">{log.user_name}</span>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-gray-200 text-gray-700">
                          {roleLabel(log.user_role as UserRole)}
                        </span>
                        <span className="text-sm font-medium text-blue-600">
                          {log.action}
                        </span>
                      </div>
                      {(log.from_status || log.to_status) && (
                        <div className="text-sm text-gray-600 mb-1">
                          {log.from_status && (
                            <span>
                              {statusLabel(log.from_status)}
                            </span>
                          )}
                          {log.from_status && log.to_status && (
                            <span className="mx-1">→</span>
                          )}
                          {log.to_status && (
                            <span className="font-medium">
                              {statusLabel(log.to_status)}
                            </span>
                          )}
                        </div>
                      )}
                      {log.remark && (
                        <div className="text-sm text-gray-600 mb-1">
                          备注：{log.remark}
                        </div>
                      )}
                      <div className="text-xs text-gray-400">
                        {formatTime(log.created_at)}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </Layout>
  )
}

interface InfoRowProps {
  label?: string
  value?: string
  children?: React.ReactNode
}

function InfoRow({ label, value, children }: InfoRowProps) {
  return (
    <div className="flex items-start justify-between gap-4">
      <span className="text-sm text-gray-500 whitespace-nowrap">{label}</span>
      <span className="text-sm text-gray-900 text-right flex-1">
        {value || children}
      </span>
    </div>
  )
}

function formatTime(isoString: string): string {
  return new Date(isoString).toLocaleString('zh-CN')
}
