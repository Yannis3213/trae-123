import { useState, useEffect } from 'preact/hooks'
import { useNavigate } from 'react-router-dom'
import { listOrders, getStatistics, createOrder, batchProcess } from '../api.js'
import { roleLabels, statusLabels, archiveStatusLabels } from '../App.jsx'

const warningLabels = {
  normal: '正常',
  approaching: '临期',
  overdue: '逾期'
}

export default function OrderList({ currentUser }) {
  const navigate = useNavigate()
  const [orders, setOrders] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize] = useState(10)
  const [status, setStatus] = useState('')
  const [warningLevel, setWarningLevel] = useState('')
  const [keyword, setKeyword] = useState('')
  const [stats, setStats] = useState({})
  const [selectedIds, setSelectedIds] = useState(new Set())
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [showBatchModal, setShowBatchModal] = useState(false)
  const [batchAction, setBatchAction] = useState('')
  const [batchOpinion, setBatchOpinion] = useState('')
  const [batchResult, setBatchResult] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const [formData, setFormData] = useState({
    order_no: '',
    fabric_name: '',
    fabric_type: '',
    quantity: '',
    unit: '米',
    supplier: '',
    fabric_purchase_data: '',
    arrival_inspection_data: '',
    registration_data: ''
  })

  useEffect(() => {
    if (currentUser) {
      loadData()
      loadStats()
    }
  }, [currentUser, page, status, warningLevel, keyword])

  const loadData = async () => {
    try {
      const data = await listOrders({
        page,
        page_size: pageSize,
        status,
        warning_level: warningLevel,
        keyword
      })
      setOrders(data.items)
      setTotal(data.total)
    } catch (e) {
      setError(e.message)
    }
  }

  const loadStats = async () => {
    try {
      const data = await getStatistics()
      setStats(data)
    } catch (e) {
      console.error(e)
    }
  }

  const handleSelectAll = (checked) => {
    if (checked) {
      setSelectedIds(new Set(orders.map(o => o.id)))
    } else {
      setSelectedIds(new Set())
    }
  }

  const handleSelectOne = (id, checked) => {
    const newSet = new Set(selectedIds)
    if (checked) {
      newSet.add(id)
    } else {
      newSet.delete(id)
    }
    setSelectedIds(newSet)
  }

  const handleCreate = async () => {
    setError('')
    try {
      const data = {
        ...formData,
        quantity: parseInt(formData.quantity)
      }
      await createOrder(data)
      setShowCreateModal(false)
      loadData()
      loadStats()
      setFormData({
        order_no: '',
        fabric_name: '',
        fabric_type: '',
        quantity: '',
        unit: '米',
        supplier: '',
        fabric_purchase_data: '',
        arrival_inspection_data: '',
        registration_data: ''
      })
    } catch (e) {
      setError(e.message)
    }
  }

  const handleBatchProcess = async () => {
    setError('')
    setLoading(true)
    try {
      const items = orders
        .filter(o => selectedIds.has(o.id))
        .map(o => ({ id: o.id, version: o.version }))

      const result = await batchProcess({
        items,
        action: batchAction,
        opinion: batchOpinion
      })
      setBatchResult(result)
      loadData()
      loadStats()
      setSelectedIds(new Set())
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  const canBatchProcess = currentUser && 
    ['fabric_supervisor', 'factory_reviewer', 'order_follower', 'pattern_supervisor'].includes(currentUser.role) && 
    selectedIds.size > 0
  const canCreate = currentUser && currentUser.role === 'fabric_registrar'

  const getBatchActions = () => {
    const role = currentUser?.role
    const actions = []
    if (role === 'fabric_supervisor') {
      actions.push({ value: 'verify_pass', label: '核验通过' })
      actions.push({ value: 'verify_fail', label: '核验失败' })
      actions.push({ value: 'supplement', label: '退回补正' })
      actions.push({ value: 'start_cutting_process', label: '启动裁剪领用流程' })
    }
    if (role === 'order_follower') {
      actions.push({ value: 'follower_confirm_pass', label: '跟单确认通过' })
      actions.push({ value: 'follower_confirm_fail', label: '跟单退回' })
    }
    if (role === 'pattern_supervisor') {
      actions.push({ value: 'pattern_confirm_pass', label: '版房确认通过' })
      actions.push({ value: 'pattern_confirm_fail', label: '版房退回' })
    }
    if (role === 'factory_reviewer') {
      actions.push({ value: 'verify_pass', label: '核验通过' })
      actions.push({ value: 'final_review_pass', label: '复核通过' })
      actions.push({ value: 'final_review_fail', label: '复核失败' })
      actions.push({ value: 'final_archive', label: '厂长复核归档' })
      actions.push({ value: 'archive', label: '归档' })
    }
    return actions
  }

  const totalPages = Math.ceil(total / pageSize)

  const getStatCards = () => {
    const role = currentUser?.role
    const cards = [
      { key: 'total', label: '全部采购单', value: stats.total || 0, className: '' }
    ]

    if (role === 'fabric_registrar') {
      cards.push({ key: 'pending_verification', label: '待核验', value: stats.pending_verification || 0, className: '' })
      cards.push({ key: 'supplement_required', label: '待补正', value: stats.supplement_required || 0, className: 'warning' })
      cards.push({ key: 'pending_cutting_receipt', label: '待裁剪补录', value: stats.pending_cutting_receipt || 0, className: '' })
      cards.push({ key: 'verification_failed', label: '核验失败', value: stats.verification_failed || 0, className: 'danger' })
    } else if (role === 'fabric_supervisor') {
      cards.push({ key: 'pending_verification', label: '待核验', value: stats.pending_verification || 0, className: '' })
      cards.push({ key: 'verification_failed', label: '核验失败', value: stats.verification_failed || 0, className: 'danger' })
      cards.push({ key: 'supplement_required', label: '待补正', value: stats.supplement_required || 0, className: 'warning' })
    } else if (role === 'order_follower') {
      cards.push({ key: 'pending_follower_confirm', label: '待跟单确认', value: stats.pending_follower_confirm || 0, className: '' })
    } else if (role === 'pattern_supervisor') {
      cards.push({ key: 'pending_pattern_confirm', label: '待版房确认', value: stats.pending_pattern_confirm || 0, className: '' })
    } else if (role === 'factory_reviewer') {
      cards.push({ key: 'pending_verification', label: '待核验', value: stats.pending_verification || 0, className: '' })
      cards.push({ key: 'verification_failed', label: '核验失败', value: stats.verification_failed || 0, className: 'danger' })
      cards.push({ key: 'pending_final_archive', label: '待厂长归档', value: stats.pending_final_archive || 0, className: 'warning' })
      cards.push({ key: 'verification_completed', label: '核验完成', value: stats.verification_completed || 0, className: 'success' })
      cards.push({ key: 'archived', label: '已归档', value: stats.archived || 0, className: 'success' })
    }

    cards.push({ key: 'approaching', label: '临期', value: stats.approaching || 0, className: 'warning' })
    cards.push({ key: 'overdue', label: '逾期', value: stats.overdue || 0, className: 'danger' })

    return cards
  }

  const getStatusFilterOptions = () => {
    const role = currentUser?.role
    const options = [{ value: '', label: '全部' }]

    const allStatuses = [
      { value: 'pending_verification', label: '待核验' },
      { value: 'verification_failed', label: '核验失败' },
      { value: 'verification_completed', label: '核验完成' },
      { value: 'supplement_required', label: '待补正' },
      { value: 'pending_cutting_receipt', label: '待裁剪领用补录' },
      { value: 'pending_follower_confirm', label: '待跟单员确认' },
      { value: 'pending_pattern_confirm', label: '待版房主管确认' },
      { value: 'pending_final_archive', label: '待厂长复核归档' },
      { value: 'archived', label: '已归档' }
    ]

    if (role === 'fabric_registrar') {
      options.push(...allStatuses.filter(s => 
        ['pending_verification', 'verification_failed', 'supplement_required', 'pending_cutting_receipt', 'pending_follower_confirm', 'pending_pattern_confirm'].includes(s.value)
      ))
    } else if (role === 'fabric_supervisor') {
      options.push(...allStatuses.filter(s => 
        ['pending_verification', 'verification_failed', 'supplement_required', 'pending_cutting_receipt'].includes(s.value)
      ))
    } else if (role === 'order_follower') {
      options.push(...allStatuses.filter(s => 
        ['pending_follower_confirm', 'pending_cutting_receipt'].includes(s.value)
      ))
    } else if (role === 'pattern_supervisor') {
      options.push(...allStatuses.filter(s => 
        ['pending_pattern_confirm', 'pending_follower_confirm'].includes(s.value)
      ))
    } else if (role === 'factory_reviewer') {
      options.push(...allStatuses)
    } else {
      options.push(...allStatuses)
    }

    return options
  }

  const statCards = getStatCards()
  const statusOptions = getStatusFilterOptions()

  return (
    <div>
      <div className="statistics-cards">
        {statCards.map(card => (
          <div key={card.key} className={`stat-card ${card.className}`}>
            <div className="label">{card.label}</div>
            <div className="value">{card.value}</div>
          </div>
        ))}
      </div>

      <div className="filter-bar">
        <div className="filter-item">
          <label>状态：</label>
          <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }}>
            {statusOptions.map(opt => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>
        <div className="filter-item">
          <label>预警：</label>
          <select value={warningLevel} onChange={(e) => { setWarningLevel(e.target.value); setPage(1) }}>
            <option value="">全部</option>
            <option value="normal">正常</option>
            <option value="approaching">临期</option>
            <option value="overdue">逾期</option>
          </select>
        </div>
        <div className="filter-item">
          <label>搜索：</label>
          <input
            type="text"
            placeholder="采购单号/面料名称/供应商"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') setPage(1) }}
          />
        </div>
        <button className="btn btn-primary" onClick={() => setPage(1)}>查询</button>
        {canCreate && (
          <button className="btn btn-success" onClick={() => setShowCreateModal(true)}>
            新建采购单
          </button>
        )}
        {canBatchProcess && (
          <button className="btn btn-warning" onClick={() => {
            setShowBatchModal(true)
            setBatchResult(null)
            setBatchOpinion('')
            setBatchAction('')
          }}>
            批量处理 ({selectedIds.size})
          </button>
        )}
      </div>

      {error && <div className="error-message">{error}</div>}

      <div className="order-table">
        <table>
          <thead>
            <tr>
              {canBatchProcess && (
                <th className="checkbox-cell">
                  <input
                    type="checkbox"
                    checked={selectedIds.size === orders.length && orders.length > 0}
                    onChange={(e) => handleSelectAll(e.target.checked)}
                  />
                </th>
              )}
              <th>采购单号</th>
              <th>面料名称</th>
              <th>数量</th>
              <th>供应商</th>
              <th>状态</th>
              <th>责任岗位</th>
              <th>当前处理人</th>
              <th>预警</th>
              <th>创建时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {orders.map(order => (
              <tr key={order.id} className={order.warning_level === 'overdue' ? 'row-overdue' : ''}>
                {canBatchProcess && (
                  <td className="checkbox-cell">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(order.id)}
                      onChange={(e) => handleSelectOne(order.id, e.target.checked)}
                    />
                  </td>
                )}
                <td>{order.order_no}</td>
                <td>{order.fabric_name}</td>
                <td>{order.quantity}{order.unit}</td>
                <td>{order.supplier || '-'}</td>
                <td>
                  <span className={`status-badge status-${order.status}`}>
                    {statusLabels[order.status]}
                  </span>
                </td>
                <td>
                  <span className="post-badge">
                    {order.responsible_post ? roleLabels[order.responsible_post] : '-'}
                  </span>
                </td>
                <td>
                  {order.warning_level === 'overdue' ? (
                    <span className="overdue-handler" title="逾期责任人">
                      {order.current_handler_name || order.current_handler || '-'}
                    </span>
                  ) : (
                    <span>{order.current_handler_name || order.current_handler || '-'}</span>
                  )}
                </td>
                <td>
                  <span className={`warning-badge warning-${order.warning_level}`}>
                    {warningLabels[order.warning_level]}
                  </span>
                </td>
                <td>{new Date(order.created_at).toLocaleDateString('zh-CN')}</td>
                <td>
                  <button className="btn btn-sm btn-primary" onClick={() => navigate(`/orders/${order.id}`)}>
                    详情
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {orders.length === 0 && (
          <div className="empty-state">暂无数据</div>
        )}
      </div>

      <div className="pagination">
        <button disabled={page <= 1} onClick={() => setPage(p => p - 1)}>上一页</button>
        {Array.from({ length: totalPages }, (_, i) => i + 1).slice(0, 5).map(p => (
          <button
            key={p}
            className={page === p ? 'active' : ''}
            onClick={() => setPage(p)}
          >
            {p}
          </button>
        ))}
        <button disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>下一页</button>
        <span style={{ marginLeft: '12px', color: '#666' }}>共 {total} 条</span>
      </div>

      {showCreateModal && (
        <div className="modal-overlay" onClick={() => setShowCreateModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>新建面料采购单</h3>
              <button className="modal-close" onClick={() => setShowCreateModal(false)}>×</button>
            </div>
            <div className="modal-body">
              {error && <div className="error-message">{error}</div>}
              <div className="form-group">
                <label>采购单号 *</label>
                <input
                  type="text"
                  value={formData.order_no}
                  onChange={(e) => setFormData({ ...formData, order_no: e.target.value })}
                  placeholder="如：FP202606001"
                />
              </div>
              <div className="form-group">
                <label>面料名称 *</label>
                <input
                  type="text"
                  value={formData.fabric_name}
                  onChange={(e) => setFormData({ ...formData, fabric_name: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>面料类型</label>
                <input
                  type="text"
                  value={formData.fabric_type}
                  onChange={(e) => setFormData({ ...formData, fabric_type: e.target.value })}
                  placeholder="如：梭织/针织"
                />
              </div>
              <div className="form-group">
                <label>数量 *</label>
                <input
                  type="number"
                  value={formData.quantity}
                  onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>供应商</label>
                <input
                  type="text"
                  value={formData.supplier}
                  onChange={(e) => setFormData({ ...formData, supplier: e.target.value })}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setShowCreateModal(false)}>取消</button>
              <button className="btn btn-primary" onClick={handleCreate}>创建</button>
            </div>
          </div>
        </div>
      )}

      {showBatchModal && (
        <div className="modal-overlay" onClick={() => setShowBatchModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>批量处理 ({selectedIds.size} 条)</h3>
              <button className="modal-close" onClick={() => setShowBatchModal(false)}>×</button>
            </div>
            <div className="modal-body">
              {error && <div className="error-message">{error}</div>}
              {batchResult && (
                <div className="batch-result">
                  <div style={{ marginBottom: '12px', fontWeight: '500' }}>
                    处理结果：成功 {batchResult.success_count} 条，失败 {batchResult.failed_count} 条
                  </div>
                  {batchResult.results.map(r => (
                    <div key={r.id} className={`batch-result-item ${r.success ? 'success' : 'failed'}`}>
                      <div>
                        <strong>采购单 {r.order_no || r.id}</strong>：{r.success ? '成功' : '失败'}
                      </div>
                      {!r.success && (
                        <div style={{ fontSize: '12px', color: '#999', marginTop: '4px' }}>
                          原因：{r.message}
                        </div>
                      )}
                      {r.success && r.current_handler && (
                        <div style={{ fontSize: '12px', color: '#666', marginTop: '4px' }}>
                          当前处理人：{r.current_handler_name || r.current_handler}
                          （{roleLabels[r.responsible_post] || r.responsible_post || '未知岗位'}）
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {!batchResult && (
                <>
                  <div className="form-group">
                    <label>操作类型 *</label>
                    <select value={batchAction} onChange={(e) => setBatchAction(e.target.value)}>
                      <option value="">请选择</option>
                      {getBatchActions().map(action => (
                        <option key={action.value} value={action.value}>{action.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label>处理意见</label>
                    <textarea
                      value={batchOpinion}
                      onChange={(e) => setBatchOpinion(e.target.value)}
                      placeholder="请输入处理意见..."
                    />
                  </div>
                </>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => {
                setShowBatchModal(false)
                setBatchResult(null)
              }}>
                {batchResult ? '关闭' : '取消'}
              </button>
              {!batchResult && (
                <button
                  className="btn btn-primary"
                  onClick={handleBatchProcess}
                  disabled={loading || !batchAction}
                >
                  {loading ? '处理中...' : '确认批量处理'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
