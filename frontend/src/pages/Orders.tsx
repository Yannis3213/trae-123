import { useState, useEffect } from 'preact/hooks'
import type { User, AfterSalesOrder, OrderStatus } from '../types'
import { StatusLabel, RoleLabel } from '../types'
import { orderApi } from '../api'
import dayjs from 'dayjs'

interface Props {
  user: User
  module: 'register' | 'verify' | 'review'
  refreshKey: number
}

export default function Orders({ user, module, refreshKey }: Props) {
  const [orders, setOrders] = useState<AfterSalesOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState<any>(null)
  const [filterStatus, setFilterStatus] = useState<string>('')
  const [keyword, setKeyword] = useState('')
  const [isOverdue, setIsOverdue] = useState<string>('')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [showCreate, setShowCreate] = useState(false)
  const [newOrder, setNewOrder] = useState({
    order_no: '',
    live_stream_id: '',
    product_id: '',
    product_name: '',
    buyer_id: '',
    buyer_name: '',
    refund_amount: 0,
    reason: ''
  })
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const moduleConfig: Record<string, { title: string; desc: string }> = {
    register: { title: '售后处理单登记', desc: '售后处理登记员发起/补正售后处理单' },
    verify: { title: '过程核验', desc: '售后处理审核主管办理售后处理单' },
    review: { title: '复核归档', desc: '直播电商团队复核负责人复核归档' }
  }

  const loadData = async () => {
    setLoading(true)
    try {
      const [statsRes, listRes] = await Promise.all([
        orderApi.stats(),
        orderApi.list({
          status: filterStatus || undefined,
          keyword: keyword || undefined,
          is_overdue: isOverdue === '' ? undefined : isOverdue === 'true'
        })
      ])
      if (statsRes.code === 0) setStats(statsRes.data)
      if (listRes.code === 0) setOrders(listRes.data.list)
    } catch (err: any) {
      console.error('Load error:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [filterStatus, keyword, isOverdue, refreshKey])

  const getStatusBadgeClass = (status: OrderStatus, overdue: boolean) => {
    if (overdue) return 'badge badge-overdue'
    const map: Record<OrderStatus, string> = {
      pending_accept: 'badge badge-pending',
      accepted: 'badge badge-accepted',
      processing: 'badge badge-processing',
      pending_review: 'badge badge-review',
      review_passed: 'badge badge-passed',
      archived: 'badge badge-archived',
      returned: 'badge badge-returned',
      rejected: 'badge badge-rejected',
      overdue: 'badge badge-overdue'
    }
    return `badge ${map[status]}`
  }

  const handleCreate = async () => {
    setError('')
    setSuccess('')
    if (!newOrder.order_no || !newOrder.product_name || !newOrder.buyer_name || newOrder.refund_amount <= 0) {
      setError('请填写完整的售后处理单信息（订单号、商品名称、买家姓名、退款金额）')
      return
    }
    try {
      const res = await orderApi.create(newOrder)
      if (res.code === 0) {
        setSuccess('售后处理单创建成功')
        setShowCreate(false)
        setNewOrder({
          order_no: '', live_stream_id: '', product_id: '', product_name: '',
          buyer_id: '', buyer_name: '', refund_amount: 0, reason: ''
        })
        loadData()
        setTimeout(() => setSuccess(''), 3000)
      } else {
        setError(res.message)
      }
    } catch (err: any) {
      setError(err.message || '创建失败')
    }
  }

  const handleAccept = async (order: AfterSalesOrder) => {
    try {
      const res = await orderApi.accept(order.id, order.version)
      if (res.code === 0) {
        setSuccess(`已接单：${order.order_no}`)
        loadData()
        setTimeout(() => setSuccess(''), 3000)
      } else {
        setError(res.message)
        setTimeout(() => setError(''), 5000)
      }
    } catch (err: any) {
      setError(err.message || '操作失败')
      setTimeout(() => setError(''), 5000)
    }
  }

  const canAccept = (order: AfterSalesOrder) => {
    if (order.is_overdue) return false
    if (user.role === 'auditor' && order.status === 'pending_accept') return true
    if (user.role === 'reviewer' && order.status === 'pending_review') return true
    return false
  }

  const filteredOrders = orders.filter(o => {
    if (module === 'verify') return ['pending_accept', 'accepted', 'processing', 'returned'].includes(o.status)
    if (module === 'review') return ['pending_review', 'processing', 'review_passed', 'rejected'].includes(o.status)
    return true
  })

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id])
  }

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredOrders.length) {
      setSelectedIds([])
    } else {
      setSelectedIds(filteredOrders.map(o => o.id))
    }
  }

  const goToBatch = () => {
    localStorage.setItem('batchSelectedIds', JSON.stringify(selectedIds))
    localStorage.setItem('batchSelectedVersions', JSON.stringify(
      Object.fromEntries(filteredOrders.filter(o => selectedIds.includes(o.id)).map(o => [o.id, o.version]))
    ))
    window.location.hash = '#/batch'
  }

  if (loading && !orders.length) {
    return <div className="empty">加载中...</div>
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">{moduleConfig[module].title}</div>
          <div style={{ color: '#6b7280', fontSize: '13px', marginTop: '4px' }}>{moduleConfig[module].desc}</div>
        </div>
        <div className="page-actions">
          {module === 'register' && (user.role === 'registrar' || user.role === 'admin') && (
            <button className="btn btn-primary" onClick={() => setShowCreate(true)}>+ 新建售后处理单</button>
          )}
          {selectedIds.length > 0 && (
            <button className="btn btn-primary" onClick={goToBatch}>批量处理 ({selectedIds.length}项)</button>
          )}
          <button className="btn btn-secondary" onClick={loadData}>🔄 刷新</button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {stats && (
        <div className="stats-row">
          <div className="stat-item">
            <div className="value">{stats.total}</div>
            <div className="label">全部</div>
          </div>
          <div className="stat-item">
            <div className="value" style={{ color: '#92400e' }}>{stats.pending_accept}</div>
            <div className="label">待接单</div>
          </div>
          <div className="stat-item">
            <div className="value" style={{ color: '#1e40af' }}>{stats.accepted}</div>
            <div className="label">已接单/处理中</div>
          </div>
          <div className="stat-item">
            <div className="value" style={{ color: '#065f46' }}>{stats.review_passed}</div>
            <div className="label">验收通过</div>
          </div>
          <div className="stat-item">
            <div className="value" style={{ color: '#991b1b' }}>{stats.overdue}</div>
            <div className="label">超期未处理</div>
          </div>
          <div className="stat-item">
            <div className="value" style={{ color: '#b45309' }}>{stats.returned}</div>
            <div className="label">退回补正</div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="filter-bar">
          <select value={filterStatus} onChange={(e) => setFilterStatus(e.currentTarget.value)}>
            <option value="">全部状态</option>
            <option value="pending_accept">待接单</option>
            <option value="accepted">已接单</option>
            <option value="processing">处理中</option>
            <option value="pending_review">待复核</option>
            <option value="review_passed">验收通过</option>
            <option value="archived">已归档</option>
            <option value="returned">退回补正</option>
            <option value="rejected">已驳回</option>
            <option value="overdue">已超期</option>
          </select>
          <select value={isOverdue} onChange={(e) => setIsOverdue(e.currentTarget.value)}>
            <option value="">超期状态</option>
            <option value="true">超期</option>
            <option value="false">未超期</option>
          </select>
          <input
            type="text"
            placeholder="搜索订单号/商品/买家"
            value={keyword}
            onInput={(e) => setKeyword(e.currentTarget.value)}
            style={{ flex: '1', minWidth: '200px' }}
          />
          <button className="btn btn-secondary" onClick={() => { setFilterStatus(''); setKeyword(''); setIsOverdue('') }}>重置</button>
        </div>

        <table>
          <thead>
            <tr>
              <th className="checkbox-cell">
                <input
                  type="checkbox"
                  checked={selectedIds.length === filteredOrders.length && filteredOrders.length > 0}
                  onChange={toggleSelectAll}
                />
              </th>
              <th>售后处理单号</th>
              <th>直播场次</th>
              <th>商品</th>
              <th>买家</th>
              <th>退款金额</th>
              <th>状态</th>
              <th>当前处理人</th>
              <th>截止时间</th>
              <th>创建时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {filteredOrders.length === 0 ? (
              <tr><td colSpan={11} className="empty">暂无数据</td></tr>
            ) : filteredOrders.map(order => (
              <tr key={order.id}>
                <td className="checkbox-cell">
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(order.id)}
                    onChange={() => toggleSelect(order.id)}
                  />
                </td>
                <td>
                  <a href={`#/orders/${order.id}`} style={{ color: '#1e40af', fontWeight: '500' }}>
                    {order.order_no}
                  </a>
                  {order.import_batch_id && <span style={{ marginLeft: '4px', fontSize: '11px', color: '#6b7280' }}>[导入]</span>}
                </td>
                <td>{order.live_stream_id || '-'}</td>
                <td>{order.product_name}</td>
                <td>{order.buyer_name}</td>
                <td style={{ color: '#dc2626', fontWeight: '500' }}>¥{order.refund_amount.toFixed(2)}</td>
                <td>
                  <span className={getStatusBadgeClass(order.status, order.is_overdue)}>
                    {order.is_overdue ? '已超期' : StatusLabel[order.status]}
                  </span>
                </td>
                <td>
                  {order.current_handler === 'registrar' && RoleLabel.registrar}
                  {order.current_handler === 'auditor' && RoleLabel.auditor}
                  {order.current_handler === 'reviewer' && RoleLabel.reviewer}
                </td>
                <td style={{ color: order.is_overdue ? '#dc2626' : '#374151' }}>
                  {dayjs(order.deadline_at).format('MM-DD HH:mm')}
                </td>
                <td>{dayjs(order.created_at).format('MM-DD HH:mm')}</td>
                <td>
                  <a href={`#/orders/${order.id}`} className="btn btn-secondary" style={{ padding: '4px 10px', fontSize: '12px' }}>详情</a>
                  {canAccept(order) && (
                    <button
                      className="btn btn-primary"
                      style={{ padding: '4px 10px', fontSize: '12px', marginLeft: '4px' }}
                      onClick={() => handleAccept(order)}
                    >接单</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showCreate && (
        <div className="modal-mask" onClick={() => setShowCreate(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">新建售后处理单</div>
              <button className="modal-close" onClick={() => setShowCreate(false)}>×</button>
            </div>
            <div className="modal-body">
              {error && <div className="alert alert-error">{error}</div>}
              <div className="form-group">
                <label className="form-label">售后处理单号 *</label>
                <input
                  className="form-control"
                  placeholder="如：AS20250101001"
                  value={newOrder.order_no}
                  onInput={(e) => setNewOrder({ ...newOrder, order_no: e.currentTarget.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">直播场次ID</label>
                <input
                  className="form-control"
                  placeholder="如：LIVE20250101"
                  value={newOrder.live_stream_id}
                  onInput={(e) => setNewOrder({ ...newOrder, live_stream_id: e.currentTarget.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">商品ID</label>
                <input
                  className="form-control"
                  value={newOrder.product_id}
                  onInput={(e) => setNewOrder({ ...newOrder, product_id: e.currentTarget.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">商品名称 *</label>
                <input
                  className="form-control"
                  value={newOrder.product_name}
                  onInput={(e) => setNewOrder({ ...newOrder, product_name: e.currentTarget.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">买家ID</label>
                <input
                  className="form-control"
                  value={newOrder.buyer_id}
                  onInput={(e) => setNewOrder({ ...newOrder, buyer_id: e.currentTarget.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">买家姓名 *</label>
                <input
                  className="form-control"
                  value={newOrder.buyer_name}
                  onInput={(e) => setNewOrder({ ...newOrder, buyer_name: e.currentTarget.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">退款金额 (元) *</label>
                <input
                  type="number"
                  className="form-control"
                  value={newOrder.refund_amount}
                  onInput={(e) => setNewOrder({ ...newOrder, refund_amount: parseFloat(e.currentTarget.value) || 0 })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">售后原因</label>
                <textarea
                  className="form-control"
                  placeholder="请详细描述售后原因"
                  value={newOrder.reason}
                  onInput={(e) => setNewOrder({ ...newOrder, reason: e.currentTarget.value })}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowCreate(false)}>取消</button>
              <button className="btn btn-primary" onClick={handleCreate}>创建</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
