import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { listBatchOrders, createBatchOrder, supplementBatchOrder, submitForReview } from '../api/client'
import './PlannerWorkbench.css'

const STATUS_MAP = {
  draft: '草稿',
  pending_review: '待复核',
  archived: '已归档',
}

function isOverdue(deadline) {
  if (!deadline) return false
  return new Date(deadline) < new Date()
}

export default function PlannerWorkbench() {
  const [orders, setOrders] = useState([])
  const [statusFilter, setStatusFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [showSupplement, setShowSupplement] = useState(null)
  const [form, setForm] = useState({})
  const [suppForm, setSuppForm] = useState({})
  const [error, setError] = useState('')
  const navigate = useNavigate()

  function fetchOrders() {
    setLoading(true)
    listBatchOrders(statusFilter || undefined)
      .then((data) => setOrders(data || []))
      .catch(() => setOrders([]))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    fetchOrders()
  }, [statusFilter])

  const draftCount = orders.filter((o) => o.status === 'draft').length
  const pendingSuppCount = orders.filter((o) => o.status === 'draft' && o.needs_supplement).length
  const overdueCount = orders.filter((o) => isOverdue(o.deadline)).length

  async function handleCreate() {
    setError('')
    try {
      await createBatchOrder(form)
      setShowCreate(false)
      setForm({})
      fetchOrders()
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleSupplement() {
    setError('')
    try {
      await supplementBatchOrder(showSupplement.id, suppForm)
      setShowSupplement(null)
      setSuppForm({})
      fetchOrders()
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleSubmit(id) {
    if (!window.confirm('确认提交审核？')) return
    try {
      await submitForReview(id)
      fetchOrders()
    } catch (err) {
      alert(err.message)
    }
  }

  return (
    <div className="planner-workbench">
      <div className="summary-cards">
        <div className="summary-card">
          <div className="label">我的草稿</div>
          <div className="value">{draftCount}</div>
        </div>
        <div className="summary-card warning">
          <div className="label">待补齐材料</div>
          <div className="value">{pendingSuppCount}</div>
        </div>
        <div className="summary-card danger">
          <div className="label">逾期</div>
          <div className="value">{overdueCount}</div>
        </div>
      </div>

      <div className="top-bar">
        <h2>加工单列表</h2>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
          <div className="filter-bar">
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">全部状态</option>
              <option value="draft">草稿</option>
              <option value="pending_review">待复核</option>
              <option value="archived">已归档</option>
            </select>
          </div>
          <button className="btn btn-primary" onClick={() => setShowCreate(true)}>新建加工单</button>
        </div>
      </div>

      {loading ? (
        <div className="loading">加载中...</div>
      ) : orders.length === 0 ? (
        <div className="empty-state">暂无加工单</div>
      ) : (
        <table>
          <thead>
            <tr>
              <th>单据编号</th>
              <th>原料批次号</th>
              <th>原料名称</th>
              <th>数量</th>
              <th>责任人</th>
              <th>截止日期</th>
              <th>状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr key={order.id}>
                <td>
                  <span className="detail-link" onClick={() => navigate(`/batch-orders/${order.id}`)}>
                    {order.order_no}
                  </span>
                </td>
                <td>{order.material_batch_no}</td>
                <td>{order.material_name}</td>
                <td>{order.quantity}{order.unit ? ` ${order.unit}` : ''}</td>
                <td>{order.responsible_person}</td>
                <td>
                  <span className={isOverdue(order.deadline) ? 'is-overdue' : ''}>
                    {order.deadline || '-'}
                  </span>
                </td>
                <td>
                  <span className={`status-badge status-${order.status}`}>
                    {STATUS_MAP[order.status] || order.status}
                  </span>
                  {isOverdue(order.deadline) && order.status !== 'archived' && (
                    <span className="status-badge status-overdue" style={{ marginLeft: 4 }}>逾期</span>
                  )}
                </td>
                <td>
                  <div className="action-btns">
                    {order.status === 'draft' && (
                      <>
                        <button className="btn btn-sm btn-secondary" onClick={() => navigate(`/batch-orders/${order.id}`)}>编辑</button>
                        <button className="btn btn-sm btn-warning" onClick={() => { setShowSupplement(order); setSuppForm({}); setError(''); }}>补齐材料</button>
                        <button className="btn btn-sm btn-primary" onClick={() => handleSubmit(order.id)}>提交审核</button>
                      </>
                    )}
                    {order.status === 'pending_review' && (
                      <button className="btn btn-sm btn-secondary" onClick={() => navigate(`/batch-orders/${order.id}`)}>查看详情</button>
                    )}
                    {order.status === 'archived' && (
                      <button className="btn btn-sm btn-secondary" onClick={() => navigate(`/batch-orders/${order.id}`)}>查看详情</button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {showCreate && (
        <div className="modal-overlay" onClick={() => setShowCreate(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>新建加工单</h3>
            {error && <div className="error-msg">{error}</div>}
            <div className="form-group">
              <label>原料批次号</label>
              <input value={form.material_batch_no || ''} onChange={(e) => setForm({ ...form, material_batch_no: e.target.value })} />
            </div>
            <div className="form-group">
              <label>原料名称</label>
              <input value={form.material_name || ''} onChange={(e) => setForm({ ...form, material_name: e.target.value })} />
            </div>
            <div className="form-group">
              <label>数量</label>
              <input type="number" value={form.quantity || ''} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })} />
            </div>
            <div className="form-group">
              <label>单位</label>
              <input value={form.unit || ''} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
            </div>
            <div className="form-group">
              <label>责任人</label>
              <input value={form.responsible_person || ''} onChange={(e) => setForm({ ...form, responsible_person: e.target.value })} />
            </div>
            <div className="form-group">
              <label>截止日期</label>
              <input type="date" value={form.deadline || ''} onChange={(e) => setForm({ ...form, deadline: e.target.value })} />
            </div>
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setShowCreate(false)}>取消</button>
              <button className="btn btn-primary" onClick={handleCreate}>创建</button>
            </div>
          </div>
        </div>
      )}

      {showSupplement && (
        <div className="modal-overlay" onClick={() => setShowSupplement(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>补齐材料 - {showSupplement.order_no}</h3>
            {error && <div className="error-msg">{error}</div>}
            <div className="form-group">
              <label>材料名称</label>
              <input value={suppForm.material_name || ''} onChange={(e) => setSuppForm({ ...suppForm, material_name: e.target.value })} />
            </div>
            <div className="form-group">
              <label>材料规格</label>
              <input value={suppForm.material_spec || ''} onChange={(e) => setSuppForm({ ...suppForm, material_spec: e.target.value })} />
            </div>
            <div className="form-group">
              <label>数量</label>
              <input type="number" value={suppForm.quantity || ''} onChange={(e) => setSuppForm({ ...suppForm, quantity: Number(e.target.value) })} />
            </div>
            <div className="form-group">
              <label>单位</label>
              <input value={suppForm.unit || ''} onChange={(e) => setSuppForm({ ...suppForm, unit: e.target.value })} />
            </div>
            <div className="form-group">
              <label>审核备注</label>
              <textarea value={suppForm.audit_remark || ''} onChange={(e) => setSuppForm({ ...suppForm, audit_remark: e.target.value })} />
            </div>
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setShowSupplement(null)}>取消</button>
              <button className="btn btn-warning" onClick={handleSupplement}>提交</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
