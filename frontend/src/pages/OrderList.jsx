import { createSignal, createEffect, onMount, For } from 'solid-js'
import { useNavigate } from '@solidjs/router'
import dayjs from 'dayjs'
import toast from 'solid-toast'
import { orders as ordersApi, statistics as statisticsApi } from '../api'
import { user } from '../store'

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

const statusOptions = [
  { value: '', label: '全部状态' },
  { value: 'registered', label: '已登记' },
  { value: 'pending_check', label: '待核验' },
  { value: 'checking', label: '核验中' },
  { value: 'checked', label: '核验通过' },
  { value: 'pending_review', label: '待复核' },
  { value: 'archived', label: '已归档' },
  { value: 'returned', label: '已退回' },
  { value: 'shortage', label: '缺料' },
  { value: 'overdue', label: '逾期' },
  { value: 'conflict', label: '状态冲突' }
]

const dataTypeOptions = [
  { value: '', label: '全部类型' },
  { value: 'smooth', label: '正常' },
  { value: 'shortage', label: '缺料' },
  { value: 'overdue', label: '逾期' },
  { value: 'returned', label: '退回补正' },
  { value: 'conflict', label: '状态冲突' }
]

const groupOptions = [
  { value: '', label: '全部分组' },
  { value: 'normal', label: '正常' },
  { value: 'expiring', label: '临期' },
  { value: 'overdue', label: '逾期' }
]

const getFilterFromStorage = () => {
  try {
    const saved = localStorage.getItem('order_filter')
    return saved ? JSON.parse(saved) : {
      status: '',
      dataType: '',
      currentGroup: '',
      page: 1,
      pageSize: 10
    }
  } catch {
    return {
      status: '',
      dataType: '',
      currentGroup: '',
      page: 1,
      pageSize: 10
    }
  }
}

const saveFilterToStorage = (filter) => {
  localStorage.setItem('order_filter', JSON.stringify(filter))
}

export default function OrderList() {
  const navigate = useNavigate()

  const [statistics, setStatistics] = createSignal(null)
  const [orders, setOrders] = createSignal([])
  const [loading, setLoading] = createSignal(false)
  const [selectedIds, setSelectedIds] = createSignal([])
  const [pagination, setPagination] = createSignal({ total: 0, page: 1, size: 10 })
  const [filter, setFilter] = createSignal(getFilterFromStorage())
  const [expandedGroups, setExpandedGroups] = createSignal({ normal: true, expiring: true, overdue: true })
  const [showBatchFailModal, setShowBatchFailModal] = createSignal(false)
  const [batchFailResult, setBatchFailResult] = createSignal({ success_count: 0, fail_count: 0, fail_reasons: {} })

  const fetchStatistics = async () => {
    try {
      const res = await statisticsApi.get()
      if (res.code === 200) {
        setStatistics(res.data)
      } else {
        toast.error(res.message || '获取统计数据失败')
      }
    } catch (err) {
      toast.error(err.response?.data?.message || '获取统计数据失败')
    }
  }

  const fetchOrders = async () => {
    setLoading(true)
    try {
      const params = {}
      if (filter().status) params.status = filter().status
      if (filter().dataType) params.data_type = filter().dataType
      if (filter().currentGroup) params.current_group = filter().currentGroup
      params.page = filter().page
      params.page_size = filter().pageSize

      const res = await ordersApi.list(params)
      if (res.code === 200) {
        setOrders(res.data.list || [])
        setPagination({
          total: res.data.total || 0,
          page: res.data.page || filter().page,
          size: res.data.size || filter().pageSize
        })
      } else {
        toast.error(res.message || '获取工单列表失败')
      }
    } catch (err) {
      toast.error(err.response?.data?.message || '获取工单列表失败')
    } finally {
      setLoading(false)
    }
  }

  const refreshData = () => {
    fetchStatistics()
    fetchOrders()
  }

  const updateFilter = (key, value) => {
    const newFilter = { ...filter(), [key]: value, page: 1 }
    setFilter(newFilter)
    saveFilterToStorage(newFilter)
  }

  const changePage = (page) => {
    const newFilter = { ...filter(), page }
    setFilter(newFilter)
    saveFilterToStorage(newFilter)
  }

  const changePageSize = (pageSize) => {
    const newFilter = { ...filter(), pageSize, page: 1 }
    setFilter(newFilter)
    saveFilterToStorage(newFilter)
  }

  const toggleGroup = (group) => {
    setExpandedGroups({ ...expandedGroups(), [group]: !expandedGroups()[group] })
  }

  const toggleSelectAll = () => {
    if (selectedIds().length === orders().length) {
      setSelectedIds([])
    } else {
      setSelectedIds(orders().map(o => o.id))
    }
  }

  const toggleSelect = (id) => {
    if (selectedIds().includes(id)) {
      setSelectedIds(selectedIds().filter(i => i !== id))
    } else {
      setSelectedIds([...selectedIds(), id])
    }
  }

  const handleAction = async (orderId, action, remark = '') => {
    try {
      let res
      const body = remark ? { remark } : {}
      switch (action) {
        case 'submit':
          res = await ordersApi.submitCheck(orderId, body)
          break
        case 'start_check':
          res = await ordersApi.startCheck(orderId, body)
          break
        case 'pass_check':
          res = await ordersApi.passCheck(orderId, body)
          break
        case 'submit_review':
          res = await ordersApi.submitReview(orderId, body)
          break
        case 'pass_review':
          res = await ordersApi.passReview(orderId, body)
          break
        default:
          toast.error('未知操作类型')
          return
      }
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

  const handleDelete = async (orderId) => {
    if (!confirm('确定要删除这个工单吗？')) return
    try {
      const res = await ordersApi.delete(orderId)
      if (res.code === 200) {
        toast.success('删除成功')
        refreshData()
      } else {
        toast.error(res.message || '删除失败')
      }
    } catch (err) {
      toast.error(err.response?.data?.message || '删除失败')
    }
  }

  const handleBatchAction = async (action) => {
    if (selectedIds().length === 0) {
      toast.error('请先选择工单')
      return
    }

    const actionLabels = {
      pass_check: '批量通过核验',
      submit_review: '批量提交复核',
      mark_shortage: '批量标记缺料',
      mark_overdue: '批量标记逾期'
    }

    if (!confirm(`确定要${actionLabels[action]}吗？`)) return

    try {
      const res = await ordersApi.batchHandle({
        ids: selectedIds(),
        action,
        remark: actionLabels[action]
      })
      if (res.code === 200) {
        const { success_ids, failed_ids, fail_reasons } = res.data || {}
        const successCount = (success_ids || []).length
        const failCount = (failed_ids || []).length

        if (failCount > 0) {
          setBatchFailResult({
            success_count: successCount,
            fail_count: failCount,
            fail_reasons: fail_reasons || {}
          })
          setShowBatchFailModal(true)
        } else {
          toast.success(`批量操作成功，共 ${successCount} 条`)
        }
        setSelectedIds([])
        refreshData()
      } else {
        toast.error(res.message || '批量操作失败')
      }
    } catch (err) {
      toast.error(err.response?.data?.message || '批量操作失败')
    }
  }

  const canEdit = (order) => {
    return user()?.role === 'registrar' && 
      (order.status === 'registered' || order.status === 'returned')
  }

  const canDelete = (order) => {
    return user()?.role === 'registrar' && order.status === 'registered'
  }

  const canSubmitCheck = (order) => {
    return user()?.role === 'registrar' && 
      (order.status === 'registered' || order.status === 'returned')
  }

  const canHandleCorrection = (order) => {
    return user()?.role === 'registrar' && order.status === 'returned'
  }

  const canStartCheck = (order) => {
    return user()?.role === 'supervisor' && order.status === 'pending_check'
  }

  const canPassCheck = (order) => {
    return user()?.role === 'supervisor' && 
      ['checking', 'shortage', 'overdue', 'conflict'].includes(order.status)
  }

  const canReturn = (order) => {
    return user()?.role === 'supervisor' && order.status === 'checking'
  }

  const canMarkShortage = (order) => {
    return user()?.role === 'supervisor' && order.status === 'checking'
  }

  const canSubmitReview = (order) => {
    return user()?.role === 'supervisor' && order.status === 'checked'
  }

  const canPassReview = (order) => {
    return user()?.role === 'reviewer' && 
      ['pending_review', 'checked'].includes(order.status)
  }

  const canMarkConflict = (order) => {
    return user()?.role === 'reviewer' && order.status === 'pending_review'
  }

  const canMarkOverdue = (order) => {
    return (user()?.role === 'supervisor' || user()?.role === 'reviewer') && 
      ['checked', 'pending_review'].includes(order.status)
  }

  const groupOrders = () => {
    const groups = { normal: [], expiring: [], overdue: [] }
    orders().forEach(order => {
      const group = order.current_group || 'normal'
      if (groups[group]) {
        groups[group].push(order)
      }
    })
    return groups
  }

  const totalPages = () => Math.ceil(pagination().total / pagination().size)

  createEffect(() => {
    saveFilterToStorage(filter())
    fetchOrders()
  })

  onMount(() => {
    refreshData()
  })

  const StatCard = ({ label, value, color }) => (
    <div class="bg-white rounded-lg shadow p-4 border-l-4" style={{ borderLeftColor: color }}>
      <div class="text-sm text-gray-500">{label}</div>
      <div class="text-2xl font-bold mt-1" style={{ color }}>{value || 0}</div>
    </div>
  )

  const StatusTag = ({ status }) => {
    const config = statusColors[status] || statusColors.registered
    return (
      <span class={`px-2 py-1 rounded-full text-xs font-medium ${config.bg} ${config.text}`}>
        {config.label}
      </span>
    )
  }

  const ActionButtons = ({ order }) => (
    <div class="flex flex-wrap gap-1">
      {canEdit(order) && (
        <button
          onClick={() => navigate(`/orders/${order.id}/edit`)}
          class="px-2 py-1 text-xs bg-blue-500 text-white rounded hover:bg-blue-600"
        >
          编辑
        </button>
      )}
      {canDelete(order) && (
        <button
          onClick={() => handleDelete(order.id)}
          class="px-2 py-1 text-xs bg-red-500 text-white rounded hover:bg-red-600"
        >
          删除
        </button>
      )}
      {canSubmitCheck(order) && (
        <button
          onClick={() => handleAction(order.id, 'submit')}
          class="px-2 py-1 text-xs bg-green-500 text-white rounded hover:bg-green-600"
        >
          提交核验
        </button>
      )}
      {canHandleCorrection(order) && (
        <button
          onClick={() => navigate(`/orders/${order.id}/corrections`)}
          class="px-2 py-1 text-xs bg-yellow-500 text-white rounded hover:bg-yellow-600"
        >
          处理补正
        </button>
      )}
      {canStartCheck(order) && (
        <button
          onClick={() => handleAction(order.id, 'start_check')}
          class="px-2 py-1 text-xs bg-orange-500 text-white rounded hover:bg-orange-600"
        >
          开始核验
        </button>
      )}
      {canPassCheck(order) && (
        <button
          onClick={() => handleAction(order.id, 'pass_check')}
          class="px-2 py-1 text-xs bg-cyan-500 text-white rounded hover:bg-cyan-600"
        >
          通过
        </button>
      )}
      {canReturn(order) && (
        <button
          onClick={() => navigate(`/orders/${order.id}/return`)}
          class="px-2 py-1 text-xs bg-red-500 text-white rounded hover:bg-red-600"
        >
          退回
        </button>
      )}
      {canMarkShortage(order) && (
        <button
          onClick={() => navigate(`/orders/${order.id}/mark-shortage`)}
          class="px-2 py-1 text-xs bg-amber-700 text-white rounded hover:bg-amber-800"
        >
          标记缺料
        </button>
      )}
      {canSubmitReview(order) && (
        <button
          onClick={() => handleAction(order.id, 'submit_review')}
          class="px-2 py-1 text-xs bg-purple-500 text-white rounded hover:bg-purple-600"
        >
          提交复核
        </button>
      )}
      {canPassReview(order) && (
        <button
          onClick={() => handleAction(order.id, 'pass_review')}
          class="px-2 py-1 text-xs bg-green-500 text-white rounded hover:bg-green-600"
        >
          通过复核
        </button>
      )}
      {canMarkConflict(order) && (
        <button
          onClick={() => navigate(`/orders/${order.id}/mark-conflict`)}
          class="px-2 py-1 text-xs bg-purple-700 text-white rounded hover:bg-purple-800"
        >
          标记冲突
        </button>
      )}
      {canMarkOverdue(order) && (
        <button
          onClick={() => navigate(`/orders/${order.id}/mark-overdue`)}
          class="px-2 py-1 text-xs bg-red-700 text-white rounded hover:bg-red-800"
        >
          标记逾期
        </button>
      )}
      <button
        onClick={() => navigate(`/orders/${order.id}`)}
        class="px-2 py-1 text-xs bg-gray-500 text-white rounded hover:bg-gray-600"
      >
        详情
      </button>
    </div>
  )

  const OrderTable = ({ orders: orderList, group }) => (
    <div class="overflow-x-auto">
      <table class="min-w-full divide-y divide-gray-200">
        <thead class="bg-gray-50">
          <tr>
            <th class="px-3 py-2 text-left">
              <input
                type="checkbox"
                checked={orderList.length > 0 && orderList.every(o => selectedIds().includes(o.id))}
                onchange={toggleSelectAll}
                class="rounded border-gray-300"
              />
            </th>
            <th class="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">工单号</th>
            <th class="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">款式名称</th>
            <th class="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">数量</th>
            <th class="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">单价</th>
            <th class="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">总金额</th>
            <th class="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">供应商</th>
            <th class="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">交货日期</th>
            <th class="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">状态</th>
            <th class="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">数据类型</th>
            <th class="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">截止日期</th>
            <th class="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">分组</th>
            <th class="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">登记员</th>
            <th class="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">操作</th>
          </tr>
        </thead>
        <tbody class="bg-white divide-y divide-gray-200">
          <For each={orderList}>
            {order => (
              <tr class="hover:bg-gray-50">
                <td class="px-3 py-2">
                  <input
                    type="checkbox"
                    checked={selectedIds().includes(order.id)}
                    onchange={() => toggleSelect(order.id)}
                    class="rounded border-gray-300"
                  />
                </td>
                <td class="px-3 py-2 text-sm font-medium text-gray-900">{order.order_no}</td>
                <td class="px-3 py-2 text-sm text-gray-900">{order.style_name}</td>
                <td class="px-3 py-2 text-sm text-gray-900">{order.quantity}</td>
                <td class="px-3 py-2 text-sm text-gray-900">¥{order.unit_price.toFixed(2)}</td>
                <td class="px-3 py-2 text-sm text-gray-900">¥{order.total_amount.toFixed(2)}</td>
                <td class="px-3 py-2 text-sm text-gray-900">{order.supplier}</td>
                <td class="px-3 py-2 text-sm text-gray-900">{dayjs(order.delivery_date).format('YYYY-MM-DD')}</td>
                <td class="px-3 py-2"><StatusTag status={order.status} /></td>
                <td class="px-3 py-2 text-sm text-gray-900">{dataTypeOptions.find(d => d.value === order.data_type)?.label || order.data_type}</td>
                <td class="px-3 py-2 text-sm text-gray-900">{dayjs(order.deadline).format('YYYY-MM-DD')}</td>
                <td class="px-3 py-2 text-sm text-gray-900">{groupOptions.find(g => g.value === order.current_group)?.label || order.current_group}</td>
                <td class="px-3 py-2 text-sm text-gray-900">{order.registrar_name}</td>
                <td class="px-3 py-2"><ActionButtons order={order} /></td>
              </tr>
            )}
          </For>
          {orderList.length === 0 && (
            <tr>
              <td colspan="14" class="px-3 py-8 text-center text-gray-500">暂无数据</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )

  const Pagination = () => (
    <div class="flex items-center justify-between px-4 py-3 bg-white border-t">
      <div class="flex items-center gap-4">
        <span class="text-sm text-gray-700">
          共 {pagination().total} 条，第 {pagination().page} / {totalPages() || 1} 页
        </span>
        <select
          value={filter().pageSize}
          onchange={(e) => changePageSize(Number(e.target.value))}
          class="rounded border-gray-300 text-sm"
        >
          <option value="10">10条/页</option>
          <option value="20">20条/页</option>
          <option value="50">50条/页</option>
          <option value="100">100条/页</option>
        </select>
      </div>
      <div class="flex items-center gap-2">
        <button
          onClick={() => changePage(1)}
          disabled={pagination().page === 1}
          class="px-3 py-1 rounded border text-sm disabled:opacity-50 disabled:cursor-not-allowed"
        >
          首页
        </button>
        <button
          onClick={() => changePage(pagination().page - 1)}
          disabled={pagination().page === 1}
          class="px-3 py-1 rounded border text-sm disabled:opacity-50 disabled:cursor-not-allowed"
        >
          上一页
        </button>
        <button
          onClick={() => changePage(pagination().page + 1)}
          disabled={pagination().page >= totalPages()}
          class="px-3 py-1 rounded border text-sm disabled:opacity-50 disabled:cursor-not-allowed"
        >
          下一页
        </button>
        <button
          onClick={() => changePage(totalPages())}
          disabled={pagination().page >= totalPages()}
          class="px-3 py-1 rounded border text-sm disabled:opacity-50 disabled:cursor-not-allowed"
        >
          末页
        </button>
      </div>
    </div>
  )

  return (
    <div class="min-h-screen bg-gray-100 p-6">
      <div class="max-w-7xl mx-auto">
        <h1 class="text-2xl font-bold text-gray-900 mb-6">工单列表</h1>

        <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-7 gap-4 mb-6">
          <StatCard label="总数" value={statistics()?.status?.total} color="#6B7280" />
          <StatCard label="正常" value={statistics()?.groups?.normal} color="#10B981" />
          <StatCard label="临期" value={statistics()?.groups?.expiring} color="#F59E0B" />
          <StatCard label="逾期" value={statistics()?.groups?.overdue} color="#EF4444" />
          <StatCard label="待核验" value={statistics()?.status?.pending_check || 0} color="#3B82F6" />
          <StatCard label="核验中" value={statistics()?.status?.checking || 0} color="#F97316" />
          <StatCard label="待复核" value={statistics()?.status?.pending_review || 0} color="#8B5CF6" />
        </div>

        <div class="bg-white rounded-lg shadow mb-6 p-4">
          <div class="flex flex-wrap items-center gap-4">
            <div class="flex items-center gap-2">
              <label class="text-sm text-gray-600">状态：</label>
              <select
                value={filter().status}
                onchange={(e) => updateFilter('status', e.target.value)}
                class="rounded border-gray-300 text-sm px-3 py-2"
              >
                <For each={statusOptions}>
                  {opt => <option value={opt.value}>{opt.label}</option>}
                </For>
              </select>
            </div>
            <div class="flex items-center gap-2">
              <label class="text-sm text-gray-600">数据类型：</label>
              <select
                value={filter().dataType}
                onchange={(e) => updateFilter('dataType', e.target.value)}
                class="rounded border-gray-300 text-sm px-3 py-2"
              >
                <For each={dataTypeOptions}>
                  {opt => <option value={opt.value}>{opt.label}</option>}
                </For>
              </select>
            </div>
            <div class="flex items-center gap-2">
              <label class="text-sm text-gray-600">分组：</label>
              <select
                value={filter().currentGroup}
                onchange={(e) => updateFilter('currentGroup', e.target.value)}
                class="rounded border-gray-300 text-sm px-3 py-2"
              >
                <For each={groupOptions}>
                  {opt => <option value={opt.value}>{opt.label}</option>}
                </For>
              </select>
            </div>
          </div>
        </div>

        <div class="bg-white rounded-lg shadow mb-4 p-4">
          <div class="flex flex-wrap items-center justify-between gap-4">
            <div class="flex flex-wrap items-center gap-2">
              {user()?.role === 'registrar' && (
                <button
                  onClick={() => navigate('/orders/create')}
                  class="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
                >
                  创建工单
                </button>
              )}
              {(user()?.role === 'supervisor' || user()?.role === 'reviewer') && (
                <>
                  {user()?.role === 'supervisor' && (
                    <>
                      <button
                        onClick={() => handleBatchAction('pass_check')}
                        disabled={selectedIds().length === 0}
                        class="px-4 py-2 bg-cyan-500 text-white rounded hover:bg-cyan-600 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        批量通过核验 ({selectedIds().length})
                      </button>
                      <button
                        onClick={() => handleBatchAction('submit_review')}
                        disabled={selectedIds().length === 0}
                        class="px-4 py-2 bg-purple-500 text-white rounded hover:bg-purple-600 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        批量提交复核 ({selectedIds().length})
                      </button>
                      <button
                        onClick={() => handleBatchAction('mark_shortage')}
                        disabled={selectedIds().length === 0}
                        class="px-4 py-2 bg-amber-700 text-white rounded hover:bg-amber-800 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        批量标记缺料 ({selectedIds().length})
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => handleBatchAction('mark_overdue')}
                    disabled={selectedIds().length === 0}
                    class="px-4 py-2 bg-red-700 text-white rounded hover:bg-red-800 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    批量标记逾期 ({selectedIds().length})
                  </button>
                </>
              )}
            </div>
            <button
              onClick={refreshData}
              class="px-4 py-2 bg-gray-500 text-white rounded hover:bg-gray-600"
            >
              刷新
            </button>
          </div>
        </div>

        <div class="bg-white rounded-lg shadow">
          {loading() ? (
            <div class="p-8 text-center text-gray-500">加载中...</div>
          ) : (
            <>
              <For each={Object.entries(groupOrders())}>
                {([group, orderList]) => {
                  const groupLabels = { normal: '正常', expiring: '临期', overdue: '逾期' }
                  const groupColors = { normal: 'bg-green-100 text-green-800', expiring: 'bg-yellow-100 text-yellow-800', overdue: 'bg-red-100 text-red-800' }
                  if (orderList.length === 0) return null
                  return (
                    <div class="border-b">
                      <div
                        onClick={() => toggleGroup(group)}
                        class={`flex items-center justify-between px-4 py-3 cursor-pointer ${groupColors[group]}`}
                      >
                        <div class="flex items-center gap-2">
                          <span class="font-medium">{groupLabels[group]}</span>
                          <span class="text-sm">({orderList.length} 条)</span>
                        </div>
                        <span class="text-sm">{expandedGroups()[group] ? '▼' : '▶'}</span>
                      </div>
                      {expandedGroups()[group] && (
                        <OrderTable orders={orderList} group={group} />
                      )}
                    </div>
                  )
                }}
              </For>
              {orders().length === 0 && (
                <div class="p-8 text-center text-gray-500">暂无工单数据</div>
              )}
              <Pagination />
            </>
          )}
        </div>
      </div>

      {showBatchFailModal() && (
        <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div class="bg-white rounded-lg shadow-xl w-full max-w-lg mx-4">
            <div class="p-4 border-b flex items-center justify-between">
              <h3 class="text-lg font-semibold">批量操作结果</h3>
              <button
                onClick={() => setShowBatchFailModal(false)}
                class="text-gray-400 hover:text-gray-600 text-2xl"
              >
                ×
              </button>
            </div>
            <div class="p-4 space-y-4">
              <div class="flex gap-4">
                <div class="flex-1 bg-green-50 p-3 rounded-lg text-center">
                  <div class="text-green-600 text-2xl font-bold">{batchFailResult().success_count}</div>
                  <div class="text-green-700 text-sm">成功条数</div>
                </div>
                <div class="flex-1 bg-red-50 p-3 rounded-lg text-center">
                  <div class="text-red-600 text-2xl font-bold">{batchFailResult().fail_count}</div>
                  <div class="text-red-700 text-sm">失败条数</div>
                </div>
              </div>
              {Object.keys(batchFailResult().fail_reasons || {}).length > 0 && (
                <div>
                  <div class="text-sm font-medium text-gray-700 mb-2">失败详情：</div>
                  <div class="bg-gray-50 rounded-lg max-h-64 overflow-y-auto">
                    <table class="min-w-full divide-y divide-gray-200">
                      <thead class="bg-gray-100">
                        <tr>
                          <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">工单ID</th>
                          <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">失败原因</th>
                        </tr>
                      </thead>
                      <tbody class="bg-white divide-y divide-gray-200">
                        <For each={Object.entries(batchFailResult().fail_reasons || {})}>
                          {([orderId, reason]) => (
                            <tr>
                              <td class="px-3 py-2 text-sm text-gray-900">#{orderId}</td>
                              <td class="px-3 py-2 text-sm text-red-600">{reason}</td>
                            </tr>
                          )}
                        </For>
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
            <div class="p-4 border-t flex justify-end">
              <button
                onClick={() => setShowBatchFailModal(false)}
                class="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
              >
                确定
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
