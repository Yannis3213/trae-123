import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { listBatchOrders, archiveBatchOrder, batchAction } from '../api/client'
import './ManagerWorkbench.css'

const STATUS_MAP = {
  draft: '草稿',
  pending_review: '待复核',
  archived: '已归档',
}

function isOverdue(deadline) {
  if (!deadline) return false
  return new Date(deadline) < new Date()
}

export default function ManagerWorkbench() {
  const [orders, setOrders] = useState([])
  const [statusFilter, setStatusFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [showArchive, setShowArchive] = useState(null)
  const [archiveForm, setArchiveForm] = useState({})
  const [showBatch, setShowBatch] = useState(false)
  const [selectedIds, setSelectedIds] = useState([])
  const [batchForm, setBatchForm] = useState({})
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

  const totalCount = orders.length
  const selectedOrders = orders.filter((o) => selectedIds.includes(o.id))
  const selectedOverdue = selectedOrders.filter((o) => o.is_overdue)
  const selectedByStatus = {
    draft: selectedOrders.filter((o) => o.status === 'draft'),
    pending_review: selectedOrders.filter((o) => o.status === 'pending_review'),
    archived: selectedOrders.filter((o) => o.status === 'archived'),
  }
  const pendingArchiveCount = orders.filter((o) => o.status === 'pending_review').length
  const overdueCount = orders.filter((o) => o.is_overdue).length
  const archivedCount = orders.filter((o) => o.status === 'archived').length

  function toggleSelect(id) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }

  function toggleAll() {
    if (selectedIds.length === orders.length) {
      setSelectedIds([])
    } else {
      setSelectedIds(orders.map((o) => o.id))
    }
  }

  async function handleArchive() {
    setError('')
    try {
      await archiveBatchOrder(showArchive.id, archiveForm)
      setShowArchive(null)
      setArchiveForm({})
      fetchOrders()
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleBatchAction() {
    setError('')
    if (selectedIds.length === 0) {
      setError('请选择至少一个加工单')
      return
    }
    const overdueOrders = orders.filter((o) => selectedIds.includes(o.id) && o.is_overdue)
    const missingFields = []
    if (!batchForm.responsible_person) missingFields.push('责任人')
    if (!batchForm.deadline) missingFields.push('截止日期')
    if (!batchForm.processing_opinion) missingFields.push('处理意见')
    if (!batchForm.audit_remark) missingFields.push('审核备注')
    if (missingFields.length > 0) {
      setError(`必填项缺失：${missingFields.join('、')}`)
      return
    }
    if (overdueOrders.length > 0) {
      const names = overdueOrders.map((o) => `${o.order_no}(${o.material_name})`).join('、')
      setError(`逾期单据不能整批放行：${names}`)
      return
    }
    try {
      await batchAction({
        order_ids: selectedIds,
        action: 'approve',
        ...batchForm,
      })
      setShowBatch(false)
      setBatchForm({})
      setSelectedIds([])
      fetchOrders()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="manager-workbench">
      <div className="summary-cards">
        <div className="summary-card">
          <div className="label">加工单总数</div>
          <div className="value">{totalCount}</div>
        </div>
        <div className="summary-card warning">
          <div className="label">待归档</div>
          <div className="value">{pendingArchiveCount}</div>
        </div>
        <div className="summary-card danger">
          <div className="label">逾期</div>
          <div className="value">{overdueCount}</div>
        </div>
        <div className="summary-card success">
          <div className="label">已归档</div>
          <div className="value">{archivedCount}</div>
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
          <button className="btn btn-primary" onClick={() => { setShowBatch(true); setError(''); setBatchForm({}); }}>
            批量处理
          </button>
        </div>
      </div>

      {selectedIds.length > 0 && (
        <div className="batch-action-bar">
          已选择 {selectedIds.length} 项
          <button className="btn btn-sm btn-secondary" onClick={() => setSelectedIds([])}>取消选择</button>
        </div>
      )}

      {loading ? (
        <div className="loading">加载中...</div>
      ) : orders.length === 0 ? (
        <div className="empty-state">暂无加工单</div>
      ) : (
        <table>
          <thead>
            <tr>
              <th><input type="checkbox" className="batch-select" checked={selectedIds.length === orders.length && orders.length > 0} onChange={toggleAll} /></th>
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
                <td><input type="checkbox" className="batch-select" checked={selectedIds.includes(order.id)} onChange={() => toggleSelect(order.id)} /></td>
                <td>
                  <span className="detail-link" onClick={() => navigate(`/batch-orders/${order.id}`)}>
                    {order.order_no}
                  </span>
                </td>
                <td>{order.batch_no}</td>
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
                      <button className="btn btn-sm btn-success" onClick={() => { setShowArchive(order); setArchiveForm({}); setError(''); }}>归档</button>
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

      {showArchive && (
        <div className="modal-overlay" onClick={() => setShowArchive(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>归档 - {showArchive.order_no}</h3>
            {error && <div className="error-msg">{error}</div>}
            <div className="form-group">
              <label>审核备注</label>
              <textarea value={archiveForm.audit_remark || ''} onChange={(e) => setArchiveForm({ ...archiveForm, audit_remark: e.target.value })} />
            </div>
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setShowArchive(null)}>取消</button>
              <button className="btn btn-success" onClick={handleArchive}>确认归档</button>
            </div>
          </div>
        </div>
      )}

      {showBatch && (
        <div className="modal-overlay" onClick={() => setShowBatch(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
            <h3>批量处理</h3>

            <div className="batch-summary-card">
              <div className="batch-summary-row">
                <span className="batch-summary-label">已选择单据</span>
                <span className="batch-summary-value">{selectedIds.length} 个</span>
              </div>
              <div className="batch-summary-row">
                <span className="batch-summary-label">状态分布</span>
                <span className="batch-summary-value">
                  草稿 {selectedByStatus.draft.length} · 待复核 {selectedByStatus.pending_review.length} · 已归档 {selectedByStatus.archived.length}
                </span>
              </div>
              <div className={`batch-summary-row ${selectedOverdue.length > 0 ? 'batch-error' : ''}`}>
                <span className="batch-summary-label">逾期单据</span>
                <span className="batch-summary-value">
                  {selectedOverdue.length === 0 ? '无' : (
                    <>
                      <strong style={{ color: '#f44336' }}>{selectedOverdue.length} 个（拦截）</strong>
                      <div style={{ fontSize: 12, marginTop: 4, color: '#f44336' }}>
                        {selectedOverdue.map((o) => `${o.order_no}(${o.material_name})`).join('、')}
                      </div>
                    </>
                  )}
                </span>
              </div>
              {selectedOrders.length > 0 && (
                <div className="batch-summary-row">
                  <span className="batch-summary-label">涉及批次号</span>
                  <span className="batch-summary-value" style={{ fontSize: 12 }}>
                    {selectedOrders.map((o) => o.batch_no).join('、')}
                  </span>
                </div>
              )}
              {batchForm.audit_remark && (
                <div className="batch-summary-row">
                  <span className="batch-summary-label">审核备注</span>
                  <span className="batch-summary-value" style={{ fontSize: 12 }}>{batchForm.audit_remark}</span>
                </div>
              )}
            </div>

            {error && (
              <div className="batch-exception-card">
                <div className="batch-exception-title">⚠ 异常拦截</div>
                <div className="batch-exception-msg">{error}</div>
                {batchForm.responsible_person && (
                  <div className="batch-exception-meta">责任人：{batchForm.responsible_person}</div>
                )}
              </div>
            )}

            <div className="form-group">
              <label>责任人 *</label>
              <input value={batchForm.responsible_person || ''} onChange={(e) => setBatchForm({ ...batchForm, responsible_person: e.target.value })} />
            </div>
            <div className="form-group">
              <label>截止日期 *</label>
              <input type="date" value={batchForm.deadline || ''} onChange={(e) => setBatchForm({ ...batchForm, deadline: e.target.value })} />
            </div>
            <div className="form-group">
              <label>处理意见 *</label>
              <textarea value={batchForm.processing_opinion || ''} onChange={(e) => setBatchForm({ ...batchForm, processing_opinion: e.target.value })} />
            </div>
            <div className="form-group">
              <label>审核备注 *</label>
              <textarea value={batchForm.audit_remark || ''} onChange={(e) => setBatchForm({ ...batchForm, audit_remark: e.target.value })} placeholder="月底集中处理，请填写追溯说明" />
            </div>
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setShowBatch(false)}>取消</button>
              <button className="btn btn-primary" onClick={handleBatchAction}>确认批量处理</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
