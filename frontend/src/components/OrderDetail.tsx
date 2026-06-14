import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useAuth } from '../lib/auth'
import { api } from '../lib/api'
import {
  type OrderDetailResponse,
  type SparePartOrder,
  STATUS_COLORS,
  MODULE_COLORS,
  formatDateTime,
  formatDate,
  isOverdue,
} from '../lib/types'
import { BACKEND_URL } from '../lib/config'

interface OrderDetailProps {
  orderId: string
}

export function OrderDetail({ orderId }: OrderDetailProps) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [detail, setDetail] = useState<OrderDetailResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionRemark, setActionRemark] = useState('')
  const [returnReason, setReturnReason] = useState('')
  const [showReturnModal, setShowReturnModal] = useState(false)
  const [dispatchEvidence, setDispatchEvidence] = useState({
    arrival_status: '',
    acceptance_result: '',
  })
  const [processEvidence, setProcessEvidence] = useState({
    picking_detail: '',
  })
  const [confirmEvidence, setConfirmEvidence] = useState({
    picking_status: '',
    picking_detail: '',
  })
  const [uploading, setUploading] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)

  const fetchOrder = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<OrderDetailResponse>(`/api/orders/${orderId}`)
      setDetail(data)
    } catch (err: any) {
      setError(err?.message ?? '加载订单详情失败')
    } finally {
      setLoading(false)
    }
  }, [orderId])

  useEffect(() => {
    fetchOrder()
  }, [fetchOrder])

  const order = detail?.order ?? null

  const handleDispatch = async () => {
    if (!order) return
    setActionLoading(true)
    setError('')
    try {
      await api.put(`/api/orders/${orderId}/dispatch`, {
        version: order.version,
        remark: actionRemark,
        evidence: {
          arrival_status: dispatchEvidence.arrival_status,
          acceptance_result: dispatchEvidence.acceptance_result,
        },
      })
      await fetchOrder()
      setActionRemark('')
      setDispatchEvidence({ arrival_status: '', acceptance_result: '' })
    } catch (err: any) {
      setError(err?.message ?? '操作失败')
    } finally {
      setActionLoading(false)
    }
  }

  const handleSubmitProcess = async () => {
    if (!order) return
    setActionLoading(true)
    setError('')
    try {
      await api.put(`/api/orders/${orderId}/process`, {
        version: order.version,
        remark: actionRemark,
        evidence: {
          picking_detail: processEvidence.picking_detail,
        },
      })
      await fetchOrder()
      setActionRemark('')
      setProcessEvidence({ picking_detail: '' })
    } catch (err: any) {
      setError(err?.message ?? '操作失败')
    } finally {
      setActionLoading(false)
    }
  }

  const handleConfirm = async () => {
    if (!order) return
    setActionLoading(true)
    setError('')
    try {
      await api.put(`/api/orders/${orderId}/confirm`, {
        version: order.version,
        remark: actionRemark,
        evidence: {
          picking_status: confirmEvidence.picking_status,
          picking_detail: confirmEvidence.picking_detail,
        },
      })
      await fetchOrder()
      setActionRemark('')
      setConfirmEvidence({ picking_status: '', picking_detail: '' })
    } catch (err: any) {
      setError(err?.message ?? '操作失败')
    } finally {
      setActionLoading(false)
    }
  }

  const handleReturn = async () => {
    if (!order) return
    if (!returnReason.trim()) {
      setError('请填写退回原因')
      return
    }
    setActionLoading(true)
    setError('')
    try {
      await api.put(`/api/orders/${orderId}/return`, {
        version: order.version,
        return_reason: returnReason,
        remark: actionRemark,
      })
      setShowReturnModal(false)
      setReturnReason('')
      setActionRemark('')
      await fetchOrder()
    } catch (err: any) {
      setError(err?.message ?? '操作失败')
    } finally {
      setActionLoading(false)
    }
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      await api.upload(`/api/orders/${orderId}/attachments`, formData)
      await fetchOrder()
    } catch (err: any) {
      setError(err?.message ?? '上传失败')
    } finally {
      setUploading(false)
    }
  }

  if (loading) {
    return <div className="flex items-center justify-center h-64 text-gray-400">加载中...</div>
  }

  if (!order) {
    return <div className="flex items-center justify-center h-64 text-red-500">{error || '订单不存在'}</div>
  }

  const role = user?.role
  const isHandler = order.current_handler_id === user?.id

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate({ to: '/orders' })} className="text-gray-400 hover:text-gray-600 text-sm">← 返回列表</button>
          <h2 className="text-xl font-bold text-gray-900">{order.order_no}</h2>
          <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${STATUS_COLORS[order.status] ?? 'bg-gray-100 text-gray-700'}`}>
            {order.status}
          </span>
          <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${MODULE_COLORS[order.module] ?? 'bg-gray-100 text-gray-700'}`}>
            {order.module}
          </span>
        </div>
        {isOverdue(order.deadline) && order.status !== '已关闭' && (
          <span className="text-red-600 text-sm font-medium">⚠ 已逾期</span>
        )}
      </div>

      {error && <div className="bg-red-50 text-red-700 p-3 rounded-md text-sm">{error}</div>}

      <div className="grid grid-cols-2 gap-6">
        <div className="bg-white rounded-lg shadow-sm p-5">
          <h3 className="text-sm font-semibold text-gray-900 mb-3 border-b border-gray-200 pb-2">客户信息</h3>
          <div className="grid grid-cols-2 gap-y-3 text-sm">
            <div><span className="text-gray-500">客户姓名</span><p className="text-gray-900 font-medium">{order.customer_name}</p></div>
            <div><span className="text-gray-500">车型</span><p className="text-gray-900 font-medium">{order.vehicle_model}</p></div>
            <div><span className="text-gray-500">车牌号</span><p className="text-gray-900 font-medium">{order.plate_number}</p></div>
            <div><span className="text-gray-500">车架号</span><p className="text-gray-900 font-medium">{order.vin || '-'}</p></div>
          </div>
        </div>
        <div className="bg-white rounded-lg shadow-sm p-5">
          <h3 className="text-sm font-semibold text-gray-900 mb-3 border-b border-gray-200 pb-2">流程信息</h3>
          <div className="grid grid-cols-2 gap-y-3 text-sm">
            <div><span className="text-gray-500">当前模块</span><p className="text-gray-900 font-medium">{order.module}</p></div>
            <div><span className="text-gray-500">当前处理人角色</span><p className="text-gray-900 font-medium">{order.current_handler_role ?? '-'}</p></div>
            <div><span className="text-gray-500">截止日期</span><p className={`font-medium ${isOverdue(order.deadline) && order.status !== '已关闭' ? 'text-red-600' : 'text-gray-900'}`}>{formatDate(order.deadline)}</p></div>
            <div><span className="text-gray-500">版本号</span><p className="text-gray-900 font-medium">v{order.version}</p></div>
            <div><span className="text-gray-500">创建时间</span><p className="text-gray-900 font-medium">{formatDateTime(order.created_at)}</p></div>
            <div><span className="text-gray-500">订单类型</span><p className="text-gray-900 font-medium">{order.order_type}</p></div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm p-5">
        <h3 className="text-sm font-semibold text-gray-900 mb-3 border-b border-gray-200 pb-2">备件清单</h3>
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-50">
              <th className="text-left px-3 py-2 text-gray-600 font-medium">备件名称</th>
              <th className="text-left px-3 py-2 text-gray-600 font-medium">备件编号</th>
              <th className="text-right px-3 py-2 text-gray-600 font-medium">数量</th>
              <th className="text-right px-3 py-2 text-gray-600 font-medium">单价</th>
              <th className="text-right px-3 py-2 text-gray-600 font-medium">小计</th>
              <th className="text-left px-3 py-2 text-gray-600 font-medium">备注</th>
            </tr>
          </thead>
          <tbody>
            {order.parts_list.map((part, i) => (
              <tr key={i} className="border-t border-gray-100">
                <td className="px-3 py-2">{part.part_name}</td>
                <td className="px-3 py-2 text-gray-500">{part.part_no}</td>
                <td className="px-3 py-2 text-right">{part.quantity}</td>
                <td className="px-3 py-2 text-right">¥{part.unit_price.toFixed(2)}</td>
                <td className="px-3 py-2 text-right font-medium">¥{(part.quantity * part.unit_price).toFixed(2)}</td>
                <td className="px-3 py-2 text-gray-500">{part.remark || '-'}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-gray-200 bg-gray-50">
              <td colSpan={4} className="px-3 py-2 text-right font-medium">合计</td>
              <td className="px-3 py-2 text-right font-bold">¥{order.total_amount.toFixed(2)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>

      {detail && detail.exception_reasons.length > 0 && (
        <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
          <h3 className="text-sm font-semibold text-orange-800 mb-2">异常原因</h3>
          <div className="space-y-2">
            {detail.exception_reasons.map((ex) => (
              <div key={ex.id} className="flex items-start gap-2">
                <span className={`text-xs px-1.5 py-0.5 rounded ${ex.resolved ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                  {ex.resolved ? '已解决' : '未解决'}
                </span>
                <div>
                  <span className="text-xs text-orange-600 font-medium">[{ex.reason_type}]</span>
                  <span className="text-sm text-orange-700 ml-1">{ex.reason_detail}</span>
                  <span className="text-xs text-gray-400 ml-2">{formatDateTime(ex.created_at)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {order.remark && (
        <div className="bg-white rounded-lg shadow-sm p-5">
          <h3 className="text-sm font-semibold text-gray-900 mb-2">备注</h3>
          <p className="text-sm text-gray-700">{order.remark}</p>
        </div>
      )}

      {order.status !== '已关闭' && role !== '服务顾问' && (
        <div className="bg-white rounded-lg shadow-sm p-5">
          <h3 className="text-sm font-semibold text-gray-900 mb-3 border-b border-gray-200 pb-2">操作区域</h3>

          {role === '维修技师' && order.status === '待派发' && (
            <div className="space-y-3">
              <div>
                <label className="block text-sm text-gray-600 mb-1">到货情况 <span className="text-red-500">*</span></label>
                <select value={dispatchEvidence.arrival_status} onChange={(e) => setDispatchEvidence((p) => ({ ...p, arrival_status: e.target.value }))}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                  <option value="">请选择</option>
                  <option value="全部到货">全部到货</option>
                  <option value="部分到货">部分到货</option>
                  <option value="未到货">未到货</option>
                </select>
              </div>
              <div>
                <label className="block text-sm text-gray-600 mb-1">验收结果 <span className="text-red-500">*</span></label>
                <select value={dispatchEvidence.acceptance_result} onChange={(e) => setDispatchEvidence((p) => ({ ...p, acceptance_result: e.target.value }))}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                  <option value="">请选择</option>
                  <option value="合格">合格</option>
                  <option value="不合格">不合格</option>
                  <option value="待补料">待补料</option>
                </select>
              </div>
              <div>
                <label className="block text-sm text-gray-600 mb-1">备注</label>
                <textarea value={actionRemark} onChange={(e) => setActionRemark(e.target.value)} rows={2}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <button onClick={handleDispatch} disabled={actionLoading || !dispatchEvidence.arrival_status || !dispatchEvidence.acceptance_result}
                className="px-4 py-2 bg-amber-500 text-white rounded-md text-sm hover:bg-amber-600 disabled:opacity-50">接单派发</button>
            </div>
          )}

          {role === '维修技师' && order.status === '处理中' && isHandler && (
            <div className="space-y-3">
              <div>
                <label className="block text-sm text-gray-600 mb-1">领料核销明细 <span className="text-red-500">*</span></label>
                <textarea value={processEvidence.picking_detail} onChange={(e) => setProcessEvidence((p) => ({ ...p, picking_detail: e.target.value }))} rows={2}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="描述领料核销情况..." />
              </div>
              <div>
                <label className="block text-sm text-gray-600 mb-1">备注</label>
                <textarea value={actionRemark} onChange={(e) => setActionRemark(e.target.value)} rows={2}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div className="flex gap-2">
                <button onClick={handleSubmitProcess} disabled={actionLoading || !processEvidence.picking_detail}
                  className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700 disabled:opacity-50">提交处理</button>
                <button onClick={() => setShowReturnModal(true)}
                  className="px-4 py-2 border border-red-300 text-red-600 rounded-md text-sm hover:bg-red-50">退回</button>
              </div>
            </div>
          )}

          {role === '售后经理' && order.status === '处理中' && (
            <div className="space-y-3">
              <div>
                <label className="block text-sm text-gray-600 mb-1">领料状态 <span className="text-red-500">*</span></label>
                <select value={confirmEvidence.picking_status} onChange={(e) => setConfirmEvidence((p) => ({ ...p, picking_status: e.target.value }))}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                  <option value="">请选择</option>
                  <option value="已领料">已领料</option>
                  <option value="部分领料">部分领料</option>
                  <option value="未领料">未领料</option>
                </select>
              </div>
              <div>
                <label className="block text-sm text-gray-600 mb-1">领用明细 <span className="text-red-500">*</span></label>
                <textarea value={confirmEvidence.picking_detail} onChange={(e) => setConfirmEvidence((p) => ({ ...p, picking_detail: e.target.value }))} rows={2}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="填写领用明细..." />
              </div>
              <div>
                <label className="block text-sm text-gray-600 mb-1">备注</label>
                <textarea value={actionRemark} onChange={(e) => setActionRemark(e.target.value)} rows={2}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div className="flex gap-2">
                <button onClick={handleConfirm} disabled={actionLoading || !confirmEvidence.picking_status || !confirmEvidence.picking_detail}
                  className="px-4 py-2 bg-green-600 text-white rounded-md text-sm hover:bg-green-700 disabled:opacity-50">确认关闭</button>
                <button onClick={() => setShowReturnModal(true)}
                  className="px-4 py-2 border border-red-300 text-red-600 rounded-md text-sm hover:bg-red-50">退回</button>
              </div>
            </div>
          )}

          <div className="mt-4 pt-4 border-t border-gray-200">
            <label className="block text-sm text-gray-600 mb-1">上传附件</label>
            <input type="file" onChange={handleFileUpload} disabled={uploading} className="text-sm" />
            {uploading && <span className="text-xs text-gray-400 ml-2">上传中...</span>}
          </div>
        </div>
      )}

      {detail && detail.processing_records.length > 0 && (
        <div className="bg-white rounded-lg shadow-sm p-5">
          <h3 className="text-sm font-semibold text-gray-900 mb-3 border-b border-gray-200 pb-2">处理记录</h3>
          <div className="space-y-3">
            {detail.processing_records.map((record) => (
              <div key={record.id} className="flex gap-3">
                <div className="w-2 h-2 rounded-full bg-blue-400 mt-2 flex-shrink-0" />
                <div>
                  <p className="text-sm text-gray-900">
                    <span className="font-medium">{record.operator_role}</span> · <span className="text-blue-600">{record.action}</span>
                    {record.module && <span className="text-gray-500"> · {record.module}</span>}
                  </p>
                  {record.remark && <p className="text-sm text-gray-500 mt-0.5">{record.remark}</p>}
                  {record.from_status && record.to_status && (
                    <p className="text-xs text-gray-400 mt-0.5">
                      {record.from_status} → {record.to_status}
                    </p>
                  )}
                  <p className="text-xs text-gray-400 mt-0.5">{formatDateTime(record.created_at)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {detail && detail.audit_logs.length > 0 && (
        <div className="bg-white rounded-lg shadow-sm p-5">
          <h3 className="text-sm font-semibold text-gray-900 mb-3 border-b border-gray-200 pb-2">审计轨迹</h3>
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50">
                <th className="text-left px-3 py-2 text-gray-600 font-medium">操作人角色</th>
                <th className="text-left px-3 py-2 text-gray-600 font-medium">操作</th>
                <th className="text-left px-3 py-2 text-gray-600 font-medium">原状态</th>
                <th className="text-left px-3 py-2 text-gray-600 font-medium">新状态</th>
                <th className="text-left px-3 py-2 text-gray-600 font-medium">版本</th>
                <th className="text-left px-3 py-2 text-gray-600 font-medium">时间</th>
                <th className="text-left px-3 py-2 text-gray-600 font-medium">失败原因</th>
              </tr>
            </thead>
            <tbody>
              {detail.audit_logs.map((entry) => (
                <tr key={entry.id} className="border-t border-gray-100">
                  <td className="px-3 py-2">{entry.operator_role ?? '-'}</td>
                  <td className="px-3 py-2 font-medium">{entry.action}</td>
                  <td className="px-3 py-2">
                    <span className={`px-1.5 py-0.5 rounded text-xs ${STATUS_COLORS[entry.old_status ?? ''] ?? ''}`}>
                      {entry.old_status ?? '-'}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <span className={`px-1.5 py-0.5 rounded text-xs ${STATUS_COLORS[entry.new_status ?? ''] ?? ''}`}>
                      {entry.new_status ?? '-'}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-gray-500">
                    {entry.old_version ?? '-'} → {entry.new_version ?? '-'}
                  </td>
                  <td className="px-3 py-2 text-gray-500">{formatDateTime(entry.created_at)}</td>
                  <td className="px-3 py-2 text-red-600">{entry.failure_reason || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {detail && detail.attachments.length > 0 && (
        <div className="bg-white rounded-lg shadow-sm p-5">
          <h3 className="text-sm font-semibold text-gray-900 mb-3 border-b border-gray-200 pb-2">附件</h3>
          <div className="space-y-2">
            {detail.attachments.map((att) => (
              <div key={att.id} className="flex items-center justify-between p-2 bg-gray-50 rounded-md">
                <span className="text-sm text-gray-700">{att.file_name}</span>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-gray-400">{formatDateTime(att.uploaded_at)}</span>
                  <a href={`${BACKEND_URL}/api/attachments/${att.id}/download`} target="_blank" rel="noopener noreferrer"
                    className="text-blue-600 text-xs hover:underline">下载</a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {showReturnModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowReturnModal(false)} />
          <div className="relative bg-white rounded-lg shadow-xl w-full max-w-md p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">退回原因</h3>
            <textarea value={returnReason} onChange={(e) => setReturnReason(e.target.value)} rows={4}
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="请填写退回原因（必填）" />
            <div className="flex justify-end gap-3 mt-4">
              <button onClick={() => setShowReturnModal(false)} className="px-4 py-2 border border-gray-300 rounded-md text-sm text-gray-600 hover:bg-gray-50">取消</button>
              <button onClick={handleReturn} disabled={!returnReason.trim() || actionLoading}
                className="px-4 py-2 bg-red-600 text-white rounded-md text-sm hover:bg-red-700 disabled:opacity-50">确认退回</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
