import { createSignal, createEffect, onMount, For } from 'solid-js'
import { useNavigate } from '@solidjs/router'
import dayjs from 'dayjs'
import toast from 'solid-toast'
import { auditLogs, orders } from '../api'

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

const roleLabels = {
  registrar: '登记员',
  supervisor: '主管',
  reviewer: '厂长'
}

const actionLabels = {
  create: '创建',
  update: '更新',
  submit: '提交核验',
  start_check: '开始核验',
  pass_check: '通过核验',
  return: '退回补正',
  mark_shortage: '标记缺料',
  mark_overdue: '标记逾期',
  submit_review: '提交复核',
  pass_review: '通过复核',
  archive: '归档',
  mark_conflict: '标记冲突',
  delete: '删除',
  handle_correction: '处理补正',
  resolve_exception: '解决异常',
  upload_evidence: '上传凭证'
}

const roleOptions = [
  { value: '', label: '全部角色' },
  { value: 'registrar', label: '登记员' },
  { value: 'supervisor', label: '主管' },
  { value: 'reviewer', label: '厂长' }
]

const actionOptions = [
  { value: '', label: '全部动作' },
  { value: 'create', label: '创建' },
  { value: 'update', label: '更新' },
  { value: 'submit', label: '提交核验' },
  { value: 'start_check', label: '开始核验' },
  { value: 'pass_check', label: '通过核验' },
  { value: 'return', label: '退回补正' },
  { value: 'mark_shortage', label: '标记缺料' },
  { value: 'mark_overdue', label: '标记逾期' },
  { value: 'submit_review', label: '提交复核' },
  { value: 'pass_review', label: '通过复核' },
  { value: 'archive', label: '归档' },
  { value: 'mark_conflict', label: '标记冲突' },
  { value: 'delete', label: '删除' },
  { value: 'handle_correction', label: '处理补正' },
  { value: 'resolve_exception', label: '解决异常' },
  { value: 'upload_evidence', label: '上传凭证' }
]

const getFilterFromStorage = () => {
  try {
    const saved = localStorage.getItem('audit_logs_filter')
    return saved ? JSON.parse(saved) : {
      orderNo: '',
      operatorName: '',
      role: '',
      action: '',
      page: 1,
      pageSize: 10
    }
  } catch {
    return {
      orderNo: '',
      operatorName: '',
      role: '',
      action: '',
      page: 1,
      pageSize: 10
    }
  }
}

const saveFilterToStorage = (filter) => {
  localStorage.setItem('audit_logs_filter', JSON.stringify(filter))
}

export default function AuditLogs() {
  const navigate = useNavigate()

  const [logs, setLogs] = createSignal([])
  const [ordersMap, setOrdersMap] = createSignal({})
  const [loading, setLoading] = createSignal(false)
  const [pagination, setPagination] = createSignal({ total: 0, page: 1, size: 10 })
  const [filter, setFilter] = createSignal(getFilterFromStorage())

  const fetchOrdersMap = async (orderIds) => {
    if (orderIds.length === 0) return
    try {
      const uniqueIds = [...new Set(orderIds)]
      const newMap = { ...ordersMap() }
      for (const id of uniqueIds) {
        if (!newMap[id]) {
          try {
            const res = await orders.get(id)
            if (res.code === 200) {
              newMap[id] = res.data.order
            }
          } catch (e) {
            // ignore individual errors
          }
        }
      }
      setOrdersMap(newMap)
    } catch (err) {
      // ignore
    }
  }

  const fetchLogs = async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (filter().orderNo) params.append('order_no', filter().orderNo)
      if (filter().operatorName) params.append('operator_name', filter().operatorName)
      if (filter().role) params.append('operator_role', filter().role)
      if (filter().action) params.append('action', filter().action)
      params.append('page', filter().page)
      params.append('page_size', filter().pageSize)

      const res = await auditLogs.list(params.toString())
      if (res.code === 200) {
        setLogs(res.data.list)
        setPagination({
          total: res.data.total,
          page: res.data.page,
          size: res.data.size
        })
        const orderIds = res.data.list.map(log => log.order_id).filter(id => id)
        fetchOrdersMap(orderIds)
      } else {
        toast.error(res.message || '获取操作记录失败')
      }
    } catch (err) {
      toast.error('获取操作记录失败')
    } finally {
      setLoading(false)
    }
  }

  const refreshData = () => {
    fetchLogs()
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

  const totalPages = () => Math.ceil(pagination().total / pagination().size)

  const getOrderNo = (orderId) => {
    if (!orderId) return '-'
    const order = ordersMap()[orderId]
    return order?.order_no || `#${orderId}`
  }

  const getStatusLabel = (status) => {
    if (!status) return '-'
    return statusColors[status]?.label || status
  }

  const getRoleLabel = (role) => {
    if (!role) return '-'
    return roleLabels[role] || role
  }

  const getActionLabel = (action) => {
    if (!action) return '-'
    return actionLabels[action] || action
  }

  createEffect(() => {
    saveFilterToStorage(filter())
    fetchLogs()
  })

  onMount(() => {
    refreshData()
  })

  const StatusTag = ({ status }) => {
    if (!status) return <span class="text-gray-500">-</span>
    const config = statusColors[status] || statusColors.registered
    return (
      <span class={`px-2 py-1 rounded-full text-xs font-medium ${config.bg} ${config.text}`}>
        {config.label}
      </span>
    )
  }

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
        <div class="flex items-center justify-between mb-6">
          <h1 class="text-2xl font-bold text-gray-900">操作记录</h1>
          <button
            onClick={refreshData}
            class="px-4 py-2 bg-gray-500 text-white rounded hover:bg-gray-600"
          >
            刷新
          </button>
        </div>

        <div class="bg-white rounded-lg shadow mb-6 p-4">
          <div class="flex flex-wrap items-center gap-4">
            <div class="flex items-center gap-2">
              <label class="text-sm text-gray-600">工单号：</label>
              <input
                type="text"
                value={filter().orderNo}
                oninput={(e) => updateFilter('orderNo', e.target.value)}
                placeholder="请输入工单号"
                class="rounded border-gray-300 text-sm px-3 py-2 w-40"
              />
            </div>
            <div class="flex items-center gap-2">
              <label class="text-sm text-gray-600">操作人：</label>
              <input
                type="text"
                value={filter().operatorName}
                oninput={(e) => updateFilter('operatorName', e.target.value)}
                placeholder="请输入操作人"
                class="rounded border-gray-300 text-sm px-3 py-2 w-32"
              />
            </div>
            <div class="flex items-center gap-2">
              <label class="text-sm text-gray-600">角色：</label>
              <select
                value={filter().role}
                onchange={(e) => updateFilter('role', e.target.value)}
                class="rounded border-gray-300 text-sm px-3 py-2"
              >
                <For each={roleOptions}>
                  {opt => <option value={opt.value}>{opt.label}</option>}
                </For>
              </select>
            </div>
            <div class="flex items-center gap-2">
              <label class="text-sm text-gray-600">动作类型：</label>
              <select
                value={filter().action}
                onchange={(e) => updateFilter('action', e.target.value)}
                class="rounded border-gray-300 text-sm px-3 py-2"
              >
                <For each={actionOptions}>
                  {opt => <option value={opt.value}>{opt.label}</option>}
                </For>
              </select>
            </div>
            <button
              onClick={() => {
                const defaultFilter = {
                  orderNo: '',
                  operatorName: '',
                  role: '',
                  action: '',
                  page: 1,
                  pageSize: filter().pageSize
                }
                setFilter(defaultFilter)
                saveFilterToStorage(defaultFilter)
              }}
              class="px-3 py-2 bg-gray-200 text-gray-700 rounded hover:bg-gray-300 text-sm"
            >
              重置
            </button>
          </div>
        </div>

        <div class="bg-white rounded-lg shadow">
          {loading() ? (
            <div class="p-8 text-center text-gray-500">加载中...</div>
          ) : (
            <>
              <div class="overflow-x-auto">
                <table class="min-w-full divide-y divide-gray-200">
                  <thead class="bg-gray-50">
                    <tr>
                      <th class="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase">时间</th>
                      <th class="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase">工单号</th>
                      <th class="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase">操作人</th>
                      <th class="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase">角色</th>
                      <th class="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase">动作</th>
                      <th class="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase">旧状态</th>
                      <th class="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase">新状态</th>
                      <th class="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase">备注</th>
                    </tr>
                  </thead>
                  <tbody class="bg-white divide-y divide-gray-200">
                    <For each={logs()}>
                      {log => (
                        <tr class="hover:bg-gray-50">
                          <td class="px-3 py-3 text-sm text-gray-900 whitespace-nowrap">
                            {dayjs(log.created_at).format('YYYY-MM-DD HH:mm:ss')}
                          </td>
                          <td class="px-3 py-3 text-sm">
                            {log.order_id ? (
                              <span
                                class="text-blue-600 hover:text-blue-800 cursor-pointer font-medium"
                                onClick={() => navigate(`/orders/${log.order_id}`)}
                              >
                                {getOrderNo(log.order_id)}
                              </span>
                            ) : (
                              <span class="text-gray-500">-</span>
                            )}
                          </td>
                          <td class="px-3 py-3 text-sm text-gray-900">{log.operator_name || '-'}</td>
                          <td class="px-3 py-3 text-sm text-gray-900">{getRoleLabel(log.operator_role)}</td>
                          <td class="px-3 py-3 text-sm">
                            <span class="px-2 py-1 rounded-full text-xs font-medium bg-indigo-100 text-indigo-800">
                              {getActionLabel(log.action)}
                            </span>
                          </td>
                          <td class="px-3 py-3">
                            <StatusTag status={log.old_status} />
                          </td>
                          <td class="px-3 py-3">
                            {log.old_status && log.new_status && log.old_status !== log.new_status ? (
                              <div class="flex items-center gap-1">
                                <span class="text-gray-400">→</span>
                                <StatusTag status={log.new_status} />
                              </div>
                            ) : (
                              <StatusTag status={log.new_status} />
                            )}
                          </td>
                          <td class="px-3 py-3 text-sm text-gray-600 max-w-xs truncate" title={log.remark}>
                            {log.remark || '-'}
                          </td>
                        </tr>
                      )}
                    </For>
                    {logs().length === 0 && (
                      <tr>
                        <td colspan="8" class="px-3 py-8 text-center text-gray-500">暂无操作记录</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <Pagination />
            </>
          )}
        </div>
      </div>
    </div>
  )
}
