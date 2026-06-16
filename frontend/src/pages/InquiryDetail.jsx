import { useState, useEffect } from 'preact/hooks'
import { api } from '../services/api.js'
import { useAuth } from '../context/AuthContext.jsx'
import { route, Link } from 'preact-router'
import OrderHistory from '../components/OrderHistory.jsx'
import ExceptionList from '../components/ExceptionList.jsx'

export default function InquiryDetail({ id }) {
  const { user } = useAuth()
  const [order, setOrder] = useState(null)
  const [history, setHistory] = useState([])
  const [exceptions, setExceptions] = useState([])
  const [loading, setLoading] = useState(true)
  const [forbidden, setForbidden] = useState(false)
  const [forbiddenMsg, setForbiddenMsg] = useState('')
  const [activeTab, setActiveTab] = useState('info')
  const [showActionModal, setShowActionModal] = useState(false)
  const [currentAction, setCurrentAction] = useState('')
  const [formData, setFormData] = useState({
    supplier_name: '',
    product_name: '',
    quantity: '',
    unit_price: '',
    contact_person: '',
    contact_phone: '',
    remark: '',
    evidence_files: '',
    reason: '',
    passed: true,
  })
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    loadOrder()
  }, [id])

  const loadOrder = async () => {
    setLoading(true)
    setForbidden(false)
    const orderRes = await api.getInquiryOrder(id)

    if (orderRes.http_status === 403 || orderRes.code === -1 && orderRes.message?.includes('无权限')) {
      setForbidden(true)
      setForbiddenMsg(orderRes.message || '您无权限查看此询价单')
      setLoading(false)
      return
    }

    const [historyRes, excRes] = await Promise.all([
      api.getOrderHistory(id),
      api.getOrderExceptions(id),
    ])

    if (orderRes.code === 0) {
      setOrder(orderRes.data)
      setFormData(prev => ({
        ...prev,
        supplier_name: orderRes.data.supplier_name,
        product_name: orderRes.data.product_name,
        quantity: orderRes.data.quantity,
        unit_price: orderRes.data.unit_price,
        contact_person: orderRes.data.contact_person || '',
        contact_phone: orderRes.data.contact_phone || '',
        remark: orderRes.data.remark || '',
        evidence_files: orderRes.data.evidence_files || '',
      }))
    }
    if (historyRes.code === 0 && historyRes.http_status !== 403) {
      setHistory(historyRes.data)
    }
    if (excRes.code === 0 && excRes.http_status !== 403) {
      setExceptions(excRes.data)
    }
    setLoading(false)
  }

  const actions = order?.allowed_actions || []
  const canCorrect = actions.includes('correct')
  const canHandle = actions.includes('handle')
  const canReviewPass = actions.includes('review_pass')
  const canReviewReject = actions.includes('review_reject')
  const canReturn = actions.includes('return')
  const isReturned = order?.status === 'returned'

  const getStatusBadgeClass = (status) => {
    switch (status) {
      case 'pending_review': return 'status-pending'
      case 'correction': return 'status-correction'
      case 'handling': return 'status-handling'
      case 'review': return 'status-review'
      case 'archived': return 'status-archived'
      case 'returned': return 'status-returned'
      default: return ''
    }
  }

  const handleAction = (action) => {
    setCurrentAction(action)
    setShowActionModal(true)
    setFormData(prev => ({
      ...prev,
      remark: '',
      reason: '',
      evidence_files: order?.evidence_files || '',
    }))
  }

  const handleSubmit = async () => {
    setSubmitting(true)
    let res

    try {
      switch (currentAction) {
        case 'correct':
          res = await api.correctInquiryOrder(id, {
            supplier_name: formData.supplier_name,
            product_name: formData.product_name,
            quantity: Number(formData.quantity),
            unit_price: Number(formData.unit_price),
            contact_person: formData.contact_person || null,
            contact_phone: formData.contact_phone || null,
            remark: formData.remark || null,
            evidence_files: formData.evidence_files || null,
            version: order.version,
          })
          break
        case 'handle':
          res = await api.handleInquiryOrder(id, {
            remark: formData.remark || null,
            evidence_files: formData.evidence_files || null,
            version: order.version,
          })
          break
        case 'review_pass':
        case 'review_reject':
          res = await api.reviewInquiryOrder(id, {
            passed: currentAction === 'review_pass',
            remark: formData.remark || null,
            evidence_files: formData.evidence_files || null,
            version: order.version,
          })
          break
        case 'return':
          res = await api.returnInquiryOrder(id, {
            reason: formData.reason,
            version: order.version,
          })
          break
      }

      if (res.code === 0) {
        alert('操作成功')
        setShowActionModal(false)
        loadOrder()
      } else {
        alert(`操作失败: ${res.message}`)
      }
    } catch (e) {
      alert('操作异常')
    }

    setSubmitting(false)
  }

  const getActionTitle = () => {
    switch (currentAction) {
      case 'correct': return '补正询价单'
      case 'handle': return '办理询价单'
      case 'review_pass': return '复核通过'
      case 'review_reject': return '复核退回'
      case 'return': return '退回补正'
      default: return '操作'
    }
  }

  const formatDate = (dateStr) => {
    if (!dateStr) return '-'
    const d = new Date(dateStr)
    return d.toLocaleDateString('zh-CN') + ' ' + d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
  }

  const tabs = [
    { key: 'info', label: '基本信息' },
    { key: 'history', label: `状态历史 (${history.length})` },
    { key: 'exceptions', label: `异常记录 (${exceptions.filter(e => !e.resolved).length})` },
  ]

  return (
    <div className="inquiry-detail">
      {loading && (
        <div className="loading-state">
          <div className="loading-spinner"></div>
          <p>加载中...</p>
        </div>
      )}

      {!loading && forbidden && (
        <div className="forbidden-state">
          <div className="forbidden-icon">🔒</div>
          <h3>无权限访问</h3>
          <p className="forbidden-msg">{forbiddenMsg}</p>
          <p className="forbidden-hint">该询价单不在您的责任链处理范围内，请联系相关角色或返回列表</p>
          <Link href="/inquiry-orders" className="btn btn-primary">
            返回询价单列表
          </Link>
        </div>
      )}

      {!loading && !forbidden && order && (
        <>
          {isReturned && canCorrect && (
        <div className="returned-alert">
          <div className="alert-content">
            <span className="alert-icon">⚠️</span>
            <span className="alert-text">
              该询价单已被退回，请根据退回原因进行补正后重新提交
            </span>
          </div>
          <button className="btn btn-danger" onClick={() => handleAction('correct')}>
            立即补正
          </button>
        </div>
      )}

      <div className="detail-header">
        <div>
          <Link href="/inquiry-orders" className="back-link">← 返回列表</Link>
          <h2 className="detail-title">{order.order_no}</h2>
          <div className="detail-meta">
            <span className={`status-badge ${getStatusBadgeClass(order.status)}`}>
              {order.status_name}
            </span>
            <span className="role-tag">当前处理：{order.current_role_name}</span>
            {order.is_overdue && <span className="tag-overdue">已逾期</span>}
            {order.is_expiring && !order.is_overdue && <span className="tag-expiring">临期</span>}
          </div>
        </div>
        <div className="action-buttons">
          {canCorrect && (
            <button className="btn btn-primary" onClick={() => handleAction('correct')}>
              补正并提交
            </button>
          )}
          {canHandle && (
            <button className="btn btn-primary" onClick={() => handleAction('handle')}>
              办理通过
            </button>
          )}
          {canReviewPass && (
            <button className="btn btn-primary" onClick={() => handleAction('review_pass')}>
              复核通过
            </button>
          )}
          {canReviewReject && (
            <button className="btn btn-warning" onClick={() => handleAction('review_reject')}>
              复核退回
            </button>
          )}
          {canReturn && (
            <button className="btn btn-danger" onClick={() => handleAction('return')}>
              退回补正
            </button>
          )}
        </div>
      </div>

      <div className="tabs">
        {tabs.map(tab => (
          <button
            key={tab.key}
            className={`tab-item ${activeTab === tab.key ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'info' && (
        <div className="info-section">
          <div className="info-card">
            <div className="card-title">基本信息</div>
            <div className="info-grid">
              <div className="info-item">
                <span className="info-label">询价单号</span>
                <span className="info-value">{order.order_no}</span>
              </div>
              <div className="info-item">
                <span className="info-label">供应商</span>
                <span className="info-value">{order.supplier_name}</span>
              </div>
              <div className="info-item">
                <span className="info-label">商品名称</span>
                <span className="info-value">{order.product_name}</span>
              </div>
              <div className="info-item">
                <span className="info-label">数量</span>
                <span className="info-value">{order.quantity}</span>
              </div>
              <div className="info-item">
                <span className="info-label">单价(元)</span>
                <span className="info-value">{order.unit_price.toFixed(2)}</span>
              </div>
              <div className="info-item">
                <span className="info-label">总金额(元)</span>
                <span className="info-value amount">{order.total_amount.toFixed(2)}</span>
              </div>
              <div className="info-item">
                <span className="info-label">联系人</span>
                <span className="info-value">{order.contact_person || '-'}</span>
              </div>
              <div className="info-item">
                <span className="info-label">联系电话</span>
                <span className="info-value">{order.contact_phone || '-'}</span>
              </div>
              <div className="info-item">
                <span className="info-label">截止时间</span>
                <span className={`info-value ${order.is_overdue ? 'text-danger' : order.is_expiring ? 'text-warning' : ''}`}>
                  {formatDate(order.deadline)}
                </span>
              </div>
              <div className="info-item">
                <span className="info-label">创建人</span>
                <span className="info-value">{order.created_by_name || '-'}</span>
              </div>
              <div className="info-item">
                <span className="info-label">办理人</span>
                <span className="info-value">{order.handled_by_name || '-'}</span>
              </div>
              <div className="info-item">
                <span className="info-label">复核人</span>
                <span className="info-value">{order.reviewed_by_name || '-'}</span>
              </div>
            </div>
          </div>

          <div className="info-card">
            <div className="card-title">备注信息</div>
            <div className="remark-content">{order.remark || '暂无备注'}</div>
          </div>

          {order.return_reason && (
            <div className="info-card card-danger">
              <div className="card-title">退回原因</div>
              <div className="remark-content">{order.return_reason}</div>
            </div>
          )}

          {order.correction_remark && (
            <div className="info-card card-warning">
              <div className="card-title">补正说明</div>
              <div className="remark-content">{order.correction_remark}</div>
            </div>
          )}

          {order.evidence_files && (
            <div className="info-card">
              <div className="card-title">证据材料</div>
              <div className="remark-content">{order.evidence_files}</div>
            </div>
          )}

          {exceptions.filter(e => !e.resolved).length > 0 && (
            <div className="info-card card-danger">
              <div className="card-title">未解决异常</div>
              <ExceptionList exceptions={exceptions.filter(e => !e.resolved)} compact />
            </div>
          )}
        </div>
      )}

      {activeTab === 'history' && (
        <div className="info-card">
          <div className="card-title">状态历史轨迹</div>
          <OrderHistory history={history} />
        </div>
      )}

      {activeTab === 'exceptions' && (
        <div className="info-card">
          <div className="card-title">异常记录</div>
          <ExceptionList exceptions={exceptions} />
        </div>
      )}

      {showActionModal && (
        <div className="modal-overlay" onClick={() => setShowActionModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{getActionTitle()}</h3>
              <button className="modal-close" onClick={() => setShowActionModal(false)}>×</button>
            </div>
            <div className="modal-body">
              {currentAction === 'correct' && (
                <div className="form-grid">
                  <div className="form-item">
                    <label>供应商 <span className="required">*</span></label>
                    <input
                      type="text"
                      value={formData.supplier_name}
                      onInput={(e) => setFormData({ ...formData, supplier_name: e.target.value })}
                    />
                  </div>
                  <div className="form-item">
                    <label>商品名称 <span className="required">*</span></label>
                    <input
                      type="text"
                      value={formData.product_name}
                      onInput={(e) => setFormData({ ...formData, product_name: e.target.value })}
                    />
                  </div>
                  <div className="form-item">
                    <label>数量 <span className="required">*</span></label>
                    <input
                      type="number"
                      value={formData.quantity}
                      onInput={(e) => setFormData({ ...formData, quantity: e.target.value })}
                    />
                  </div>
                  <div className="form-item">
                    <label>单价(元) <span className="required">*</span></label>
                    <input
                      type="number"
                      step="0.01"
                      value={formData.unit_price}
                      onInput={(e) => setFormData({ ...formData, unit_price: e.target.value })}
                    />
                  </div>
                  <div className="form-item">
                    <label>联系人</label>
                    <input
                      type="text"
                      value={formData.contact_person}
                      onInput={(e) => setFormData({ ...formData, contact_person: e.target.value })}
                    />
                  </div>
                  <div className="form-item">
                    <label>联系电话</label>
                    <input
                      type="text"
                      value={formData.contact_phone}
                      onInput={(e) => setFormData({ ...formData, contact_phone: e.target.value })}
                    />
                  </div>
                  <div className="form-item full-width">
                    <label>备注</label>
                    <textarea
                      rows={3}
                      value={formData.remark}
                      onInput={(e) => setFormData({ ...formData, remark: e.target.value })}
                    />
                  </div>
                  <div className="form-item full-width">
                    <label>证据材料</label>
                    <textarea
                      rows={2}
                      placeholder="请输入证据文件说明或链接"
                      value={formData.evidence_files}
                      onInput={(e) => setFormData({ ...formData, evidence_files: e.target.value })}
                    />
                  </div>
                </div>
              )}

              {(currentAction === 'handle' || currentAction === 'review_pass' || currentAction === 'review_reject') && (
                <div className="form-grid">
                  <div className="form-item full-width">
                    <label>备注</label>
                    <textarea
                      rows={3}
                      value={formData.remark}
                      onInput={(e) => setFormData({ ...formData, remark: e.target.value })}
                    />
                  </div>
                  <div className="form-item full-width">
                    <label>证据材料</label>
                    <textarea
                      rows={2}
                      placeholder="请输入证据文件说明或链接"
                      value={formData.evidence_files}
                      onInput={(e) => setFormData({ ...formData, evidence_files: e.target.value })}
                    />
                  </div>
                </div>
              )}

              {currentAction === 'return' && (
                <div className="form-grid">
                  <div className="form-item full-width">
                    <label>退回原因 <span className="required">*</span></label>
                    <textarea
                      rows={4}
                      placeholder="请输入退回原因"
                      value={formData.reason}
                      onInput={(e) => setFormData({ ...formData, reason: e.target.value })}
                    />
                  </div>
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setShowActionModal(false)}>取消</button>
              <button
                className="btn btn-primary"
                onClick={handleSubmit}
                disabled={submitting || (currentAction === 'return' && !formData.reason)}
              >
                {submitting ? '提交中...' : '确认提交'}
              </button>
            </div>
          </div>
        </div>
      )}

        </>
      )}

      <style jsx>{`
        .inquiry-detail {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }
        .loading-state {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 80px 20px;
          color: #6b7280;
        }
        .loading-spinner {
          width: 40px;
          height: 40px;
          border: 3px solid #e5e7eb;
          border-top-color: #1890ff;
          border-radius: 50%;
          animation: spin 0.8s linear infinite;
          margin-bottom: 16px;
        }
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
        .forbidden-state {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 80px 20px;
          text-align: center;
        }
        .forbidden-icon {
          font-size: 64px;
          margin-bottom: 16px;
        }
        .forbidden-state h3 {
          font-size: 20px;
          color: #1f2937;
          margin-bottom: 8px;
        }
        .forbidden-msg {
          font-size: 14px;
          color: #ef4444;
          margin-bottom: 8px;
          font-weight: 500;
        }
        .forbidden-hint {
          font-size: 13px;
          color: #6b7280;
          margin-bottom: 24px;
        }
        .returned-alert {
          background: linear-gradient(135deg, #fff1f0 0%, #ffccc7 100%);
          border: 1px solid #ffa39e;
          border-radius: 10px;
          padding: 16px 20px;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .alert-content {
          display: flex;
          align-items: center;
          gap: 12px;
        }
        .alert-icon {
          font-size: 22px;
        }
        .alert-text {
          font-size: 14px;
          color: #cf1322;
          font-weight: 500;
        }
        .btn-danger {
          background: #ff4d4f;
          color: #fff;
          border-color: #ff4d4f;
        }
        .btn-danger:hover {
          background: #ff7875;
          color: #fff;
          border-color: #ff7875;
        }
        .detail-header {
          background: #fff;
          padding: 20px 24px;
          border-radius: 10px;
          border: 1px solid #e5e7eb;
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
        }
        .back-link {
          display: inline-block;
          margin-bottom: 10px;
          color: #6b7280;
          font-size: 13px;
        }
        .back-link:hover {
          color: #1890ff;
        }
        .detail-title {
          font-size: 20px;
          font-weight: 600;
          margin-bottom: 8px;
        }
        .detail-meta {
          display: flex;
          gap: 10px;
          align-items: center;
        }
        .status-badge {
          padding: 4px 12px;
          border-radius: 10px;
          font-size: 12px;
          font-weight: 500;
        }
        .status-pending { background: #e6f7ff; color: #1890ff; }
        .status-correction { background: #fff7e6; color: #fa8c16; }
        .status-handling { background: #f6ffed; color: #52c41a; }
        .status-review { background: #e6f4ff; color: #1677ff; }
        .status-archived { background: #f0f0f0; color: #595959; }
        .status-returned { background: #fff1f0; color: #f5222d; }
        .role-tag {
          font-size: 12px;
          color: #6b7280;
        }
        .tag-overdue {
          padding: 3px 8px;
          background: #fff1f0;
          color: #f5222d;
          border-radius: 4px;
          font-size: 11px;
        }
        .tag-expiring {
          padding: 3px 8px;
          background: #fffbe6;
          color: #fa8c16;
          border-radius: 4px;
          font-size: 11px;
        }
        .action-buttons {
          display: flex;
          gap: 10px;
        }
        .btn {
          padding: 8px 18px;
          border: 1px solid #d1d5db;
          background: #fff;
          border-radius: 6px;
          font-size: 13px;
          cursor: pointer;
          transition: all 0.2s;
        }
        .btn:hover {
          border-color: #1890ff;
          color: #1890ff;
        }
        .btn-primary {
          background: #1890ff;
          color: #fff;
          border-color: #1890ff;
        }
        .btn-primary:hover {
          background: #40a9ff;
          color: #fff;
        }
        .btn-warning {
          background: #faad14;
          color: #fff;
          border-color: #faad14;
        }
        .btn-warning:hover {
          background: #ffc53d;
          color: #fff;
        }
        .btn-danger {
          background: #ff4d4f;
          color: #fff;
          border-color: #ff4d4f;
        }
        .btn-danger:hover {
          background: #ff7875;
          color: #fff;
        }
        .btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .tabs {
          background: #fff;
          border: 1px solid #e5e7eb;
          border-radius: 10px;
          display: flex;
          overflow: hidden;
        }
        .tab-item {
          padding: 14px 24px;
          border: none;
          background: #fff;
          font-size: 14px;
          cursor: pointer;
          border-bottom: 2px solid transparent;
          transition: all 0.2s;
        }
        .tab-item:hover {
          color: #1890ff;
        }
        .tab-item.active {
          color: #1890ff;
          border-bottom-color: #1890ff;
          background: #f0f7ff;
        }

        .info-section {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }
        .info-card {
          background: #fff;
          border: 1px solid #e5e7eb;
          border-radius: 10px;
          padding: 20px 24px;
        }
        .card-danger {
          border-color: #ffccc7;
          background: #fff1f0;
        }
        .card-warning {
          border-color: #ffd591;
          background: #fff7e6;
        }
        .card-title {
          font-size: 15px;
          font-weight: 600;
          margin-bottom: 16px;
          padding-bottom: 10px;
          border-bottom: 1px solid #f0f0f0;
        }
        .info-grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 16px;
        }
        .info-item {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .info-label {
          font-size: 12px;
          color: #9ca3af;
        }
        .info-value {
          font-size: 14px;
          color: #1f2937;
        }
        .info-value.amount {
          font-size: 18px;
          font-weight: 600;
          color: #f5222d;
        }
        .text-danger { color: #f5222d; font-weight: 500; }
        .text-warning { color: #fa8c16; font-weight: 500; }
        .remark-content {
          font-size: 13px;
          color: #4b5563;
          line-height: 1.6;
        }

        .modal-overlay {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(0,0,0,0.5);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 1000;
        }
        .modal {
          background: #fff;
          border-radius: 10px;
          width: 100%;
          max-width: 600px;
          max-height: 85vh;
          display: flex;
          flex-direction: column;
        }
        .modal-header {
          padding: 16px 20px;
          border-bottom: 1px solid #e5e7eb;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .modal-header h3 {
          font-size: 16px;
          font-weight: 600;
        }
        .modal-close {
          background: none;
          border: none;
          font-size: 24px;
          cursor: pointer;
          color: #9ca3af;
          line-height: 1;
        }
        .modal-close:hover {
          color: #1f2937;
        }
        .modal-body {
          padding: 20px;
          overflow-y: auto;
          flex: 1;
        }
        .modal-footer {
          padding: 16px 20px;
          border-top: 1px solid #e5e7eb;
          display: flex;
          justify-content: flex-end;
          gap: 10px;
        }
        .form-grid {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 16px;
        }
        .form-item.full-width {
          grid-column: 1 / -1;
        }
        .form-item label {
          display: block;
          margin-bottom: 6px;
          font-size: 13px;
          color: #374151;
          font-weight: 500;
        }
        .form-item input,
        .form-item textarea {
          width: 100%;
          padding: 8px 10px;
          border: 1px solid #d1d5db;
          border-radius: 6px;
          font-size: 13px;
          font-family: inherit;
          outline: none;
        }
        .form-item input:focus,
        .form-item textarea:focus {
          border-color: #1890ff;
        }
        .required {
          color: #f5222d;
        }
      `}</style>
    </div>
  )
}
