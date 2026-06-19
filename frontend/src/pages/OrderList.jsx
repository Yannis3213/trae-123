import { signal, effect } from '@preact/signals'
import { listOrders, createOrder } from '../api.js'
import { userRole, currentUser } from '../store.js'
import { StatusBadge, EXCEPTION_MAP } from '../components/StatusBadge.jsx'

const orders = signal([])
const statusFilter = signal('')
const loading = signal(false)
const showCreateModal = signal(false)
const createForm = signal({
  customer_name: '',
  product_model: '',
  fault_desc: '',
  repair_reason: '',
  deadline: '',
})
const createError = signal('')

const STATUS_OPTIONS = [
  { value: '', label: '全部状态' },
  { value: 'pending', label: '待确认' },
  { value: 'dispatching', label: '调度中' },
  { value: 'reviewing', label: '待复核' },
  { value: 'confirmed', label: '已复查' },
  { value: 'exception', label: '异常' },
  { value: 'returned', label: '退回补正' },
]

export function OrderList({ onNavigate }) {
  const role = userRole.value

  effect(() => {
    fetchOrders()
  })

  async function fetchOrders() {
    loading.value = true
    try {
      const params = {}
      if (statusFilter.value) params.status = statusFilter.value
      if (currentUser.value) {
        params.role = currentUser.value.role
        params.user_id = currentUser.value.id
      }
      const data = await listOrders(params)
      orders.value = data.orders || []
    } catch (e) {
      console.error('获取工单列表失败', e)
    } finally {
      loading.value = false
    }
  }

  async function handleCreate(e) {
    e.preventDefault()
    createError.value = ''
    try {
      await createOrder({
        ...createForm.value,
        creator_id: currentUser.value?.id,
      })
      showCreateModal.value = false
      createForm.value = { customer_name: '', product_model: '', fault_desc: '', repair_reason: '', deadline: '' }
      fetchOrders()
    } catch (e) {
      createError.value = e.error || '创建失败'
    }
  }

  return (
    <div style={{ padding: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <div>
          <h2 style={{ fontSize: '20px', fontWeight: 700, color: '#f1f5f9', margin: 0 }}>返修工单列表</h2>
          <p style={{ fontSize: '13px', color: '#64748b', margin: '4px 0 0' }}>管理返修申请、调度和复核全流程</p>
        </div>
        {role === 'service_staff' && (
          <button
            onClick={() => (showCreateModal.value = true)}
            style={{
              padding: '8px 20px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: '#f59e0b',
              color: '#1e293b',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            + 新建返修申请
          </button>
        )}
      </div>

      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
        {STATUS_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            onClick={() => {
              statusFilter.value = opt.value
              fetchOrders()
            }}
            style={{
              padding: '6px 14px',
              borderRadius: '9999px',
              fontSize: '12px',
              fontWeight: 600,
              border: statusFilter.value === opt.value ? '1px solid #f59e0b' : '1px solid #334155',
              backgroundColor: statusFilter.value === opt.value ? '#f59e0b' : 'transparent',
              color: statusFilter.value === opt.value ? '#1e293b' : '#94a3b8',
              cursor: 'pointer',
              transition: 'all 0.15s',
            }}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {loading.value ? (
        <div style={{ textAlign: 'center', padding: '40px', color: '#64748b' }}>加载中...</div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table
            style={{
              width: '100%',
              borderCollapse: 'separate',
              borderSpacing: 0,
              fontSize: '13px',
            }}
          >
            <thead>
              <tr>
                {['工单号', '客户', '型号', '故障描述', '状态', '异常类型', '指派师傅', '创建时间', '逾期', '操作'].map((h) => (
                  <th
                    key={h}
                    style={{
                      padding: '10px 12px',
                      textAlign: 'left',
                      borderBottom: '2px solid #334155',
                      color: '#94a3b8',
                      fontWeight: 600,
                      fontSize: '12px',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {orders.value.map((o) => (
                <tr
                  key={o.id}
                  style={{
                    backgroundColor: o.is_overdue ? 'rgba(239,68,68,0.05)' : 'transparent',
                    borderLeft: o.is_overdue ? '3px solid #ef4444' : '3px solid transparent',
                  }}
                >
                  <td style={{ padding: '10px 12px', borderBottom: '1px solid #1e293b', color: '#f59e0b', fontWeight: 600 }}>
                    {o.order_no}
                  </td>
                  <td style={{ padding: '10px 12px', borderBottom: '1px solid #1e293b', color: '#e2e8f0' }}>
                    {o.customer_name}
                  </td>
                  <td style={{ padding: '10px 12px', borderBottom: '1px solid #1e293b', color: '#94a3b8' }}>
                    {o.product_model}
                  </td>
                  <td style={{ padding: '10px 12px', borderBottom: '1px solid #1e293b', color: '#cbd5e1', maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {o.fault_desc}
                  </td>
                  <td style={{ padding: '10px 12px', borderBottom: '1px solid #1e293b' }}>
                    <StatusBadge status={o.status} />
                  </td>
                  <td style={{ padding: '10px 12px', borderBottom: '1px solid #1e293b', color: '#94a3b8', fontSize: '12px' }}>
                    {o.exception_type ? (EXCEPTION_MAP[o.exception_type]?.label || o.exception_type) : '-'}
                  </td>
                  <td style={{ padding: '10px 12px', borderBottom: '1px solid #1e293b', color: '#94a3b8' }}>
                    {o.assignee || '-'}
                  </td>
                  <td style={{ padding: '10px 12px', borderBottom: '1px solid #1e293b', color: '#64748b', fontSize: '12px', whiteSpace: 'nowrap' }}>
                    {o.created_at?.slice(0, 10)}
                  </td>
                  <td style={{ padding: '10px 12px', borderBottom: '1px solid #1e293b' }}>
                    {o.is_overdue ? (
                      <span style={{ color: '#ef4444', fontWeight: 700, fontSize: '12px' }}>逾期</span>
                    ) : (
                      <span style={{ color: '#64748b', fontSize: '12px' }}>-</span>
                    )}
                  </td>
                  <td style={{ padding: '10px 12px', borderBottom: '1px solid #1e293b' }}>
                    <button
                      onClick={() => onNavigate(`/order/${o.id}`)}
                      style={{
                        padding: '4px 12px',
                        borderRadius: '6px',
                        border: '1px solid #334155',
                        backgroundColor: 'transparent',
                        color: '#f59e0b',
                        fontSize: '12px',
                        cursor: 'pointer',
                        fontWeight: 600,
                      }}
                    >
                      查看
                    </button>
                  </td>
                </tr>
              ))}
              {orders.value.length === 0 && (
                <tr>
                  <td colSpan={10} style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
                    暂无工单数据
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {showCreateModal.value && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 100,
          }}
          onClick={() => (showCreateModal.value = false)}
        >
          <div
            style={{
              width: '480px',
              backgroundColor: '#1e293b',
              borderRadius: '12px',
              padding: '24px',
              border: '1px solid #334155',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ fontSize: '16px', fontWeight: 700, color: '#f1f5f9', margin: '0 0 20px' }}>
              新建返修申请
            </h3>
            <form onSubmit={handleCreate}>
              {[
                { key: 'customer_name', label: '客户名称', required: true },
                { key: 'product_model', label: '产品型号' },
                { key: 'fault_desc', label: '故障描述', required: true },
                { key: 'repair_reason', label: '返修原因' },
                { key: 'deadline', label: '截止时间', type: 'datetime-local' },
              ].map((field) => (
                <div key={field.key} style={{ marginBottom: '14px' }}>
                  <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '4px' }}>
                    {field.label}{field.required ? ' *' : ''}
                  </label>
                  <input
                    type={field.type || 'text'}
                    value={createForm.value[field.key]}
                    onInput={(e) => {
                      createForm.value = { ...createForm.value, [field.key]: e.target.value }
                    }}
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: '6px',
                      border: '1px solid #334155',
                      backgroundColor: '#0f172a',
                      color: '#f1f5f9',
                      fontSize: '13px',
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              ))}
              {createError.value && (
                <div style={{ marginBottom: '12px', padding: '8px', borderRadius: '6px', backgroundColor: '#fee2e2', color: '#ef4444', fontSize: '12px' }}>
                  {createError.value}
                </div>
              )}
              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={() => (showCreateModal.value = false)}
                  style={{ padding: '8px 16px', borderRadius: '6px', border: '1px solid #334155', backgroundColor: 'transparent', color: '#94a3b8', cursor: 'pointer', fontSize: '13px' }}
                >
                  取消
                </button>
                <button
                  type="submit"
                  style={{ padding: '8px 16px', borderRadius: '6px', border: 'none', backgroundColor: '#f59e0b', color: '#1e293b', fontWeight: 700, cursor: 'pointer', fontSize: '13px' }}
                >
                  提交申请
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
