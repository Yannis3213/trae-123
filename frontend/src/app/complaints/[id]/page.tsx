'use client'

import { useEffect, useState, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import AppLayout from '@/components/AppLayout'
import {
  ReturnOrderDetail,
  apiRequest,
  STATUS_COLORS,
  TYPE_COLORS,
  getCurrentUser,
} from '@/lib/api'

export default function ComplaintDetailPage() {
  const params = useParams()
  const router = useRouter()
  const orderId = params?.id as string

  const [order, setOrder] = useState<ReturnOrderDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionLoading, setActionLoading] = useState(false)
  const [actionError, setActionError] = useState('')
  const [actionSuccess, setActionSuccess] = useState('')
  const [comment, setComment] = useState('')
  const [user, setUser] = useState<any>(null)
  const [evidenceForm, setEvidenceForm] = useState({
    warehouse_entry_evidence: '',
    quality_evidence: '',
    quality_result: '',
    location_evidence: '',
    location_code: '',
  })
  const [activeTab, setActiveTab] = useState<'info' | 'tracks' | 'attachments'>('info')
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [uploadSuccess, setUploadSuccess] = useState('')

  const fetchOrder = useCallback(async () => {
    if (!orderId) return
    setLoading(true)
    setError('')
    try {
      const response = await apiRequest<ReturnOrderDetail>(`/api/orders/${orderId}`)
      setOrder(response.data)
      if (response.data) {
        setEvidenceForm({
          warehouse_entry_evidence: response.data.warehouse_entry_evidence || '',
          quality_evidence: response.data.quality_evidence || '',
          quality_result: response.data.quality_result || '',
          location_evidence: response.data.location_evidence || '',
          location_code: response.data.location_code || '',
        })
      }
    } catch (err: any) {
      setError(err.message || '获取单据详情失败')
    } finally {
      setLoading(false)
    }
  }, [orderId])

  useEffect(() => {
    setUser(getCurrentUser())
    fetchOrder()
  }, [fetchOrder])

  const getAvailableActions = () => {
    if (!order || !user) return []
    const actions: { target: string; label: string; desc: string; btnClass: string }[] = []

    if (user.role === '库管员' && order.status === '待分派') {
      actions.push({
        target: '已转办',
        label: '转办至仓储主管',
        desc: '完成初步入库检查，将单据转交仓储主管处理',
        btnClass: 'bg-blue-600 hover:bg-blue-700 text-white',
      })
    }

    if (user.role === '仓储主管' && order.status === '已转办') {
      actions.push({
        target: '已回访',
        label: '转办至运营经理',
        desc: '完成质检判定，将单据转交运营经理最终审核',
        btnClass: 'bg-green-600 hover:bg-green-700 text-white',
      })
      actions.push({
        target: '待分派',
        label: '退回库管员补正',
        desc: '材料不全或入库有问题，退回给库管员',
        btnClass: 'bg-amber-600 hover:bg-amber-700 text-white',
      })
    }

    if (user.role === '运营经理' && order.status === '已回访') {
      actions.push({
        target: '已回访',
        label: '最终确认归档',
        desc: '确认最终处理意见，完成单据归档',
        btnClass: 'bg-green-600 hover:bg-green-700 text-white',
      })
      actions.push({
        target: '已转办',
        label: '退回仓储主管重审',
        desc: '质检判定有疑问，退回仓储主管重新审核',
        btnClass: 'bg-amber-600 hover:bg-amber-700 text-white',
      })
    }

    return actions
  }

  const handleAction = async (targetStatus: string) => {
    if (!order) return
    setActionLoading(true)
    setActionError('')
    setActionSuccess('')

    const evidence: Record<string, string> = {}
    Object.entries(evidenceForm).forEach(([key, value]) => {
      if (value && value !== order[key as keyof typeof order]) {
        evidence[key] = value
      }
    })

    try {
      const response = await apiRequest<any>(`/api/orders/${order.id}/transition`, {
        method: 'POST',
        body: JSON.stringify({
          target_status: targetStatus,
          current_version: order.version,
          comment: comment || undefined,
          evidence: Object.keys(evidence).length > 0 ? evidence : undefined,
        }),
      })

      setActionSuccess(`操作成功！新状态：${response.data.new_status}，新版本：v${response.data.new_version}`)
      setComment('')
      fetchOrder()
    } catch (err: any) {
      setActionError(err.message || '操作失败')
    } finally {
      setActionLoading(false)
    }
  }

  const actions = getAvailableActions()

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!order) return

    setUploading(true)
    setUploadError('')
    setUploadSuccess('')

    try {
      const formData = new FormData()
      formData.append('file', file)

      const response = await apiRequest<any>(`/api/orders/${order.id}/attachments`, {
        method: 'POST',
        body: formData,
      })

      setUploadSuccess(`附件上传成功：${response.data.file_name}`)
      fetchOrder()
    } catch (err: any) {
      setUploadError(err.message || '附件上传失败')
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  const canUploadAttachment = () => {
    if (!order || !user) return false
    if (user.role === '库管员' && order.status === '待分派') return true
    if (user.role === '仓储主管' && order.status === '已转办') return true
    if (user.role === '运营经理' && order.status === '已回访') return true
    return false
  }

  if (loading) {
    return (
      <AppLayout>
        <div className="flex items-center justify-center py-24">
          <div className="text-gray-500">加载中...</div>
        </div>
      </AppLayout>
    )
  }

  if (error || !order) {
    return (
      <AppLayout>
        <div className="max-w-2xl mx-auto">
          <Link href="/complaints" className="text-blue-600 hover:text-blue-800 text-sm">
            ← 返回列表
          </Link>
          <div className="mt-6 bg-red-50 border border-red-200 text-red-700 px-6 py-8 rounded-xl text-center">
            <div className="text-lg font-medium mb-2">无法访问该单据</div>
            <div className="text-sm">{error || '单据不存在或您没有权限查看'}</div>
          </div>
        </div>
      </AppLayout>
    )
  }

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <Link href="/complaints" className="text-blue-600 hover:text-blue-800 text-sm">
              ← 返回列表
            </Link>
            <div className="mt-2 flex items-center gap-3">
              <h2 className="text-2xl font-bold text-gray-900">
                退货入库单详情
              </h2>
              <span className="font-mono text-sm text-gray-500">{order.order_no}</span>
              <span
                className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium border ${STATUS_COLORS[order.status]}`}
              >
                {order.status}
              </span>
              <span
                className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium border ${TYPE_COLORS[order.order_type]}`}
              >
                {order.order_type}
              </span>
              <span className="text-xs font-mono text-gray-500 bg-gray-100 px-2 py-1 rounded">
                v{order.version}
              </span>
            </div>
          </div>
        </div>

        {order.import_error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-4">
            <div className="flex items-start gap-3">
              <span className="text-red-500 text-xl">⚠️</span>
              <div>
                <div className="font-medium text-red-800">导入异常记录</div>
                <div className="text-sm text-red-700 mt-1">{order.import_error}</div>
              </div>
            </div>
          </div>
        )}

        {order.corrected_from_import_detail_id && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-4">
            <div className="flex items-start gap-3">
              <span className="text-amber-500 text-xl">🔗</span>
              <div>
                <div className="font-medium text-amber-800">补正来源</div>
                <div className="text-sm text-amber-700 mt-1">
                  本单据为补正创建，来源：
                  <span className="font-mono font-medium">
                    {order.corrected_from_batch_no || '未知批次'}
                  </span>
                  &nbsp;第 {order.corrected_from_row_number} 行
                </div>
                <Link
                  href={`/imports/details/${order.corrected_from_import_detail_id}`}
                  className="inline-flex items-center gap-1 mt-2 text-sm font-medium text-amber-700 hover:text-amber-900"
                >
                  <span>📋</span>
                  查看原始失败行详情 →
                </Link>
              </div>
            </div>
          </div>
        )}

        <div className="bg-white rounded-xl border border-gray-100 shadow-sm">
          <div className="border-b border-gray-100">
            <nav className="flex">
              {[
                { key: 'info', label: '单据信息与证据', icon: '📋' },
                { key: 'tracks', label: `处理轨迹 (${order.tracks.length})`, icon: '📜' },
                { key: 'attachments', label: `附件 (${order.attachments.length})`, icon: '📎' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key as any)}
                  className={`px-6 py-4 text-sm font-medium border-b-2 transition ${
                    activeTab === tab.key
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700'
                  }`}
                >
                  <span className="mr-2">{tab.icon}</span>
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="p-6">
            {activeTab === 'info' && (
              <div className="space-y-8">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">基本信息</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-gray-50 rounded-lg p-4">
                      <p className="text-xs text-gray-500 mb-1">客户名称</p>
                      <p className="text-sm font-medium text-gray-900">{order.customer_name}</p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-4">
                      <p className="text-xs text-gray-500 mb-1">数量</p>
                      <p className="text-sm font-medium text-gray-900">{order.quantity}</p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-4">
                      <p className="text-xs text-gray-500 mb-1">产品名称</p>
                      <p className="text-sm font-medium text-gray-900">{order.product_name}</p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-4">
                      <p className="text-xs text-gray-500 mb-1">产品 SKU</p>
                      <p className="text-sm font-mono text-gray-900">{order.product_sku}</p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-4 md:col-span-2">
                      <p className="text-xs text-gray-500 mb-1">退货原因</p>
                      <p className="text-sm text-gray-900">{order.return_reason || '—'}</p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-4">
                      <p className="text-xs text-gray-500 mb-1">创建时间</p>
                      <p className="text-sm text-gray-900">
                        {new Date(order.created_at).toLocaleString('zh-CN')}
                      </p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-4">
                      <p className="text-xs text-gray-500 mb-1">当前处理人</p>
                      <p className="text-sm text-gray-900">
                        {order.current_handler
                          ? `${order.current_handler.real_name} (${order.current_handler.role})`
                          : '—'}
                      </p>
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    处理证据摘要
                    <span className="ml-2 text-xs text-gray-500 font-normal">
                      （可在操作时更新或补充）
                    </span>
                  </h3>
                  <div className="space-y-4">
                    <div className="border border-gray-200 rounded-xl p-4">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <span className="w-8 h-8 bg-blue-100 text-blue-600 rounded-lg flex items-center justify-center text-lg">
                            📥
                          </span>
                          <h4 className="font-medium text-gray-900">退货入库证据</h4>
                        </div>
                        <span className="text-xs px-2 py-1 bg-amber-100 text-amber-700 rounded-full">
                          库管员负责
                        </span>
                      </div>
                      <textarea
                        value={evidenceForm.warehouse_entry_evidence}
                        onChange={(e) =>
                          setEvidenceForm({ ...evidenceForm, warehouse_entry_evidence: e.target.value })
                        }
                        rows={3}
                        placeholder="记录退货入库情况..."
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                        disabled={user?.role !== '库管员'}
                      />
                    </div>

                    <div className="border border-gray-200 rounded-xl p-4">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <span className="w-8 h-8 bg-purple-100 text-purple-600 rounded-lg flex items-center justify-center text-lg">
                            🔍
                          </span>
                          <h4 className="font-medium text-gray-900">质检判定证据</h4>
                        </div>
                        <span className="text-xs px-2 py-1 bg-blue-100 text-blue-700 rounded-full">
                          仓储主管负责
                        </span>
                      </div>
                      <div className="space-y-3">
                        <textarea
                          value={evidenceForm.quality_evidence}
                          onChange={(e) =>
                            setEvidenceForm({ ...evidenceForm, quality_evidence: e.target.value })
                          }
                          rows={3}
                          placeholder="质检过程和发现的问题..."
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                          disabled={user?.role !== '仓储主管'}
                        />
                        <div>
                          <label className="block text-xs text-gray-500 mb-1">质检结论</label>
                          <input
                            type="text"
                            value={evidenceForm.quality_result}
                            onChange={(e) =>
                              setEvidenceForm({ ...evidenceForm, quality_result: e.target.value })
                            }
                            placeholder="如：符合退货条件 / 不符合退换货条件"
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                            disabled={user?.role !== '仓储主管'}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="border border-gray-200 rounded-xl p-4">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <span className="w-8 h-8 bg-green-100 text-green-600 rounded-lg flex items-center justify-center text-lg">
                            📍
                          </span>
                          <h4 className="font-medium text-gray-900">货位分配证据</h4>
                        </div>
                        <span className="text-xs px-2 py-1 bg-green-100 text-green-700 rounded-full">
                          运营经理最终确认
                        </span>
                      </div>
                      <div className="space-y-3">
                        <textarea
                          value={evidenceForm.location_evidence}
                          onChange={(e) =>
                            setEvidenceForm({ ...evidenceForm, location_evidence: e.target.value })
                          }
                          rows={2}
                          placeholder="货位分配说明..."
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                          disabled={user?.role !== '运营经理'}
                        />
                        <div>
                          <label className="block text-xs text-gray-500 mb-1">货位编码</label>
                          <input
                            type="text"
                            value={evidenceForm.location_code}
                            onChange={(e) =>
                              setEvidenceForm({ ...evidenceForm, location_code: e.target.value })
                            }
                            placeholder="如：A-03-05"
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                            disabled={user?.role !== '运营经理'}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'tracks' && (
              <div>
                {order.tracks.length === 0 ? (
                  <div className="text-center py-12 text-gray-500">暂无处理轨迹</div>
                ) : (
                  <div>
                    <div className="mb-6 bg-gradient-to-r from-blue-50 via-purple-50 to-green-50 rounded-xl p-5">
                      <h4 className="font-semibold text-gray-800 mb-3 flex items-center gap-2">
                        <span>🔗</span>
                        责任链处理顺序
                      </h4>
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <div className={`flex-1 text-center py-2 px-3 rounded-lg font-medium ${
                          order.tracks.some(t => t.handler_role === '库管员') 
                            ? 'bg-blue-100 text-blue-800 border border-blue-200' 
                            : 'bg-gray-100 text-gray-400'
                        }`}>
                          <div className="text-lg mb-1">📥</div>
                          <div>库管员</div>
                          <div className="text-xs mt-1 opacity-80">退货入库</div>
                        </div>
                        <div className="text-gray-400 text-xl">→</div>
                        <div className={`flex-1 text-center py-2 px-3 rounded-lg font-medium ${
                          order.tracks.some(t => t.handler_role === '仓储主管') 
                            ? 'bg-purple-100 text-purple-800 border border-purple-200' 
                            : 'bg-gray-100 text-gray-400'
                        }`}>
                          <div className="text-lg mb-1">🔍</div>
                          <div>仓储主管</div>
                          <div className="text-xs mt-1 opacity-80">质检判定</div>
                        </div>
                        <div className="text-gray-400 text-xl">→</div>
                        <div className={`flex-1 text-center py-2 px-3 rounded-lg font-medium ${
                          order.tracks.some(t => t.handler_role === '运营经理') 
                            ? 'bg-green-100 text-green-800 border border-green-200' 
                            : 'bg-gray-100 text-gray-400'
                        }`}>
                          <div className="text-lg mb-1">📍</div>
                          <div>运营经理</div>
                          <div className="text-xs mt-1 opacity-80">货位分配</div>
                        </div>
                      </div>
                    </div>

                    <div className="relative">
                      <div className="absolute left-5 top-3 bottom-3 w-0.5 bg-gradient-to-b from-blue-200 via-purple-200 to-green-200" />
                      <div className="space-y-6">
                        {order.tracks.map((track, index) => (
                          <div key={track.id} className="relative pl-14">
                            <div className={`absolute left-0 top-1 w-10 h-10 rounded-full flex items-center justify-center text-lg shadow-sm border-2 ${
                              track.handler_role === '库管员' ? 'bg-blue-50 border-blue-300 text-blue-600' :
                              track.handler_role === '仓储主管' ? 'bg-purple-50 border-purple-300 text-purple-600' :
                              'bg-green-50 border-green-300 text-green-600'
                            }`}>
                              {index === 0 ? '📥' : index === order.tracks.length - 1 ? '📍' : '🔍'}
                            </div>
                            <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
                              <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-medium text-gray-900">{track.action}</span>
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${STATUS_COLORS[track.to_status]}`}
                                  >
                                    {track.to_status}
                                  </span>
                                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                                    track.handler_role === '库管员' ? 'bg-blue-50 text-blue-700' :
                                    track.handler_role === '仓储主管' ? 'bg-purple-50 text-purple-700' :
                                    'bg-green-50 text-green-700'
                                  }`}>
                                    {track.handler_role}
                                  </span>
                                </div>
                                <span className="text-xs text-gray-500">
                                  {new Date(track.processed_at).toLocaleString('zh-CN')}
                                </span>
                              </div>
                              <div className="flex items-center gap-3 text-sm text-gray-600">
                                <span>👤 处理人：{track.handler_name}</span>
                              </div>
                              {track.comment && (
                                <div className="mt-3 pt-3 border-t border-gray-200">
                                  <p className="text-sm text-gray-700">
                                    <span className="text-gray-500">备注：</span>
                                    {track.comment}
                                  </p>
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'attachments' && (
              <div>
                {canUploadAttachment() && (
                  <div className="mb-6 border-2 border-dashed border-blue-200 rounded-xl p-6 bg-blue-50/50 hover:bg-blue-50 transition">
                    <div className="flex items-center justify-between flex-wrap gap-4">
                      <div>
                        <h4 className="font-semibold text-gray-800 mb-1 flex items-center gap-2">
                          <span className="text-xl">📎</span>
                          上传退货附件
                        </h4>
                        <p className="text-sm text-gray-500">
                          支持上传退货签收单、质检报告、照片等凭证文件，单个文件不超过 10MB
                        </p>
                      </div>
                      <label className="cursor-pointer">
                        <input
                          type="file"
                          className="hidden"
                          onChange={handleFileUpload}
                          disabled={uploading}
                        />
                        <span className={`inline-flex items-center px-5 py-2.5 rounded-lg font-medium text-sm transition ${
                          uploading
                            ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                            : 'bg-blue-600 hover:bg-blue-700 text-white'
                        }`}>
                          {uploading ? '上传中...' : '选择文件上传'}
                        </span>
                      </label>
                    </div>
                    {uploadError && (
                      <div className="mt-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
                        <span className="font-medium">上传失败：</span>{uploadError}
                      </div>
                    )}
                    {uploadSuccess && (
                      <div className="mt-4 bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-lg text-sm">
                        ✓ {uploadSuccess}
                      </div>
                    )}
                  </div>
                )}

                {!canUploadAttachment() && order.attachments.length === 0 && (
                  <div className="mb-4 bg-amber-50 border border-amber-200 rounded-lg p-4 text-sm text-amber-700">
                    ⚠️ 当前状态下您无法上传附件，仅对应阶段的处理角色可上传
                  </div>
                )}

                <h4 className="font-semibold text-gray-800 mb-4 flex items-center gap-2">
                  <span>📁</span>
                  附件列表
                  <span className="text-xs text-gray-500 font-normal">（共 {order.attachments.length} 个）</span>
                </h4>

                {order.attachments.length === 0 ? (
                  <div className="text-center py-12 text-gray-500 bg-gray-50 rounded-xl border border-dashed border-gray-200">
                    <div className="text-4xl mb-3">📎</div>
                    <div>暂无附件</div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {order.attachments.map((att) => (
                      <div key={att.id} className="border border-gray-200 rounded-xl p-4 hover:bg-gray-50 hover:border-blue-200 transition">
                        <div className="flex items-start gap-3">
                          <span className="text-2xl">
                            {att.file_name.toLowerCase().endsWith('.pdf') ? '📕' :
                             att.file_name.toLowerCase().match(/\.(jpg|jpeg|png|gif|webp)$/) ? '🖼️' :
                             att.file_name.toLowerCase().match(/\.(xls|xlsx)$/) ? '📊' :
                             '📄'}
                          </span>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-900 truncate">
                              {att.file_name}
                            </p>
                            <p className="text-xs text-gray-500 mt-1">
                              {(att.file_size / 1024).toFixed(1)} KB
                            </p>
                            <p className="text-xs text-gray-400 mt-1">
                              {new Date(att.uploaded_at).toLocaleString('zh-CN')}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {actions.length > 0 && (
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">操作区</h3>

            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">处理备注（可选）</label>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={3}
                placeholder="请输入处理备注或说明..."
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-4">
              <p className="text-sm text-yellow-800">
                <span className="font-medium">⚠️ 重要提示：</span>
                提交操作前请确认所有信息已填写完整。系统将校验页面版本（v{order.version}）与后端记录是否一致，防止状态冲突。
              </p>
            </div>

            {actionError && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
                <p className="text-sm text-red-700">
                  <span className="font-medium">操作失败：</span>{actionError}
                </p>
              </div>
            )}

            {actionSuccess && (
              <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-4">
                <p className="text-sm text-green-700">
                  <span className="font-medium">✓ 成功：</span>{actionSuccess}
                </p>
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              {actions.map((action) => (
                <button
                  key={action.target}
                  onClick={() => handleAction(action.target)}
                  disabled={actionLoading}
                  className={`px-6 py-3 rounded-lg font-medium text-sm transition disabled:opacity-50 disabled:cursor-not-allowed ${action.btnClass}`}
                >
                  {actionLoading ? '处理中...' : action.label}
                  <div className="text-xs mt-0.5 opacity-80 font-normal">{action.desc}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {actions.length === 0 && (
          <div className="bg-gray-100 border border-gray-200 rounded-xl p-6 text-center">
            <div className="text-3xl mb-2">🔒</div>
            <p className="text-sm text-gray-600">
              当前状态下您没有可执行的操作，或该单据不在您的处理队列中。
            </p>
          </div>
        )}
      </div>
    </AppLayout>
  )
}
