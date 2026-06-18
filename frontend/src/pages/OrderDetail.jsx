import { createSignal, onMount, For, createEffect } from 'solid-js'
import { useNavigate, useParams } from '@solidjs/router'
import dayjs from 'dayjs'
import toast from 'solid-toast'
import { orders } from '../api'
import { user } from '../store'
import {
  ROLE_REGISTRAR,
  ROLE_SUPERVISOR,
  ROLE_REVIEWER,
  STATUS_REGISTERED,
  STATUS_PENDING_CHECK,
  STATUS_CHECKING,
  STATUS_CHECKED,
  STATUS_PENDING_REVIEW,
  STATUS_ARCHIVED,
  STATUS_RETURNED,
  STATUS_SHORTAGE,
  STATUS_OVERDUE,
  STATUS_CONFLICT,
  DATA_TYPE_SMOOTH,
  DATA_TYPE_SHORTAGE,
  DATA_TYPE_OVERDUE,
  DATA_TYPE_RETURNED,
  DATA_TYPE_CONFLICT,
  GROUP_NORMAL,
  GROUP_EXPIRING,
  GROUP_OVERDUE
} from '../types/types'

const statusColors = {
  registered: { bg: 'bg-gray-100', text: 'text-gray-800', label: '已登记' },
  pending_check: { bg: 'bg-blue-100', text: 'text-blue-800', label: '待核验' },
  checking: { bg: 'bg-orange-100', text: 'text-orange-800', label: '核验中' },
  checked: { bg: 'bg-cyan-100', text: 'text-cyan-800', label: '核验通过' },
  pending_review: { bg: 'bg-purple-100', text: 'text-purple-800', label: '待复核' },
  archived: { bg: 'bg-green-100', text: 'text-green-800', label: '已归档' },
  returned: { bg: 'bg-red-100', text: 'text-red-800', label: '已退回' },
  shortage: { bg: 'bg-amber-700', text: 'text-white', label: '缺料' },
  overdue: { bg: 'bg-red-700', text: 'text-white', label: '逾期' },
  conflict: { bg: 'bg-purple-700', text: 'text-white', label: '状态冲突' }
}

const dataTypeLabels = {
  smooth: '正常',
  shortage: '缺料',
  overdue: '逾期',
  returned: '退回补正',
  conflict: '状态冲突'
}

const groupLabels = {
  normal: '正常',
  expiring: '临期',
  overdue: '逾期'
}

const roleLabels = {
  registrar: '登记员',
  supervisor: '主管',
  reviewer: '厂长'
}

const actionLabelsMap = {
  create: '创建',
  update: '更新',
  submit: '提交核验',
  start_check: '开始核验',
  pass_check: '通过核验',
  return_correction: '退回补正',
  mark_shortage: '标记缺料',
  mark_overdue: '标记逾期',
  submit_review: '提交复核',
  pass_review: '通过复核',
  mark_conflict: '标记冲突',
  handle_correction: '处理补正',
  resolve_exception: '解决异常',
  upload_evidence: '上传凭证'
}

const tabKeys = ['basic', 'evidence', 'exceptions', 'corrections', 'logs']
const tabLabels = {
  basic: '基本信息',
  evidence: '凭证列表',
  exceptions: '异常说明',
  corrections: '补正记录',
  logs: '操作记录'
}

const getTabFromStorage = (orderId) => {
  try {
    const saved = localStorage.getItem(`order_${orderId}_tab`)
    return saved && tabKeys.includes(saved) ? saved : 'basic'
  } catch {
    return 'basic'
  }
}

const saveTabToStorage = (orderId, tab) => {
  localStorage.setItem(`order_${orderId}_tab`, tab)
}

export default function OrderDetail() {
  const navigate = useNavigate()
  const params = useParams()
  const orderId = () => Number(params.id)

  const [loading, setLoading] = createSignal(false)
  const [order, setOrder] = createSignal(null)
  const [evidence, setEvidence] = createSignal([])
  const [exceptions, setExceptions] = createSignal([])
  const [corrections, setCorrections] = createSignal([])
  const [auditLogs, setAuditLogs] = createSignal([])
  const [activeTab, setActiveTab] = createSignal(getTabFromStorage(orderId()))

  const [showUploadModal, setShowUploadModal] = createSignal(false)
  const [uploadForm, setUploadForm] = createSignal({ type: '', file_name: '', description: '' })
  const [showCorrectionModal, setShowCorrectionModal] = createSignal(false)
  const [selectedCorrection, setSelectedCorrection] = createSignal(null)
  const [handleRemark, setHandleRemark] = createSignal('')

  createEffect(() => {
    saveTabToStorage(orderId(), activeTab())
  })

  const fetchDetail = async () => {
    setLoading(true)
    try {
      const res = await orders.get(orderId())
      if (res.code === 200) {
        setOrder(res.data.order)
        setEvidence(res.data.evidence || [])
        setExceptions(res.data.exceptions || [])
        setCorrections(res.data.corrections || [])
        setAuditLogs(res.data.audit_logs || [])
      } else {
        toast.error(res.message || '获取详情失败')
      }
    } catch (err) {
      toast.error(err.response?.data?.message || '获取详情失败')
    } finally {
      setLoading(false)
    }
  }

  const refreshData = () => {
    fetchDetail()
    return fetchDetail
  }

  onMount(() => {
    refreshData()
  })

  const canEdit = () => {
    return user()?.role === ROLE_REGISTRAR &&
      (order()?.status === STATUS_REGISTERED || order()?.status === STATUS_RETURNED)
  }

  const canDelete = () => {
    return user()?.role === ROLE_REGISTRAR && order()?.status === STATUS_REGISTERED
  }

  const canSubmitCheck = () => {
    return user()?.role === ROLE_REGISTRAR &&
      (order()?.status === STATUS_REGISTERED || order()?.status === STATUS_RETURNED)
  }

  const canHandleCorrection = () => {
    return user()?.role === ROLE_REGISTRAR && order()?.status === STATUS_RETURNED
  }

  const canStartCheck = () => {
    return user()?.role === ROLE_SUPERVISOR && order()?.status === STATUS_PENDING_CHECK
  }

  const canPassCheck = () => {
    return user()?.role === ROLE_SUPERVISOR &&
      [STATUS_CHECKING, STATUS_SHORTAGE, STATUS_OVERDUE, STATUS_CONFLICT].includes(order()?.status)
  }

  const canReturn = () => {
    return user()?.role === ROLE_SUPERVISOR && order()?.status === STATUS_CHECKING
  }

  const canMarkShortage = () => {
    return user()?.role === ROLE_SUPERVISOR && order()?.status === STATUS_CHECKING
  }

  const canSubmitReview = () => {
    return user()?.role === ROLE_SUPERVISOR && order()?.status === STATUS_CHECKED
  }

  const canPassReview = () => {
    return user()?.role === ROLE_REVIEWER &&
      [STATUS_PENDING_REVIEW, STATUS_CHECKED].includes(order()?.status)
  }

  const canMarkConflict = () => {
    return user()?.role === ROLE_REVIEWER && order()?.status === STATUS_PENDING_REVIEW
  }

  const canMarkOverdue = () => {
    return (user()?.role === ROLE_SUPERVISOR || user()?.role === ROLE_REVIEWER) &&
      [STATUS_CHECKED, STATUS_PENDING_REVIEW].includes(order()?.status)
  }

  const canUploadEvidence = () => {
    return user()?.role === ROLE_REGISTRAR
  }

  const canResolveException = (exception) => {
    return user()?.role === ROLE_REGISTRAR &&
      exception.handler_id === user()?.id &&
      !exception.resolved
  }

  const canHandleCorrectionItem = (correction) => {
    return user()?.role === ROLE_REGISTRAR &&
      correction.status === 'pending' &&
      order()?.status === STATUS_RETURNED
  }

  const handleAction = async (action, remark = '') => {
    const endpoints = {
      submit: orders.submitCheck,
      start_check: orders.startCheck,
      pass_check: orders.passCheck,
      return: orders.returnCorrection,
      mark_shortage: orders.markShortage,
      submit_review: orders.submitReview,
      pass_review: orders.passReview,
      mark_conflict: orders.markConflict,
      mark_overdue: orders.markOverdue
    }

    const endpoint = endpoints[action]
    if (!endpoint) return

    try {
      const res = await endpoint(orderId(), { remark })
      if (res.code === 200) {
        toast.success('操作成功')
        refreshData()
      } else {
        toast.error(res.message || '操作失败')
      }
    } catch (err) {
      toast.error(err.response?.data?.message || '操作失败')
    }
  }

  const handleDelete = async () => {
    if (!confirm('确定要删除这个工单吗？')) return
    try {
      const res = await orders.delete(orderId())
      if (res.code === 200) {
        toast.success('删除成功')
        navigate('/orders')
      } else {
        toast.error(res.message || '删除失败')
      }
    } catch (err) {
      toast.error(err.response?.data?.message || '删除失败')
    }
  }

  const handleUploadEvidence = async () => {
    if (!uploadForm().type || !uploadForm().file_name) {
      toast.error('请填写完整信息')
      return
    }

    try {
      const mockFileUrl = `/mock/files/${Date.now()}_${uploadForm().file_name}`
      const res = await orders.uploadEvidence(orderId(), {
        ...uploadForm(),
        file_url: mockFileUrl
      })
      if (res.code === 200) {
        toast.success('上传成功')
        setShowUploadModal(false)
        setUploadForm({ type: '', file_name: '', description: '' })
        refreshData()
      } else {
        toast.error(res.message || '上传失败')
      }
    } catch (err) {
      toast.error(err.response?.data?.message || '上传失败')
    }
  }

  const handleResolveException = async (exceptionId) => {
    if (!confirm('确定要标记该异常为已解决吗？')) return
    try {
      const res = await orders.resolveException(exceptionId)
      if (res.code === 200) {
        toast.success('操作成功')
        refreshData()
      } else {
        toast.error(res.message || '操作失败')
      }
    } catch (err) {
      toast.error(err.response?.data?.message || '操作失败')
    }
  }

  const openCorrectionModal = (correction) => {
    setSelectedCorrection(correction)
    setHandleRemark('')
    setShowCorrectionModal(true)
  }

  const handleCorrectionSubmit = async () => {
    if (!handleRemark().trim()) {
      toast.error('请填写处理备注')
      return
    }
    if (!selectedCorrection()) return

    try {
      const res = await orders.handleCorrection(orderId(), selectedCorrection().id, {
        handle_remark: handleRemark()
      })
      if (res.code === 200) {
        toast.success('处理成功')
        setShowCorrectionModal(false)
        setSelectedCorrection(null)
        setHandleRemark('')
        refreshData()
      } else {
        toast.error(res.message || '处理失败')
      }
    } catch (err) {
      toast.error(err.response?.data?.message || '处理失败')
    }
  }

  const StatusTag = ({ status }) => {
    const config = statusColors[status] || statusColors.registered
    return (
      <span class={`px-3 py-1 rounded-full text-sm font-medium ${config.bg} ${config.text}`}>
        {config.label}
      </span>
    )
  }

  const InfoRow = ({ label, value, span = 1 }) => (
    <div class={`col-span-${span}`}>
      <div class="text-sm text-gray-500 mb-1">{label}</div>
      <div class="text-sm text-gray-900 font-medium">{value || '-'}</div>
    </div>
  )

  const ActionButtons = () => (
    <div class="flex flex-wrap gap-2">
      {canEdit() && (
        <button
          onClick={() => navigate(`/orders/${orderId()}/edit`)}
          class="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 text-sm"
        >
          编辑
        </button>
      )}
      {canDelete() && (
        <button
          onClick={handleDelete}
          class="px-4 py-2 bg-red-500 text-white rounded hover:bg-red-600 text-sm"
        >
          删除
        </button>
      )}
      {canSubmitCheck() && (
        <button
          onClick={() => handleAction('submit')}
          class="px-4 py-2 bg-green-500 text-white rounded hover:bg-green-600 text-sm"
        >
          提交核验
        </button>
      )}
      {canHandleCorrection() && (
        <button
          onClick={() => setActiveTab('corrections')}
          class="px-4 py-2 bg-yellow-500 text-white rounded hover:bg-yellow-600 text-sm"
        >
          处理补正
        </button>
      )}
      {canStartCheck() && (
        <button
          onClick={() => handleAction('start_check')}
          class="px-4 py-2 bg-orange-500 text-white rounded hover:bg-orange-600 text-sm"
        >
          开始核验
        </button>
      )}
      {canPassCheck() && (
        <button
          onClick={() => handleAction('pass_check')}
          class="px-4 py-2 bg-cyan-500 text-white rounded hover:bg-cyan-600 text-sm"
        >
          通过核验
        </button>
      )}
      {canReturn() && (
        <button
          onClick={() => navigate(`/orders/${orderId()}/return`)}
          class="px-4 py-2 bg-red-500 text-white rounded hover:bg-red-600 text-sm"
        >
          退回补正
        </button>
      )}
      {canMarkShortage() && (
        <button
          onClick={() => navigate(`/orders/${orderId()}/mark-shortage`)}
          class="px-4 py-2 bg-amber-700 text-white rounded hover:bg-amber-800 text-sm"
        >
          标记缺料
        </button>
      )}
      {canSubmitReview() && (
        <button
          onClick={() => handleAction('submit_review')}
          class="px-4 py-2 bg-purple-500 text-white rounded hover:bg-purple-600 text-sm"
        >
          提交复核
        </button>
      )}
      {canPassReview() && (
        <button
          onClick={() => handleAction('pass_review')}
          class="px-4 py-2 bg-green-500 text-white rounded hover:bg-green-600 text-sm"
        >
          通过复核
        </button>
      )}
      {canMarkConflict() && (
        <button
          onClick={() => navigate(`/orders/${orderId()}/mark-conflict`)}
          class="px-4 py-2 bg-purple-700 text-white rounded hover:bg-purple-800 text-sm"
        >
          标记冲突
        </button>
      )}
      {canMarkOverdue() && (
        <button
          onClick={() => navigate(`/orders/${orderId()}/mark-overdue`)}
          class="px-4 py-2 bg-red-700 text-white rounded hover:bg-red-800 text-sm"
        >
          标记逾期
        </button>
      )}
    </div>
  )

  return (
    <div class="min-h-screen bg-gray-100">
      <div class="max-w-7xl mx-auto p-6">
        <div class="bg-white rounded-lg shadow mb-6">
          <div class="p-4 border-b flex items-center justify-between">
            <div class="flex items-center gap-4">
              <button
                onClick={() => navigate('/orders')}
                class="px-3 py-1 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded"
              >
                ← 返回
              </button>
              <h1 class="text-xl font-bold text-gray-900">
                工单详情
              </h1>
            </div>
            <button
              onClick={refreshData}
              class="px-4 py-2 bg-gray-500 text-white rounded hover:bg-gray-600 text-sm"
            >
              刷新
            </button>
          </div>

          <div class="p-6 border-b">
            <div class="flex items-start justify-between gap-6">
              <div class="flex-1">
                <div class="flex items-center gap-4 mb-4">
                  <span class="text-2xl font-bold text-gray-900">{order()?.order_no}</span>
                  <StatusTag status={order()?.status} />
                </div>
                <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <InfoRow label="款式名称" value={order()?.style_name} />
                  <InfoRow label="供应商" value={order()?.supplier} />
                  <InfoRow label="数量" value={order()?.quantity} />
                  <InfoRow label="总金额" value={`¥${order()?.total_amount?.toFixed(2)}`} />
                </div>
              </div>
            </div>
          </div>

          <div class="border-b">
            <div class="flex">
              <For each={tabKeys}>
                {key => (
                  <button
                    onClick={() => setActiveTab(key)}
                    class={`px-6 py-3 text-sm font-medium border-b-2 transition-colors ${
                      activeTab() === key
                        ? 'border-blue-500 text-blue-600'
                        : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                    }`}
                  >
                    {tabLabels[key]}
                  </button>
                )}
              </For>
            </div>
          </div>

          <div class="p-6">
            {loading() ? (
              <div class="text-center py-12 text-gray-500">加载中...</div>
            ) : !order() ? (
              <div class="text-center py-12 text-gray-500">未找到工单信息</div>
            ) : (
              <>
                {activeTab() === 'basic' && (
                  <div class="space-y-6">
                    <div>
                      <h3 class="text-lg font-semibold text-gray-900 mb-4">工单信息</h3>
                      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 bg-gray-50 p-4 rounded-lg">
                        <InfoRow label="工单号" value={order()?.order_no} />
                        <InfoRow label="款式名称" value={order()?.style_name} />
                        <InfoRow label="数量" value={order()?.quantity} />
                        <InfoRow label="单价" value={`¥${order()?.unit_price?.toFixed(2)}`} />
                        <InfoRow label="总金额" value={`¥${order()?.total_amount?.toFixed(2)}`} />
                        <InfoRow label="供应商" value={order()?.supplier} />
                        <InfoRow label="交货日期" value={dayjs(order()?.delivery_date).format('YYYY-MM-DD')} />
                        <InfoRow label="截止日期" value={dayjs(order()?.deadline).format('YYYY-MM-DD')} />
                      </div>
                    </div>

                    <div>
                      <h3 class="text-lg font-semibold text-gray-900 mb-4">分类信息</h3>
                      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 bg-gray-50 p-4 rounded-lg">
                        <InfoRow label="数据类型" value={dataTypeLabels[order()?.data_type] || order()?.data_type} />
                        <InfoRow label="当前分组" value={groupLabels[order()?.current_group] || order()?.current_group} />
                        <InfoRow label="登记员" value={order()?.registrar_name} />
                        <InfoRow label="主管" value={order()?.supervisor_name} />
                        <InfoRow label="厂长" value={order()?.reviewer_name} />
                      </div>
                    </div>

                    <div>
                      <h3 class="text-lg font-semibold text-gray-900 mb-4">时间信息</h3>
                      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 bg-gray-50 p-4 rounded-lg">
                        <InfoRow label="登记时间" value={order()?.registered_at ? dayjs(order()?.registered_at).format('YYYY-MM-DD HH:mm:ss') : '-'} />
                        <InfoRow label="核验时间" value={order()?.checked_at ? dayjs(order()?.checked_at).format('YYYY-MM-DD HH:mm:ss') : '-'} />
                        <InfoRow label="复核时间" value={order()?.reviewed_at ? dayjs(order()?.reviewed_at).format('YYYY-MM-DD HH:mm:ss') : '-'} />
                      </div>
                    </div>

                    {order()?.remark && (
                      <div>
                        <h3 class="text-lg font-semibold text-gray-900 mb-4">备注</h3>
                        <div class="bg-gray-50 p-4 rounded-lg">
                          <p class="text-sm text-gray-900">{order()?.remark}</p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activeTab() === 'evidence' && (
                  <div>
                    <div class="flex justify-between items-center mb-4">
                      <h3 class="text-lg font-semibold text-gray-900">凭证列表</h3>
                      {canUploadEvidence() && (
                        <button
                          onClick={() => setShowUploadModal(true)}
                          class="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 text-sm"
                        >
                          + 上传凭证
                        </button>
                      )}
                    </div>
                    <div class="overflow-x-auto">
                      <table class="min-w-full divide-y divide-gray-200">
                        <thead class="bg-gray-50">
                          <tr>
                            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">文件名</th>
                            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">类型</th>
                            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">上传人</th>
                            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">上传时间</th>
                            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">描述</th>
                            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">操作</th>
                          </tr>
                        </thead>
                        <tbody class="bg-white divide-y divide-gray-200">
                          <For each={evidence()}>
                            {item => (
                              <tr class="hover:bg-gray-50">
                                <td class="px-4 py-3 text-sm text-gray-900">{item.file_name}</td>
                                <td class="px-4 py-3 text-sm text-gray-500">{item.type}</td>
                                <td class="px-4 py-3 text-sm text-gray-500">{item.uploader_name}</td>
                                <td class="px-4 py-3 text-sm text-gray-500">{dayjs(item.uploaded_at).format('YYYY-MM-DD HH:mm:ss')}</td>
                                <td class="px-4 py-3 text-sm text-gray-500 max-w-xs truncate" title={item.description}>{item.description || '-'}</td>
                                <td class="px-4 py-3 text-sm">
                                  <a href={item.file_url} target="_blank" class="text-blue-500 hover:text-blue-700">查看</a>
                                </td>
                              </tr>
                            )}
                          </For>
                          {evidence().length === 0 && (
                            <tr>
                              <td colspan="6" class="px-4 py-8 text-center text-gray-500">暂无凭证</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {activeTab() === 'exceptions' && (
                  <div>
                    <h3 class="text-lg font-semibold text-gray-900 mb-4">异常说明</h3>
                    <div class="overflow-x-auto">
                      <table class="min-w-full divide-y divide-gray-200">
                        <thead class="bg-gray-50">
                          <tr>
                            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">类型</th>
                            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">描述</th>
                            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">创建人</th>
                            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">创建时间</th>
                            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">状态</th>
                            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">操作</th>
                          </tr>
                        </thead>
                        <tbody class="bg-white divide-y divide-gray-200">
                          <For each={exceptions()}>
                            {item => (
                              <tr class="hover:bg-gray-50">
                                <td class="px-4 py-3 text-sm text-gray-900">{item.exception_type}</td>
                                <td class="px-4 py-3 text-sm text-gray-500 max-w-xs truncate" title={item.description}>{item.description}</td>
                                <td class="px-4 py-3 text-sm text-gray-500">{item.handler_name}</td>
                                <td class="px-4 py-3 text-sm text-gray-500">{dayjs(item.created_at).format('YYYY-MM-DD HH:mm:ss')}</td>
                                <td class="px-4 py-3">
                                  <span class={`px-2 py-1 rounded-full text-xs font-medium ${item.resolved ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                                    {item.resolved ? '已解决' : '未解决'}
                                  </span>
                                </td>
                                <td class="px-4 py-3 text-sm">
                                  {canResolveException(item) && (
                                    <button
                                      onClick={() => handleResolveException(item.id)}
                                      class="text-green-500 hover:text-green-700"
                                    >
                                      标记已解决
                                    </button>
                                  )}
                                </td>
                              </tr>
                            )}
                          </For>
                          {exceptions().length === 0 && (
                            <tr>
                              <td colspan="6" class="px-4 py-8 text-center text-gray-500">暂无异常记录</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {activeTab() === 'corrections' && (
                  <div>
                    <h3 class="text-lg font-semibold text-gray-900 mb-4">补正记录</h3>
                    <div class="overflow-x-auto">
                      <table class="min-w-full divide-y divide-gray-200">
                        <thead class="bg-gray-50">
                          <tr>
                            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">类型</th>
                            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">内容</th>
                            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">提出人</th>
                            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">状态</th>
                            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">处理人</th>
                            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">处理备注</th>
                            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">操作</th>
                          </tr>
                        </thead>
                        <tbody class="bg-white divide-y divide-gray-200">
                          <For each={corrections()}>
                            {item => (
                              <tr class="hover:bg-gray-50">
                                <td class="px-4 py-3 text-sm text-gray-900">{item.correction_type}</td>
                                <td class="px-4 py-3 text-sm text-gray-500 max-w-xs truncate" title={item.content}>{item.content}</td>
                                <td class="px-4 py-3 text-sm text-gray-500">{item.proposer_name}</td>
                                <td class="px-4 py-3">
                                  <span class={`px-2 py-1 rounded-full text-xs font-medium ${
                                    item.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                                    item.status === 'handled' ? 'bg-green-100 text-green-800' :
                                    'bg-gray-100 text-gray-800'
                                  }`}>
                                    {item.status === 'pending' ? '待处理' :
                                     item.status === 'handled' ? '已处理' : item.status}
                                  </span>
                                </td>
                                <td class="px-4 py-3 text-sm text-gray-500">{item.handler_name || '-'}</td>
                                <td class="px-4 py-3 text-sm text-gray-500 max-w-xs truncate" title={item.handle_remark}>{item.handle_remark || '-'}</td>
                                <td class="px-4 py-3 text-sm">
                                  {canHandleCorrectionItem(item) && (
                                    <button
                                      onClick={() => openCorrectionModal(item)}
                                      class="text-blue-500 hover:text-blue-700"
                                    >
                                      处理
                                    </button>
                                  )}
                                </td>
                              </tr>
                            )}
                          </For>
                          {corrections().length === 0 && (
                            <tr>
                              <td colspan="7" class="px-4 py-8 text-center text-gray-500">暂无补正记录</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {activeTab() === 'logs' && (
                  <div>
                    <h3 class="text-lg font-semibold text-gray-900 mb-4">操作记录</h3>
                    <div class="overflow-x-auto">
                      <table class="min-w-full divide-y divide-gray-200">
                        <thead class="bg-gray-50">
                          <tr>
                            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">操作人</th>
                            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">角色</th>
                            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">动作</th>
                            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">旧状态</th>
                            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">新状态</th>
                            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">备注</th>
                            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">时间</th>
                          </tr>
                        </thead>
                        <tbody class="bg-white divide-y divide-gray-200">
                          <For each={auditLogs()}>
                            {item => (
                              <tr class="hover:bg-gray-50">
                                <td class="px-4 py-3 text-sm text-gray-900">{item.operator_name}</td>
                                <td class="px-4 py-3 text-sm text-gray-500">{roleLabels[item.operator_role] || item.operator_role}</td>
                                <td class="px-4 py-3 text-sm text-gray-500">{actionLabelsMap[item.action] || item.action}</td>
                                <td class="px-4 py-3 text-sm">
                                  {item.old_status && <StatusTag status={item.old_status} />}
                                </td>
                                <td class="px-4 py-3 text-sm">
                                  {item.new_status && <StatusTag status={item.new_status} />}
                                </td>
                                <td class="px-4 py-3 text-sm text-gray-500 max-w-xs truncate" title={item.remark}>{item.remark || '-'}</td>
                                <td class="px-4 py-3 text-sm text-gray-500 whitespace-nowrap">{dayjs(item.created_at).format('YYYY-MM-DD HH:mm:ss')}</td>
                              </tr>
                            )}
                          </For>
                          {auditLogs().length === 0 && (
                            <tr>
                              <td colspan="7" class="px-4 py-8 text-center text-gray-500">暂无操作记录</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {order() && (
            <div class="p-4 border-t bg-gray-50 flex justify-end">
              <ActionButtons />
            </div>
          )}
        </div>
      </div>

      {showUploadModal() && (
        <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div class="bg-white rounded-lg shadow-xl w-full max-w-md mx-4">
            <div class="p-4 border-b flex items-center justify-between">
              <h3 class="text-lg font-semibold">上传凭证</h3>
              <button
                onClick={() => setShowUploadModal(false)}
                class="text-gray-400 hover:text-gray-600"
              >
                ×
              </button>
            </div>
            <div class="p-4 space-y-4">
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">凭证类型</label>
                <input
                  type="text"
                  value={uploadForm().type}
                  onInput={(e) => setUploadForm({ ...uploadForm(), type: e.target.value })}
                  placeholder="如：发票、收据、合同等"
                  class="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">文件名</label>
                <input
                  type="text"
                  value={uploadForm().file_name}
                  onInput={(e) => setUploadForm({ ...uploadForm(), file_name: e.target.value })}
                  placeholder="请输入文件名"
                  class="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">模拟文件选择</label>
                <div class="flex items-center gap-2">
                  <input
                    type="file"
                    class="hidden"
                    id="file-upload"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) {
                        setUploadForm({ ...uploadForm(), file_name: file.name })
                      }
                    }}
                  />
                  <label
                    for="file-upload"
                    class="px-4 py-2 bg-gray-100 text-gray-700 rounded hover:bg-gray-200 cursor-pointer text-sm"
                  >
                    选择文件
                  </label>
                  <span class="text-sm text-gray-500">（模拟上传，仅记录文件名）</span>
                </div>
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">描述</label>
                <textarea
                  value={uploadForm().description}
                  onInput={(e) => setUploadForm({ ...uploadForm(), description: e.target.value })}
                  placeholder="请输入凭证描述（可选）"
                  rows="3"
                  class="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
            <div class="p-4 border-t flex justify-end gap-2">
              <button
                onClick={() => setShowUploadModal(false)}
                class="px-4 py-2 bg-gray-100 text-gray-700 rounded hover:bg-gray-200"
              >
                取消
              </button>
              <button
                onClick={handleUploadEvidence}
                class="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
              >
                上传
              </button>
            </div>
          </div>
        </div>
      )}

      {showCorrectionModal() && selectedCorrection() && (
        <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div class="bg-white rounded-lg shadow-xl w-full max-w-md mx-4">
            <div class="p-4 border-b flex items-center justify-between">
              <h3 class="text-lg font-semibold">处理补正</h3>
              <button
                onClick={() => setShowCorrectionModal(false)}
                class="text-gray-400 hover:text-gray-600"
              >
                ×
              </button>
            </div>
            <div class="p-4 space-y-4">
              <div class="bg-gray-50 p-3 rounded-lg">
                <div class="text-sm text-gray-500 mb-1">补正类型</div>
                <div class="text-sm text-gray-900 font-medium">{selectedCorrection()?.correction_type}</div>
              </div>
              <div class="bg-gray-50 p-3 rounded-lg">
                <div class="text-sm text-gray-500 mb-1">补正内容</div>
                <div class="text-sm text-gray-900">{selectedCorrection()?.content}</div>
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">处理备注</label>
                <textarea
                  value={handleRemark()}
                  onInput={(e) => setHandleRemark(e.target.value)}
                  placeholder="请输入处理备注"
                  rows="4"
                  class="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
            <div class="p-4 border-t flex justify-end gap-2">
              <button
                onClick={() => setShowCorrectionModal(false)}
                class="px-4 py-2 bg-gray-100 text-gray-700 rounded hover:bg-gray-200"
              >
                取消
              </button>
              <button
                onClick={handleCorrectionSubmit}
                class="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
              >
                提交处理
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
