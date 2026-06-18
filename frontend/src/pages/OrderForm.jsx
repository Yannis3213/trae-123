import { createSignal, onMount } from 'solid-js'
import { useNavigate, useParams } from '@solidjs/router'
import toast from 'solid-toast'
import request, { orders } from '../api'
import { user } from '../store'

const dataTypeOptions = [
  { value: 'smooth', label: '正常' },
  { value: 'shortage', label: '缺料' },
  { value: 'overdue', label: '逾期' },
  { value: 'returned', label: '退回补正' },
  { value: 'conflict', label: '状态冲突' }
]

export default function OrderForm() {
  const navigate = useNavigate()
  const params = useParams()
  const orderId = params.id

  const isEdit = () => !!orderId
  const pageTitle = () => isEdit() ? '编辑外协派工单' : '创建外协派工单'

  const [loading, setLoading] = createSignal(false)
  const [order, setOrder] = createSignal(null)
  const [formData, setFormData] = createSignal({
    order_no: '',
    style_name: '',
    quantity: '',
    unit_price: '',
    supplier: '',
    delivery_date: '',
    deadline: '',
    data_type: 'smooth',
    remark: ''
  })
  const [errors, setErrors] = createSignal({})
  const [orderNoChecking, setOrderNoChecking] = createSignal(false)
  const [orderNoUnique, setOrderNoUnique] = createSignal(true)

  const fetchOrder = async () => {
    setLoading(true)
    try {
      const res = await orders.get(orderId)
      if (res.code === 200) {
        const orderData = res.data.order
        if (!['registered', 'returned'].includes(orderData.status)) {
          toast.error('仅允许编辑已登记或已退回状态的工单')
          navigate('/orders')
          return
        }
        setOrder(orderData)
        setFormData({
          order_no: orderData.order_no,
          style_name: orderData.style_name,
          quantity: orderData.quantity.toString(),
          unit_price: orderData.unit_price.toString(),
          supplier: orderData.supplier,
          delivery_date: orderData.delivery_date,
          deadline: orderData.deadline,
          data_type: orderData.data_type,
          remark: orderData.remark || ''
        })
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

  const checkOrderNoUnique = async (orderNo) => {
    if (!orderNo || isEdit()) return true
    setOrderNoChecking(true)
    try {
      const res = await request.get(`/orders/check-order-no?order_no=${orderNo}`)
      if (res.code === 200) {
        setOrderNoUnique(res.data.unique)
        return res.data.unique
      }
      return true
    } catch (err) {
      console.error('Check order no error:', err)
      return true
    } finally {
      setOrderNoChecking(false)
    }
  }

  const validateForm = () => {
    const newErrors = {}
    const data = formData()

    if (!data.order_no.trim()) {
      newErrors.order_no = '工单号不能为空'
    }

    if (!data.style_name.trim()) {
      newErrors.style_name = '款式名称不能为空'
    }

    if (!data.quantity) {
      newErrors.quantity = '数量不能为空'
    } else if (Number(data.quantity) <= 0) {
      newErrors.quantity = '数量必须大于0'
    }

    if (!data.unit_price) {
      newErrors.unit_price = '单价不能为空'
    } else if (Number(data.unit_price) <= 0) {
      newErrors.unit_price = '单价必须大于0'
    }

    if (!data.supplier.trim()) {
      newErrors.supplier = '供应商不能为空'
    }

    if (!data.delivery_date) {
      newErrors.delivery_date = '交货日期不能为空'
    }

    if (!data.deadline) {
      newErrors.deadline = '截止日期不能为空'
    }

    if (!data.data_type) {
      newErrors.data_type = '数据类型不能为空'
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

  const handleOrderNoBlur = async () => {
    if (!isEdit() && formData().order_no.trim()) {
      await checkOrderNoUnique(formData().order_no)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    if (!validateForm()) {
      toast.error('请检查表单填写是否正确')
      return
    }

    if (!isEdit() && !orderNoUnique()) {
      toast.error('工单号已存在，请更换')
      return
    }

    setLoading(true)
    try {
      const submitData = {
        ...formData(),
        quantity: Number(formData().quantity),
        unit_price: Number(formData().unit_price)
      }

      let res
      if (isEdit()) {
        res = await orders.update(orderId, submitData)
      } else {
        res = await orders.create(submitData)
      }

      if (res.code === 200) {
        toast.success(isEdit() ? '编辑成功' : '创建成功')
        navigate('/orders')
      } else {
        toast.error(res.message || '操作失败')
      }
    } catch (err) {
      toast.error(err.response?.data?.message || '操作失败')
    } finally {
      setLoading(false)
    }
  }

  const handleCancel = () => {
    navigate('/orders')
  }

  onMount(() => {
    if (isEdit()) {
      fetchOrder()
    }
  })

  if (loading() && isEdit() && !order()) {
    return (
      <div class="page-container">
        <div class="page-header">
          <h1 class="page-title">{pageTitle()}</h1>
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
        <h1 class="page-title">{pageTitle()}</h1>
      </div>
      <div class="card">
        <form onSubmit={handleSubmit} class="space-y-6">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">
                工单号 <span class="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={formData().order_no}
                onInput={(e) => handleInputChange('order_no', e.target.value)}
                onBlur={handleOrderNoBlur}
                disabled={isEdit()}
                class={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                  errors().order_no || (!orderNoUnique() && !isEdit()) ? 'border-red-500' : 'border-gray-300'
                } ${isEdit() ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                placeholder="请输入工单号"
              />
              {errors().order_no && (
                <p class="mt-1 text-sm text-red-500">{errors().order_no}</p>
              )}
              {orderNoChecking() && (
                <p class="mt-1 text-sm text-gray-500">正在检查工单号...</p>
              )}
              {!orderNoUnique() && !isEdit() && !orderNoChecking() && (
                <p class="mt-1 text-sm text-red-500">工单号已存在，请更换</p>
              )}
            </div>

            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">
                款式名称 <span class="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={formData().style_name}
                onInput={(e) => handleInputChange('style_name', e.target.value)}
                class={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                  errors().style_name ? 'border-red-500' : 'border-gray-300'
                }`}
                placeholder="请输入款式名称"
              />
              {errors().style_name && (
                <p class="mt-1 text-sm text-red-500">{errors().style_name}</p>
              )}
            </div>

            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">
                数量 <span class="text-red-500">*</span>
              </label>
              <input
                type="number"
                value={formData().quantity}
                onInput={(e) => handleInputChange('quantity', e.target.value)}
                min="1"
                step="1"
                class={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                  errors().quantity ? 'border-red-500' : 'border-gray-300'
                }`}
                placeholder="请输入数量"
              />
              {errors().quantity && (
                <p class="mt-1 text-sm text-red-500">{errors().quantity}</p>
              )}
            </div>

            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">
                单价 (元) <span class="text-red-500">*</span>
              </label>
              <input
                type="number"
                value={formData().unit_price}
                onInput={(e) => handleInputChange('unit_price', e.target.value)}
                min="0.01"
                step="0.01"
                class={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                  errors().unit_price ? 'border-red-500' : 'border-gray-300'
                }`}
                placeholder="请输入单价"
              />
              {errors().unit_price && (
                <p class="mt-1 text-sm text-red-500">{errors().unit_price}</p>
              )}
            </div>

            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">
                供应商 <span class="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={formData().supplier}
                onInput={(e) => handleInputChange('supplier', e.target.value)}
                class={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                  errors().supplier ? 'border-red-500' : 'border-gray-300'
                }`}
                placeholder="请输入供应商"
              />
              {errors().supplier && (
                <p class="mt-1 text-sm text-red-500">{errors().supplier}</p>
              )}
            </div>

            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">
                交货日期 <span class="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={formData().delivery_date}
                onInput={(e) => handleInputChange('delivery_date', e.target.value)}
                class={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                  errors().delivery_date ? 'border-red-500' : 'border-gray-300'
                }`}
              />
              {errors().delivery_date && (
                <p class="mt-1 text-sm text-red-500">{errors().delivery_date}</p>
              )}
            </div>

            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">
                截止日期 <span class="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={formData().deadline}
                onInput={(e) => handleInputChange('deadline', e.target.value)}
                class={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                  errors().deadline ? 'border-red-500' : 'border-gray-300'
                }`}
              />
              {errors().deadline && (
                <p class="mt-1 text-sm text-red-500">{errors().deadline}</p>
              )}
            </div>

            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">
                数据类型 <span class="text-red-500">*</span>
              </label>
              <select
                value={formData().data_type}
                onInput={(e) => handleInputChange('data_type', e.target.value)}
                class={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                  errors().data_type ? 'border-red-500' : 'border-gray-300'
                }`}
              >
                {dataTypeOptions.map(opt => (
                  <option value={opt.value}>{opt.label}</option>
                ))}
              </select>
              {errors().data_type && (
                <p class="mt-1 text-sm text-red-500">{errors().data_type}</p>
              )}
            </div>

            <div class="md:col-span-2">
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
              disabled={loading() || orderNoChecking()}
              class="px-6 py-2 bg-blue-500 text-white rounded-md hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading() ? '提交中...' : (isEdit() ? '保存' : '创建')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
