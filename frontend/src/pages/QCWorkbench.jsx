import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { listBatchOrders, reviewBatchOrder, correctBatchOrder } from '../api/client'
import './QCWorkbench.css'

const STATUS_MAP = {
  draft: '草稿',
  pending_review: '待复核',
  archived: '已归档',
}

function isOverdue(deadline) {
  if (!deadline) return false
  return new Date(deadline) < new Date()
}

export default function QCWorkbench() {
  const [orders, setOrders] = useState([])
  const [statusFilter, setStatusFilter] = useState('pending_review')
  const [loading, setLoading] = useState(true)
  const [showReview, setShowReview] = useState(null)
  const [showCorrect, setShowCorrect] = useState(null)
  const [reviewForm, setReviewForm] = useState({})
  const [correctForm, setCorrectForm] = useState({})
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

  const pendingCount = orders.filter((o) => o.status === 'pending_review').length
  const reviewedToday = 0
  const overdueCount = orders.filter((o) => isOverdue(o.deadline)).length

  async function handleReview() {
    setError('')
    try {
      await reviewBatchOrder(showReview.id, reviewForm)
      setShowReview(null)
      setReviewForm({})
      fetchOrders()
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleCorrect() {
    setError('')
    if (!correctForm.correct_field || !correctForm.correct_value || !correctForm.exception_reason) {
      setError('所有字段为必填')
      return
    }
    try {
      await correctBatchOrder(showCorrect.id, correctForm)
      setShowCorrect(null)
      setCorrectForm({})
      fetchOrders()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="qc-workbench">
      <div className="summary-cards">
        <div className="summary-card warning">
          <div className="label">待复核</div>
          <div className="value">{pendingCount}</div>
        </div>
        <div className="summary-card">
          <div className="label">今日已审核</div>
          <div className="value">{reviewedToday}</div>
        </div>
        <div className="summary-card danger">
          <div className="label">逾期</div>
          <div className="value">{overdueCount}</div>
        </div>
      </div>

      <div className="top-bar">
        <h2>加工单列表</h2>
        <div className="filter-bar">
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">全部状态</option>
            <option value="draft">草稿</option>
            <option value="pending_review">待复核</option>
            <option value="archived">已归档</option>
          </select>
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
                    {order.status === 'pending_review' && (
                      <>
                        <button className="btn btn-sm btn-primary" onClick={() => { setShowReview(order); setReviewForm({}); setError(''); }}>办理</button>
                        <button className="btn btn-sm btn-warning" onClick={() => { setShowCorrect(order); setCorrectForm({}); setError(''); }}>补正</button>
                      </>
                    )}
                    {(order.status === 'draft' || order.status === 'archived') && (
                      <button className="btn btn-sm btn-secondary" onClick={() => navigate(`/batch-orders/${order.id}`)}>查看详情</button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {showReview && (
        <div className="modal-overlay" onClick={() => setShowReview(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>办理复核 - {showReview.order_no}</h3>
            {error && <div className="error-msg">{error}</div>}
            <div className="form-group">
              <label>处理意见</label>
              <textarea value={reviewForm.processing_opinion || ''} onChange={(e) => setReviewForm({ ...reviewForm, processing_opinion: e.target.value })} />
            </div>
            <div className="form-group">
              <label>审核备注</label>
              <textarea value={reviewForm.audit_remark || ''} onChange={(e) => setReviewForm({ ...reviewForm, audit_remark: e.target.value })} />
            </div>
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setShowReview(null)}>取消</button>
              <button className="btn btn-primary" onClick={handleReview}>确认</button>
            </div>
          </div>
        </div>
      )}

      {showCorrect && (
        <div className="modal-overlay" onClick={() => setShowCorrect(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>补正 - {showCorrect.order_no}</h3>
            {error && <div className="error-msg">{error}</div>}
            <div className="form-group">
              <label>补正字段 *</label>
              <input value={correctForm.correct_field || ''} onChange={(e) => setCorrectForm({ ...correctForm, correct_field: e.target.value })} placeholder="如: material_name" />
            </div>
            <div className="form-group">
              <label>补正值 *</label>
              <input value={correctForm.correct_value || ''} onChange={(e) => setCorrectForm({ ...correctForm, correct_value: e.target.value })} />
            </div>
            <div className="form-group">
              <label>异常原因 *</label>
              <textarea value={correctForm.exception_reason || ''} onChange={(e) => setCorrectForm({ ...correctForm, exception_reason: e.target.value })} />
            </div>
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setShowCorrect(null)}>取消</button>
              <button className="btn btn-warning" onClick={handleCorrect}>确认补正</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
