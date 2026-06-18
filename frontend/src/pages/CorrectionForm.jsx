import { createSignal, onMount } from 'solid-js'
import { useNavigate, useParams } from '@solidjs/router'
import dayjs from 'dayjs'
import toast from 'solid-toast'
import { orders } from '../api'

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

const correctionStatusLabels = {
  pending: '待处理',
  handled: '已处理',
  resolved: '已解决'
}

export default function CorrectionForm() {
  const navigate = useNavigate()
  const params = useParams()
  const orderId = Number(params.id)

  const [loading, setLoading] = createSignal(false)
  const [submitting, setSubmitting] = createSignal(false)
  const [order, setOrder] = createSignal(null)
  const [corrections, setCorrections] = createSignal([])
  const [selectedCorrectionId, setSelectedCorrectionId] = createSignal(null)
  const [formData, setFormData] = createSignal({
    handle_remark: ''
  })
  const [errors, setErrors] = createSignal({})

  const fetchOrder = async () => {
    setLoading(true)
    try {
      const res = await orders.get(orderId)
      if (res.code === 200) {
        setOrder(res.data.order)
        setCorrections(res.data.corrections || [])
        const pendingCorrections = (res.data.corrections || []).filter(c => c.status === 'pending')
        if (pendingCorrections.length > 0) {
          setSelectedCorrectionId(pendingCorrections[0].id)
        }
      } else {
        toast.error(res.message || '获取工单详情失败')
        navigate('/orders')
      }
    } catch (err) {
      toast.error(err.response?.data?.message || '获取工单详情失败')
      navigate('/orders')
    } finally {
      setLoading(false)
    }
  }

  const refreshData = () => {
    fetchOrder()
    return fetchOrder
  }

  const pendingCorrections = () => corrections().filter(c => c.status === 'pending')
  const selectedCorrection = () => corrections().find(c => c.id === selectedCorrectionId())

  const validateForm = () => {
    const newErrors = {}

    if (!selectedCorrectionId()) {
      newErrors.correction = '请选择要处理的补正记录'
    }

    if (!formData().handle_remark.trim()) {
      newErrors.handle_remark = '处理备注不能为空'
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleInputChange = (field, value) => {
    setFormData({ ...formData(), [field]: value })
    if (errors()[field]) {
      setErrors({ ...errors(), [field]: '' })
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    if (!validateForm()) {
      toast.error('请检查表单填写是否正确')
      return
    }

    setSubmitting(true)
    try {
      const res = await orders.handleCorrection(orderId, selectedCorrectionId(), formData())
      if (res.code === 200) {
        toast.success('处理补正成功')
        navigate(`/orders/${orderId}`)
      } else {
        toast.error(res.message || '操作失败')
      }
    } catch (err) {
      toast.error(err.response?.data?.message || '操作失败')
    } finally {
      setSubmitting(false)
    }
  }

  const handleCancel = () => {
    navigate(`/orders/${orderId}`)
  }

  const StatusTag = ({ status }) => {
    const config = statusColors[status] || statusColors.registered
    return (
      <span class={`px-2 py-1 rounded-full text-xs font-medium ${config.bg} ${config.text}`}>
        {config.label}
      </span>
    )
  }

  const CorrectionStatusTag = ({ status }) => {
    const colors = {
      pending: 'bg-yellow-100 text-yellow-800',
      handled: 'bg-blue-100 text-blue-800',
      resolved: 'bg-green-100 text-green-800'
    }
    const color = colors[status] || colors.pending
    return (
      <span class={`px-2 py-1 rounded-full text-xs font-medium ${color}`}>
        {correctionStatusLabels[status] || status}
      </span>
    )
  }

  onMount(() => {
    refreshData()
  })

  if (loading()) {
    return (
      <div class="page-container">
        <div class="page-header">
          <h1 class="page-title">处理补正</h1>
        </div>
        <div class="card">
          <div class="p-8 text-center text-gray-500">加载中...</div>
        </div>
      </div>
    )
  }

  return (
    <div class="page-container">
      <div class="page-header">
        <h1 class="page-title">处理补正</h1>
      </div>

      {order() && (
        <>
          <div class="card mb-6">
            <h2 class="text-lg font-semibold text-gray-900 mb-4">工单基本信息</h2>
            <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <p class="text-sm text-gray-500">工单号</p>
                <p class="font-medium">{order().order_no}</p>
              </div>
              <div>
                <p class="text-sm text-gray-500">款式名称</p>
                <p class="font-medium">{order().style_name}</p>
              </div>
              <div>
                <p class="text-sm text-gray-500">数量</p>
                <p class="font-medium">{order().quantity}</p>
              </div>
              <div>
                <p class="text-sm text-gray-500">单价</p>
                <p class="font-medium">¥{order().unit_price.toFixed(2)}</p>
              </div>
              <div>
                <p class="text-sm text-gray-500">供应商</p>
                <p class="font-medium">{order().supplier}</p>
              </div>
              <div>
                <p class="text-sm text-gray-500">交货日期</p>
                <p class="font-medium">{dayjs(order().delivery_date).format('YYYY-MM-DD')}</p>
              </div>
              <div>
                <p class="text-sm text-gray-500">截止日期</p>
                <p class="font-medium">{dayjs(order().deadline).format('YYYY-MM-DD')}</p>
              </div>
              <div>
                <p class="text-sm text-gray-500">当前状态</p>
                <p class="font-medium"><StatusTag status={order().status} /></p>
              </div>
            </div>
          </div>

          <div class="card mb-6">
            <h2 class="text-lg font-semibold text-gray-900 mb-4">待处理补正记录</h2>
            {pendingCorrections().length === 0 ? (
              <div class="p-8 text-center text-gray-500">暂无待处理的补正记录</div>
            ) : (
              <div class="space-y-4">
                {pendingCorrections().map(correction => (
                  <div
                    onClick={() => setSelectedCorrectionId(correction.id)}
                    class={`p-4 border rounded-lg cursor-pointer transition-colors ${
                      selectedCorrectionId() === correction.id
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <div class="flex items-start justify-between mb-2">
                      <div class="flex items-center gap-2">
                        <input
                          type="radio"
                          checked={selectedCorrectionId() === correction.id}
                          onChange={() => setSelectedCorrectionId(correction.id)}
                          class="mt-1"
                        />
                        <span class="font-medium">{correction.correction_type}</span>
                        <CorrectionStatusTag status={correction.status} />
                      </div>
                      <span class="text-sm text-gray-500">
                        {dayjs(correction.created_at).format('YYYY-MM-DD HH:mm')}
                      </span>
                    </div>
                    <div class="ml-6">
                      <p class="text-sm text-gray-700 mb-2"><strong>补正内容：</strong>{correction.content}</p>
                      <p class="text-sm text-gray-500">
                        提出人：{correction.proposer_name}
                      </p>
                      {correction.remark && (
                        <p class="text-sm text-gray-500">备注：{correction.remark}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {errors().correction && (
              <p class="mt-2 text-sm text-red-500">{errors().correction}</p>
            )}
          </div>

          {selectedCorrection() && (
            <div class="card">
              <h2 class="text-lg font-semibold text-gray-900 mb-4">处理补正</h2>
              <form onSubmit={handleSubmit} class="space-y-6">
                <div>
                  <label class="block text-sm font-medium text-gray-700 mb-1">
                    处理备注 <span class="text-red-500">*</span>
                  </label>
                  <textarea
                    value={formData().handle_remark}
                    onInput={(e) => handleInputChange('handle_remark', e.target.value)}
                    rows="4"
                    class={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                      errors().handle_remark ? 'border-red-500' : 'border-gray-300'
                    }`}
                    placeholder="请输入处理补正的详细说明"
                  />
                  {errors().handle_remark && (
                    <p class="mt-1 text-sm text-red-500">{errors().handle_remark}</p>
                  )}
                </div>

                <div class="flex items-center justify-end gap-4 pt-4 border-t">
                  <button
                    type="button"
                    onClick={handleCancel}
                    class="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    disabled={submitting() || pendingCorrections().length === 0}
                    class="px-6 py-2 bg-yellow-500 text-white rounded-md hover:bg-yellow-600 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {submitting() ? '提交中...' : '提交处理'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </>
      )}
    </div>
  )
}
