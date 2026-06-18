import { createSignal, onMount } from 'solid-js'
import { useNavigate, useParams, useLocation } from '@solidjs/router'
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

export default function ExceptionForm() {
  const navigate = useNavigate()
  const params = useParams()
  const location = useLocation()
  const orderId = params.id

  const getExceptionType = () => {
    const path = location.pathname
    if (path.includes('mark-shortage')) return 'shortage'
    if (path.includes('mark-overdue')) return 'overdue'
    if (path.includes('mark-conflict')) return 'conflict'
    return 'shortage'
  }

  const getPageTitle = () => {
    const type = getExceptionType()
    const titles = {
      shortage: '标记缺料',
      overdue: '标记逾期',
      conflict: '标记状态冲突'
    }
    return titles[type] || '标记异常'
  }

  const getButtonText = () => {
    const type = getExceptionType()
    const texts = {
      shortage: '标记缺料',
      overdue: '标记逾期',
      conflict: '标记冲突'
    }
    return texts[type] || '提交'
  }

  const getButtonColor = () => {
    const type = getExceptionType()
    const colors = {
      shortage: 'bg-amber-700 hover:bg-amber-800',
      overdue: 'bg-red-700 hover:bg-red-800',
      conflict: 'bg-purple-700 hover:bg-purple-800'
    }
    return colors[type] || 'bg-gray-700 hover:bg-gray-800'
  }

  const [loading, setLoading] = createSignal(false)
  const [submitting, setSubmitting] = createSignal(false)
  const [order, setOrder] = createSignal(null)
  const [formData, setFormData] = createSignal({
    description: '',
    remark: ''
  })
  const [errors, setErrors] = createSignal({})

  const fetchOrder = async () => {
    setLoading(true)
    try {
      const res = await orders.get(orderId)
      if (res.code === 200) {
        setOrder(res.data.order)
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

  const validateForm = () => {
    const newErrors = {}
    const data = formData()

    if (!data.description.trim()) {
      newErrors.description = '异常描述不能为空'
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
      const type = getExceptionType()
      let res

      const submitData = {
        description: formData().description,
        remark: formData().remark
      }

      if (type === 'shortage') {
        res = await orders.markShortage(orderId, submitData)
      } else if (type === 'overdue') {
        res = await orders.markOverdue(orderId, submitData)
      } else if (type === 'conflict') {
        res = await orders.markConflict(orderId, submitData)
      }

      if (res.code === 200) {
        toast.success(`${getPageTitle()}成功`)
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

  onMount(() => {
    fetchOrder()
  })

  if (loading()) {
    return (
      <div class="page-container">
        <div class="page-header">
          <h1 class="page-title">{getPageTitle()}</h1>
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
        <h1 class="page-title">{getPageTitle()}</h1>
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

          <div class="card">
            <h2 class="text-lg font-semibold text-gray-900 mb-4">异常信息</h2>
            <form onSubmit={handleSubmit} class="space-y-6">
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">
                  异常描述 <span class="text-red-500">*</span>
                </label>
                <textarea
                  value={formData().description}
                  onInput={(e) => handleInputChange('description', e.target.value)}
                  rows="4"
                  class={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                    errors().description ? 'border-red-500' : 'border-gray-300'
                  }`}
                  placeholder={`请详细描述${getPageTitle()}的原因和情况`}
                />
                {errors().description && (
                  <p class="mt-1 text-sm text-red-500">{errors().description}</p>
                )}
              </div>

              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">
                  备注
                </label>
                <textarea
                  value={formData().remark}
                  onInput={(e) => handleInputChange('remark', e.target.value)}
                  rows="3"
                  class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="请输入备注信息（选填）"
                />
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
                  disabled={submitting()}
                  class={`px-6 py-2 text-white rounded-md disabled:opacity-50 disabled:cursor-not-allowed ${getButtonColor()}`}
                >
                  {submitting() ? '提交中...' : getButtonText()}
                </button>
              </div>
            </form>
          </div>
        </>
      )}
    </div>
  )
}
