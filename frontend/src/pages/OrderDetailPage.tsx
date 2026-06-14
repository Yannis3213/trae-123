import { useEffect, useState, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { api } from '@/api/client'
import { useAppStore } from '@/store/useAppStore'
import { StatusBadge } from '@/components/StatusBadge'
import { Timeline } from '@/components/Timeline'
import type { OrderDetail, CreateAttachmentRequest, ProcessError } from '@/types'
import {
  ArrowLeft,
  FileText,
  Paperclip,
  AlertTriangle,
  MessageSquare,
  Upload,
  CheckCircle,
  XCircle,
  RefreshCw,
  Loader2,
  Shield,
} from 'lucide-react'

export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { currentRole, currentUserId } = useAppStore()

  const [detail, setDetail] = useState<OrderDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionRemark, setActionRemark] = useState('')
  const [exceptionReason, setExceptionReason] = useState('')
  const [actionLoading, setActionLoading] = useState(false)
  const [actionSuccess, setActionSuccess] = useState<string | null>(null)
  const [uploadForm, setUploadForm] = useState<CreateAttachmentRequest>({
    filename: '',
    file_type: '',
    file_size: 0,
    is_evidence: 0,
  })
  const [showUpload, setShowUpload] = useState(false)

  const fetchDetail = useCallback(async () => {
    if (!id) return
    setLoading(true)
    setError(null)
    try {
      const data = await api.getOrder(id)
      setDetail(data)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    fetchDetail()
  }, [fetchDetail])

  const handleProcess = async (action: string) => {
    if (!detail) return
    setActionLoading(true)
    setError(null)
    setActionSuccess(null)
    try {
      await api.processOrder(detail.id, {
        action,
        version: detail.version,
        remark: actionRemark || undefined,
        exception_reason: exceptionReason || undefined,
      })
      const actionLabel: Record<string, string> = {
        approve: '审核通过，已流转到区域负责人办理',
        return: '退回补正，已流转到站点巡检员办理',
        sync: '归档同步完成，流程结束',
        resubmit: '重新提交，已流转到运维工程师办理',
      }
      setActionSuccess(actionLabel[action] || '操作成功')
      setActionRemark('')
      setExceptionReason('')
      setTimeout(() => setActionSuccess(null), 4000)
      fetchDetail()
    } catch (e: unknown) {
      const pe = e as ProcessError
      setError(pe.message || '操作失败')
    } finally {
      setActionLoading(false)
    }
  }

  const handleUpload = async () => {
    if (!detail || !uploadForm.filename || !uploadForm.file_type) {
      setError('请填写附件名称和类型')
      return
    }
    try {
      await api.addAttachment(detail.id, uploadForm)
      setShowUpload(false)
      setUploadForm({ filename: '', file_type: '', file_size: 0, is_evidence: 0 })
      fetchDetail()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '上传失败')
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Loader2 className="animate-spin text-slate-400" size={24} />
        <span className="ml-2 text-slate-500">加载中...</span>
      </div>
    )
  }

  if (!detail) {
    return (
      <div className="flex items-center justify-center h-96 text-slate-400">
        未找到该更换单
      </div>
    )
  }

  const isCurrentHandler = detail.current_role === currentRole && detail.current_handler === currentUserId

  const canResubmit = isCurrentHandler && detail.status === 'returned' && currentRole === 'inspector'
  const canApprove = isCurrentHandler && detail.status === 'pending_review' && currentRole === 'engineer'
  const canReturnFromPending = isCurrentHandler && detail.status === 'pending_review' && currentRole === 'engineer'
  const canSync = isCurrentHandler && detail.status === 'approved' && currentRole === 'manager'
  const canReturnFromApproved = isCurrentHandler && detail.status === 'approved' && currentRole === 'manager'
  const hasAction = canResubmit || canApprove || canReturnFromPending || canSync || canReturnFromApproved

  return (
    <div className="p-6 pb-28">
      <div className="flex items-center gap-3 mb-6">
        <button
          onClick={() => navigate('/replacement-orders')}
          className="flex items-center gap-1 text-slate-500 hover:text-slate-700 transition"
        >
          <ArrowLeft size={18} /> 返回列表
        </button>
      </div>

      {error && (
        <div className="mb-4 px-4 py-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-red-400 hover:text-red-600">×</button>
        </div>
      )}

      {actionSuccess && (
        <div className="mb-4 px-4 py-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-700 text-sm flex items-center justify-between">
          <span>{actionSuccess}</span>
          <button onClick={() => setActionSuccess(null)} className="text-emerald-400 hover:text-emerald-600">×</button>
        </div>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 mb-6">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
              <FileText size={20} className="text-slate-400" />
              <span className="font-mono">{detail.order_no}</span>
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              创建于 {detail.created_at} · 版本 v{detail.version}
            </p>
          </div>
          <StatusBadge status={detail.status} />
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          <div>
            <label className="text-xs text-slate-500">站点名称</label>
            <p className="text-sm font-medium text-slate-800">{detail.station_name}</p>
          </div>
          <div>
            <label className="text-xs text-slate-500">备件名称</label>
            <p className="text-sm font-medium text-slate-800">{detail.spare_part_name}</p>
          </div>
          <div>
            <label className="text-xs text-slate-500">备件编码</label>
            <p className="text-sm font-mono text-slate-800">{detail.spare_part_code}</p>
          </div>
          <div>
            <label className="text-xs text-slate-500">数量</label>
            <p className="text-sm font-medium text-slate-800">{detail.quantity}</p>
          </div>
          <div>
            <label className="text-xs text-slate-500">关联工单</label>
            <p className="text-sm text-slate-800">{detail.related_work_order || '-'}</p>
          </div>
          <div>
            <label className="text-xs text-slate-500">当前处理人</label>
            <p className="text-sm text-slate-800 flex items-center gap-1.5">
              {detail.current_handler}
              {isCurrentHandler && (
                <span className="px-1.5 py-0.5 bg-amber-100 text-amber-700 rounded text-xs font-medium">
                  我
                </span>
              )}
              <span className="text-slate-400 text-xs">({detail.current_role})</span>
            </p>
          </div>
          <div className="col-span-2 md:col-span-3">
            <label className="text-xs text-slate-500">更换原因</label>
            <p className="text-sm text-slate-700">{detail.reason || '-'}</p>
          </div>
        </div>
        {detail.is_overdue === 1 && (
          <div className="mt-4 flex items-center gap-2 px-3 py-2 bg-red-50 rounded-lg text-red-600 text-sm">
            <AlertTriangle size={16} /> 该工单已逾期
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
          <h3 className="font-semibold text-slate-800 mb-4">处理流程</h3>
          {detail.timeline.length > 0 ? (
            <Timeline records={detail.timeline} />
          ) : (
            <p className="text-sm text-slate-400">暂无流程记录</p>
          )}
        </div>

        <div className="space-y-6">
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-slate-800 flex items-center gap-2">
                <Paperclip size={16} /> 附件
              </h3>
              <button
                onClick={() => setShowUpload(!showUpload)}
                className="flex items-center gap-1 text-xs text-amber-600 hover:text-amber-700"
              >
                <Upload size={14} /> 上传
              </button>
            </div>
            {showUpload && (
              <div className="mb-4 p-3 bg-slate-50 rounded-lg space-y-2">
                <input
                  placeholder="文件名 *"
                  value={uploadForm.filename}
                  onChange={(e) => setUploadForm({ ...uploadForm, filename: e.target.value })}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                />
                <input
                  placeholder="文件类型 * (如 image/jpeg)"
                  value={uploadForm.file_type}
                  onChange={(e) => setUploadForm({ ...uploadForm, file_type: e.target.value })}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                />
                <div className="flex gap-3 items-center">
                  <input
                    type="number"
                    placeholder="文件大小 (bytes)"
                    value={uploadForm.file_size || ''}
                    onChange={(e) => setUploadForm({ ...uploadForm, file_size: Number(e.target.value) })}
                    className="flex-1 px-3 py-1.5 border border-slate-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                  />
                  <label className="flex items-center gap-1.5 text-sm text-slate-600">
                    <input
                      type="checkbox"
                      checked={uploadForm.is_evidence === 1}
                      onChange={(e) => setUploadForm({ ...uploadForm, is_evidence: e.target.checked ? 1 : 0 })}
                      className="rounded"
                    />
                    证据附件
                  </label>
                </div>
                <div className="flex justify-end gap-2">
                  <button onClick={() => setShowUpload(false)} className="px-3 py-1 text-xs border border-slate-300 rounded hover:bg-slate-50">
                    取消
                  </button>
                  <button onClick={handleUpload} className="px-3 py-1 text-xs bg-amber-500 text-white rounded hover:bg-amber-600">
                    确认上传
                  </button>
                </div>
              </div>
            )}
            {detail.attachments.length > 0 ? (
              <div className="space-y-2">
                {detail.attachments.map((att) => (
                  <div key={att.id} className="flex items-center gap-2 px-3 py-2 bg-slate-50 rounded-lg text-sm">
                    <Paperclip size={14} className="text-slate-400" />
                    <span className="text-slate-700">{att.filename}</span>
                    <span className="text-slate-400 text-xs">{att.file_type}</span>
                    {att.is_evidence === 1 && (
                      <span className="flex items-center gap-0.5 text-xs text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">
                        <Shield size={10} /> 证据
                      </span>
                    )}
                    <span className="text-slate-400 text-xs ml-auto">{att.uploaded_by}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-400">暂无附件</p>
            )}
          </div>

          {detail.exception_reasons.length > 0 && (
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
              <h3 className="font-semibold text-slate-800 flex items-center gap-2 mb-4">
                <AlertTriangle size={16} className="text-amber-500" /> 异常原因
              </h3>
              <div className="space-y-2">
                {detail.exception_reasons.map((exc) => (
                  <div key={exc.id} className="px-3 py-2 bg-amber-50 rounded-lg">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="px-1.5 py-0.5 bg-amber-200 text-amber-800 rounded text-xs font-medium">
                        {exc.type}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700">{exc.description}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {detail.audit_notes.length > 0 && (
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
              <h3 className="font-semibold text-slate-800 flex items-center gap-2 mb-4">
                <MessageSquare size={16} /> 审计备注
              </h3>
              <div className="space-y-2">
                {detail.audit_notes.map((note) => (
                  <div key={note.id} className="px-3 py-2 bg-slate-50 rounded-lg">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-sm font-medium text-slate-700">{note.operator}</span>
                      <span className="text-xs text-slate-400">{note.created_at}</span>
                    </div>
                    <p className="text-sm text-slate-600">{note.content}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {hasAction && (
        <div className="fixed bottom-0 left-60 right-0 bg-white border-t border-slate-200 px-6 py-4 flex items-center gap-4 shadow-lg z-40">
          <input
            placeholder="备注..."
            value={actionRemark}
            onChange={(e) => setActionRemark(e.target.value)}
            className="flex-1 max-w-md px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
          />
          {(canApprove || canSync || canReturnFromPending || canReturnFromApproved) && (
            <input
              placeholder="异常原因（可选）"
              value={exceptionReason}
              onChange={(e) => setExceptionReason(e.target.value)}
              className="flex-1 max-w-xs px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
            />
          )}
          <div className="flex gap-2">
            {canResubmit && (
              <button
                onClick={() => handleProcess('resubmit')}
                disabled={actionLoading}
                className="flex items-center gap-1.5 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition text-sm font-medium disabled:opacity-50"
              >
                <RefreshCw size={14} /> 重新提交
              </button>
            )}
            {canApprove && (
              <button
                onClick={() => handleProcess('approve')}
                disabled={actionLoading}
                className="flex items-center gap-1.5 px-4 py-2 bg-emerald-500 text-white rounded-lg hover:bg-emerald-600 transition text-sm font-medium disabled:opacity-50"
              >
                <CheckCircle size={14} /> 审核通过
              </button>
            )}
            {(canReturnFromPending || canReturnFromApproved) && (
              <button
                onClick={() => handleProcess('return')}
                disabled={actionLoading}
                className="flex items-center gap-1.5 px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 transition text-sm font-medium disabled:opacity-50"
              >
                <XCircle size={14} /> 退回补正
              </button>
            )}
            {canSync && (
              <button
                onClick={() => handleProcess('sync')}
                disabled={actionLoading}
                className="flex items-center gap-1.5 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition text-sm font-medium disabled:opacity-50"
              >
                <RefreshCw size={14} /> 归档同步
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
