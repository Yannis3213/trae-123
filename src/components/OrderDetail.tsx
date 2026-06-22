import { useEffect, useState, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  ArrowLeft, Upload, Clock, User, AlertTriangle, FileText,
  ShoppingCart, ClipboardCheck, CheckCircle, XCircle, Archive,
  RotateCcw, Package, Timer, GitMerge,
} from 'lucide-react'
import { useOrderStore } from '@/store/order'
import { useAuthStore } from '@/store/auth'
import StatusBadge from '@/components/StatusBadge'
import RoleGuard from '@/components/RoleGuard'
import { api } from '@/api/client'
import type { EvidenceSummary, FailureRecord, OrderAction } from '@/types'

const FAILURE_ICONS: Record<string, typeof AlertTriangle> = {
  missing_material: Package,
  overdue: Timer,
  returned: RotateCcw,
  concurrent_conflict: GitMerge,
}

const FAILURE_LABELS: Record<string, string> = {
  missing_material: '缺材料',
  overdue: '逾期',
  returned: '退回',
  concurrent_conflict: '并发冲突',
}

const EVIDENCE_TABS = [
  { key: 'supplier_quote', label: '供应商报价', icon: FileText, color: 'text-emerald-400' },
  { key: 'purchase_order', label: '采购下单', icon: ShoppingCart, color: 'text-blue-400' },
  { key: 'arrival_inspection', label: '到货验收', icon: ClipboardCheck, color: 'text-amber-400' },
] as const

export default function OrderDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { currentOrder, detailLoading, fetchOrderDetail, orderAction } = useOrderStore()
  const { user, canAction } = useAuthStore()

  const [activeTab, setActiveTab] = useState<string>('supplier_quote')
  const [actionLoading, setActionLoading] = useState(false)
  const [reasonModal, setReasonModal] = useState<{ action: OrderAction; label: string } | null>(null)
  const [reason, setReason] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)

  const orderId = Number(id)

  useEffect(() => {
    if (orderId) fetchOrderDetail(orderId)
  }, [orderId])

  useEffect(() => {
    if (!detailLoading && currentOrder && window.location.hash === '#failure-records') {
      const el = document.getElementById('failure-records')
      if (el) {
        setTimeout(() => el.scrollIntoView({ behavior: 'smooth' }), 100)
      }
    }
  }, [detailLoading, currentOrder])

  if (detailLoading || !currentOrder) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin h-8 w-8 border-2 border-emerald-500 border-t-transparent rounded-full" />
      </div>
    )
  }

  const { order, records, traces, failures, evidences, attachments } = currentOrder
  const originalRecords = records.filter(r => r.record_type === 'original')
  const supplementaryRecords = records.filter(r => r.record_type === 'supplementary')

  const handleAction = async (action: OrderAction) => {
    setActionLoading(true)
    try {
      await orderAction(orderId, action, reason || undefined)
      setReasonModal(null)
      setReason('')
    } finally {
      setActionLoading(false)
    }
  }

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      await api.uploadAttachment(orderId, file)
      await fetchOrderDetail(orderId)
    } catch {
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const filteredEvidences = evidences.filter(e => e.evidence_type === activeTab)

  return (
    <div className="pb-20">
      <div className="flex items-center gap-3 mb-6">
        <button
          onClick={() => navigate('/orders')}
          className="text-gray-400 hover:text-white transition-colors"
        >
          <ArrowLeft size={20} />
        </button>
        <div className="flex-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-xl font-bold text-white">{order.order_no}</h1>
            <StatusBadge status={order.status} />
            {failures.length > 0 && (
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-gray-400">失败类型：</span>
                <div className="flex items-center gap-1">
                  {failures.map((f) => {
                    const Icon = FAILURE_ICONS[f.failure_type] || AlertTriangle
                    return (
                      <button
                        key={f.id}
                        onClick={() => {
                          const el = document.getElementById('failure-records')
                          el?.scrollIntoView({ behavior: 'smooth' })
                        }}
                        className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-red-500/20 text-red-400 border border-red-500/30 hover:bg-red-500/30 transition-colors"
                        title="点击跳转到失败记录"
                      >
                        <Icon size={12} />
                        {FAILURE_LABELS[f.failure_type] || f.failure_type}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
          <p className="text-sm text-gray-400 mt-0.5">{order.supplier_name}</p>
        </div>
        <span className="text-emerald-400 text-lg font-semibold">¥{order.amount.toFixed(2)}</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="bg-gray-800 rounded-xl border border-gray-700 overflow-hidden">
          <div className="bg-emerald-500/20 border-t-2 border-emerald-500 px-5 py-3">
            <h2 className="text-white font-semibold">原始记录</h2>
          </div>
          <div className="p-5 space-y-3">
            {originalRecords.length === 0 ? (
              <p className="text-sm text-gray-500">暂无原始记录</p>
            ) : (
              originalRecords.map((record) => (
                <div key={record.id}>
                  <div className="flex items-center gap-4 text-sm text-gray-400 mb-3">
                    <span className="flex items-center gap-1"><Clock size={14} /> {new Date(record.submitted_at).toLocaleString('zh-CN')}</span>
                    <span className="flex items-center gap-1"><User size={14} /> {record.submitted_by_name}</span>
                    <span>来源: {record.source}</span>
                  </div>
                  {record.items.length > 0 && (
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-gray-700">
                          <th className="text-left text-gray-400 py-2 font-medium">商品</th>
                          <th className="text-right text-gray-400 py-2 font-medium">数量</th>
                          <th className="text-right text-gray-400 py-2 font-medium">单位</th>
                          <th className="text-right text-gray-400 py-2 font-medium">单价</th>
                          <th className="text-right text-gray-400 py-2 font-medium">小计</th>
                        </tr>
                      </thead>
                      <tbody>
                        {record.items.map((item, idx) => (
                          <tr key={idx} className="border-b border-gray-700/30">
                            <td className="py-2 text-gray-300">{item.product_name}</td>
                            <td className="py-2 text-right text-gray-300">{item.quantity}</td>
                            <td className="py-2 text-right text-gray-400">{item.unit}</td>
                            <td className="py-2 text-right text-gray-300">¥{item.unit_price.toFixed(2)}</td>
                            <td className="py-2 text-right text-emerald-400">¥{(item.quantity * item.unit_price).toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  {record.content && <p className="text-sm text-gray-300 mt-2">{record.content}</p>}
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-gray-800 rounded-xl border border-gray-700 overflow-hidden">
          <div className="bg-blue-500/20 border-t-2 border-blue-500 px-5 py-3">
            <h2 className="text-white font-semibold">补录记录</h2>
          </div>
          <div className="p-5 space-y-3">
            {supplementaryRecords.length === 0 ? (
              <p className="text-sm text-gray-500">暂无补录记录</p>
            ) : (
              supplementaryRecords.map((record) => (
                <div key={record.id} className="bg-gray-900 rounded-lg p-4">
                  <div className="flex items-center gap-4 text-sm text-gray-400 mb-2">
                    <span className="flex items-center gap-1"><Clock size={14} /> {new Date(record.submitted_at).toLocaleString('zh-CN')}</span>
                    <span className="flex items-center gap-1"><User size={14} /> {record.submitted_by_name}</span>
                    <span>来源: {record.source}</span>
                  </div>
                  {record.content && <p className="text-sm text-gray-300">{record.content}</p>}
                  {record.items.length > 0 && (
                    <table className="w-full text-sm mt-2">
                      <thead>
                        <tr className="border-b border-gray-700">
                          <th className="text-left text-gray-400 py-1 font-medium">商品</th>
                          <th className="text-right text-gray-400 py-1 font-medium">数量</th>
                          <th className="text-right text-gray-400 py-1 font-medium">单价</th>
                        </tr>
                      </thead>
                      <tbody>
                        {record.items.map((item, idx) => (
                          <tr key={idx} className="border-b border-gray-700/30">
                            <td className="py-1 text-gray-300">{item.product_name}</td>
                            <td className="py-1 text-right text-gray-300">{item.quantity}{item.unit}</td>
                            <td className="py-1 text-right text-gray-300">¥{item.unit_price.toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="bg-gray-800 rounded-xl border border-gray-700 mb-6 overflow-hidden">
        <div className="border-b border-gray-700 px-5 py-3">
          <h2 className="text-white font-semibold">证据摘要</h2>
        </div>
        <div className="flex border-b border-gray-700">
          {EVIDENCE_TABS.map((tab) => {
            const Icon = tab.icon
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center gap-2 px-5 py-3 text-sm transition-colors border-b-2 ${
                  activeTab === tab.key
                    ? `border-emerald-500 text-emerald-400`
                    : 'border-transparent text-gray-400 hover:text-white'
                }`}
              >
                <Icon size={16} />
                {tab.label}
                {evidences.filter(e => e.evidence_type === tab.key).length > 0 && (
                  <span className="bg-gray-700 text-gray-300 text-xs px-1.5 py-0.5 rounded-full">
                    {evidences.filter(e => e.evidence_type === tab.key).length}
                  </span>
                )}
              </button>
            )
          })}
        </div>
        <div className="p-5">
          {filteredEvidences.length === 0 ? (
            <p className="text-sm text-gray-500">暂无数据</p>
          ) : (
            <div className="space-y-3">
              {filteredEvidences.map((ev) => (
                <div key={ev.id} className="bg-gray-900 rounded-lg p-4">
                  <p className="text-sm text-gray-300">{ev.summary}</p>
                  {ev.attachment_ids.length > 0 && (
                    <p className="text-xs text-gray-500 mt-2">📎 {ev.attachment_ids.length} 个附件</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="bg-gray-800 rounded-xl border border-gray-700 mb-6 overflow-hidden">
        <div className="border-b border-gray-700 px-5 py-3">
          <h2 className="text-white font-semibold">操作轨迹</h2>
        </div>
        <div className="p-5">
          {traces.length === 0 ? (
            <p className="text-sm text-gray-500">暂无轨迹记录</p>
          ) : (
            <div className="relative pl-6">
              <div className="absolute left-2 top-2 bottom-2 w-0.5 bg-gray-700" />
              {traces.map((trace, idx) => {
                const isFirst = idx === 0
                return (
                  <div key={trace.id} className="relative pb-6 last:pb-0">
                    <div className={`absolute -left-6 top-1 w-4 h-4 rounded-full border-2 ${
                      isFirst ? 'border-emerald-500 bg-emerald-500/30' : 'border-gray-600 bg-gray-800'
                    }`} />
                    <div className="ml-2">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-sm font-medium text-white">{trace.action}</span>
                        <span className="text-xs text-gray-500">{trace.operator_role}</span>
                      </div>
                      <p className="text-sm text-gray-400">{trace.detail || trace.operator_name}</p>
                      <p className="text-xs text-gray-500 mt-0.5">{new Date(trace.operated_at).toLocaleString('zh-CN')}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {failures.length > 0 && (
        <div id="failure-records" className="bg-gray-800 rounded-xl border border-gray-700 mb-6 overflow-hidden scroll-mt-20">
          <div className="border-b border-gray-700 px-5 py-3">
            <h2 className="text-white font-semibold">失败记录</h2>
          </div>
          <div className="p-5 space-y-3">
            {failures.map((f: FailureRecord) => {
              const Icon = FAILURE_ICONS[f.failure_type] || AlertTriangle
              const trace = traces.find(t => t.id === f.trace_id)
              const relatedEvidences = evidences.filter(e => {
                if (!trace) return false
                return e.created_by === trace.operator_id && 
                       Math.abs(new Date(e.created_at).getTime() - new Date(trace.operated_at).getTime()) < 60000
              })
              const totalAttachments = relatedEvidences.reduce((sum, e) => sum + e.attachment_ids.length, 0)
              return (
                <div key={f.id} className="bg-red-500/10 border border-red-500/30 rounded-lg p-4 flex items-start gap-3">
                  <Icon size={20} className="text-red-400 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-sm font-medium text-red-400">{FAILURE_LABELS[f.failure_type] || f.failure_type}</span>
                      {f.resolved && (
                        <span className="text-xs bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full">已解决</span>
                      )}
                    </div>
                    <p className="text-sm text-gray-300">{f.description}</p>
                    <p className="text-xs text-gray-500 mt-1">{new Date(f.occurred_at).toLocaleString('zh-CN')}</p>
                    {trace && (
                      <div className="mt-2 pt-2 border-t border-red-500/20">
                        <p className="text-xs text-gray-400">
                          关联操作：<span className="text-gray-300">{trace.operator_name}</span>
                          <span className="text-gray-500 mx-2">·</span>
                          {new Date(trace.operated_at).toLocaleString('zh-CN')}
                        </p>
                        {totalAttachments > 0 && (
                          <p className="text-xs text-gray-400 mt-1">
                            关联证据：{relatedEvidences.length} 项 · 📎 {totalAttachments} 个附件
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <div className="bg-gray-800 rounded-xl border border-gray-700 mb-6 overflow-hidden">
        <div className="border-b border-gray-700 px-5 py-3 flex items-center justify-between">
          <h2 className="text-white font-semibold">附件</h2>
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="text-sm text-emerald-400 hover:text-emerald-300 flex items-center gap-1 transition-colors disabled:opacity-50"
          >
            <Upload size={14} />
            {uploading ? '上传中...' : '上传附件'}
          </button>
          <input ref={fileInputRef} type="file" className="hidden" onChange={handleUpload} />
        </div>
        <div className="p-5">
          {attachments.length === 0 ? (
            <p className="text-sm text-gray-500">暂无附件</p>
          ) : (
            <div className="space-y-2">
              {attachments.map((att) => (
                <div key={att.id} className="flex items-center gap-3 bg-gray-900 rounded-lg px-4 py-2.5">
                  <FileText size={16} className="text-gray-400" />
                  <span className="text-sm text-gray-300 flex-1">{att.file_name}</span>
                  <span className="text-xs text-gray-500">{new Date(att.uploaded_at).toLocaleDateString('zh-CN')}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="fixed bottom-0 left-60 right-0 bg-gray-800 border-t border-gray-700 px-6 py-3 flex items-center gap-3 z-30">
        <span className="text-sm text-gray-400 mr-auto">{order.order_no} · {order.supplier_name}</span>

        <RoleGuard allowedRoles={['registrar']}>
          {(order.status === 'verify_failed' || order.status === 'rejected') && (
            <button
              onClick={() => setReasonModal({ action: 'correct', label: '补正' })}
              disabled={actionLoading}
              className="bg-amber-600 hover:bg-amber-700 text-white text-sm px-5 py-2 rounded-lg flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <RotateCcw size={15} />
              补正
            </button>
          )}
        </RoleGuard>

        <RoleGuard allowedRoles={['audit_supervisor']}>
          {order.status === 'pending_verify' && (
            <>
              <button
                onClick={() => setReasonModal({ action: 'verify_pass', label: '核验通过' })}
                disabled={actionLoading}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm px-5 py-2 rounded-lg flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <CheckCircle size={15} />
                核验通过
              </button>
              <button
                onClick={() => setReasonModal({ action: 'verify_fail', label: '核验失败' })}
                disabled={actionLoading}
                className="bg-red-600 hover:bg-red-700 text-white text-sm px-5 py-2 rounded-lg flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <XCircle size={15} />
                核验失败
              </button>
            </>
          )}
        </RoleGuard>

        <RoleGuard allowedRoles={['review_manager']}>
          {order.status === 'verify_passed' && (
            <button
              onClick={() => setReasonModal({ action: 'review', label: '复核' })}
              disabled={actionLoading}
              className="bg-blue-600 hover:bg-blue-700 text-white text-sm px-5 py-2 rounded-lg flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <CheckCircle size={15} />
              复核
            </button>
          )}
          {order.status === 'reviewed' && (
            <button
              onClick={() => setReasonModal({ action: 'archive', label: '归档' })}
              disabled={actionLoading}
              className="bg-gray-600 hover:bg-gray-700 text-white text-sm px-5 py-2 rounded-lg flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <Archive size={15} />
              归档
            </button>
          )}
        </RoleGuard>
      </div>

      {reasonModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center">
          <div className="bg-gray-800 rounded-xl p-6 w-full max-w-md border border-gray-700">
            <h3 className="text-white font-semibold text-lg mb-4">{reasonModal.label}</h3>
            <div className="mb-4">
              <label className="block text-sm text-gray-400 mb-1">操作原因（可选）</label>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full bg-gray-900 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                placeholder="请输入原因"
                rows={3}
              />
            </div>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => { setReasonModal(null); setReason('') }}
                className="px-4 py-2 text-sm text-gray-300 bg-gray-700 hover:bg-gray-600 rounded-lg transition-colors"
              >
                取消
              </button>
              <button
                onClick={() => handleAction(reasonModal.action)}
                disabled={actionLoading}
                className="px-4 py-2 text-sm text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-lg transition-colors"
              >
                {actionLoading ? '执行中...' : '确认'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
