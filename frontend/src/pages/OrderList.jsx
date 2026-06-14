import { useState, useEffect } from 'preact/hooks'
import { useNavigate } from 'react-router-dom'
import { listOrders, getStatistics, createOrder, batchProcess } from '../api.js'

const statusLabels = {
  pending_verification: '待核验',
  verification_failed: '核验失败',
  verification_completed: '核验完成',
  supplement_required: '待补正'
}

const warningLabels = {
  normal: '正常',
  approaching: '临期',
  overdue: '逾期'
}

const roleLabels = {
  fabric_registrar: '面料采购登记员',
  fabric_supervisor: '面料采购审核主管',
  factory_reviewer: '服装加工厂复核负责人'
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

  const canBatchProcess = currentUser && currentUser.role !== 'fabric_registrar' && selectedIds.size > 0
  const canCreate = currentUser && currentUser.role === 'fabric_registrar'

  const totalPages = Math.ceil(total / pageSize)

  return (
    <div>
      <div className="statistics-cards">
        <div className="stat-card">
          <div className="label">全部采购单</div>
          <div className="value">{stats.total || 0}</div>
        </div>
        <div className="stat-card">
          <div className="label">待核验</div>
          <div className="value">{stats.pending_verification || 0}</div>
        </div>
        <div className="stat-card danger">
          <div className="label">核验失败</div>
          <div className="value">{stats.verification_failed || 0}</div>
        </div>
        <div className="stat-card success">
          <div className="label">核验完成</div>
          <div className="value">{stats.verification_completed || 0}</div>
        </div>
        <div className="stat-card warning">
          <div className="label">待补正</div>
          <div className="value">{stats.supplement_required || 0}</div>
        </div>
        <div className="stat-card">
          <div className="label">临期</div>
          <div className="value warning">{stats.approaching || 0}</div>
        </div>
        <div className="stat-card danger">
          <div className="label">逾期</div>
          <div className="value">{stats.overdue || 0}</div>
        </div>
      </div>

      <div className="filter-bar">
        <div className="filter-item">
          <label>状态：</label>
          <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }}>
            <option value="">全部</option>
            <option value="pending_verification">待核验</option>
            <option value="verification_failed">核验失败</option>
            <option value="verification_completed">核验完成</option>
            <option value="supplement_required">待补正</option>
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
              <th>面料类型</th>
              <th>数量</th>
              <th>供应商</th>
              <th>状态</th>
              <th>预警</th>
              <th>创建时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {orders.map(order => (
              <tr key={order.id}>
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
                <td>{order.fabric_type || '-'}</td>
                <td>{order.quantity}{order.unit}</td>
                <td>{order.supplier || '-'}</td>
                <td>
                  <span className={`status-badge status-${order.status}`}>
                    {statusLabels[order.status]}
                  </span>
                </td>
                <td>
                  <span className={`warning-badge warning-${order.warning_level}`}>
                    {warningLabels[order.warning_level]}
                  </span>
                </td>
                <td>{new Date(order.created_at).toLocaleString('zh-CN')}</td>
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
                      采购单ID {r.id}：{r.success ? '成功' : '失败 - ' + r.message}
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
                      {currentUser?.role === 'fabric_supervisor' && (
                        <>
                          <option value="verify_pass">核验通过</option>
                          <option value="verify_fail">核验失败</option>
                          <option value="supplement">退回补正</option>
                        </>
                      )}
                      {currentUser?.role === 'factory_reviewer' && (
                        <>
                          <option value="verify_pass">核验通过</option>
                          <option value="final_review_pass">复核通过</option>
                          <option value="final_review_fail">复核失败</option>
                        </>
                      )}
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
