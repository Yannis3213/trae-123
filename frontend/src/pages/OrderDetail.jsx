import { useState, useEffect } from 'preact/hooks'
import { useParams, useNavigate } from 'react-router-dom'
import { getOrder, updateOrderStatus, supplementOrder } from '../api.js'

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

const moduleLabels = {
  fabric_purchase: '面辅料采购',
  arrival_inspection: '到料检验',
  registration: '面料采购单登记'
}

export default function OrderDetail({ currentUser }) {
  const { id } = useParams()
  const navigate = useNavigate()
  const [order, setOrder] = useState(null)
  const [activeTab, setActiveTab] = useState('info')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [showActionModal, setShowActionModal] = useState(false)
  const [currentAction, setCurrentAction] = useState('')
  const [actionOpinion, setActionOpinion] = useState('')
  const [actionRemark, setActionRemark] = useState('')
  const [showSupplementModal, setShowSupplementModal] = useState(false)
  const [supplementModule, setSupplementModule] = useState('')
  const [supplementData, setSupplementData] = useState('')
  const [supplementOpinion, setSupplementOpinion] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (currentUser) {
      loadOrder()
    }
  }, [currentUser, id])

  const loadOrder = async () => {
    try {
      const data = await getOrder(id)
      setOrder(data)
    } catch (e) {
      setError(e.message)
    }
  }

  const handleActionClick = (action) => {
    setCurrentAction(action)
    setActionOpinion('')
    setActionRemark('')
    setError('')
    setShowActionModal(true)
  }

  const handleActionSubmit = async () => {
    setError('')
    setLoading(true)
    try {
      const result = await updateOrderStatus(id, {
        action: currentAction,
        opinion: actionOpinion,
        remark: actionRemark,
        version: order.version
      })
      setOrder(result)
      setShowActionModal(false)
      setSuccess('操作成功')
      setTimeout(() => setSuccess(''), 3000)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  const handleSupplementClick = (module) => {
    setSupplementModule(module)
    setSupplementData(order[`${module}_data`] || '')
    setSupplementOpinion('')
    setError('')
    setShowSupplementModal(true)
  }

  const handleSupplementSubmit = async () => {
    setError('')
    setLoading(true)
    try {
      const result = await supplementOrder(id, {
        module: supplementModule,
        data: supplementData,
        opinion: supplementOpinion,
        version: order.version
      })
      setOrder(result)
      setShowSupplementModal(false)
      setSuccess('补正成功')
      setTimeout(() => setSuccess(''), 3000)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  const getAvailableActions = () => {
    if (!order || !currentUser) return []
    const actions = []
    const role = currentUser.role
    const status = order.status

    if (status === 'pending_verification') {
      if (role === 'fabric_supervisor') {
        actions.push({ key: 'verify_pass', label: '核验通过', type: 'success' })
        actions.push({ key: 'verify_fail', label: '核验失败', type: 'danger' })
        actions.push({ key: 'supplement', label: '退回补正', type: 'warning' })
      }
      if (role === 'factory_reviewer') {
        actions.push({ key: 'verify_pass', label: '核验通过', type: 'success' })
      }
    }

    if (status === 'verification_failed') {
      if (role === 'fabric_supervisor') {
        actions.push({ key: 'supplement', label: '退回补正', type: 'warning' })
      }
      if (role === 'factory_reviewer') {
        actions.push({ key: 'final_review_pass', label: '复核通过', type: 'success' })
        actions.push({ key: 'final_review_fail', label: '复核失败', type: 'danger' })
      }
    }

    if (status === 'supplement_required') {
      if (role === 'fabric_registrar' && order.created_by === currentUser.username) {
        actions.push({ key: 'submit_supplement', label: '补正提交', type: 'primary' })
      }
    }

    return actions
  }

  const canSupplement = () => {
    if (!order || !currentUser) return false
    if (currentUser.role !== 'fabric_registrar') return false
    if (order.created_by !== currentUser.username) return false
    return ['supplement_required', 'verification_failed'].includes(order.status)
  }

  if (!order) {
    return <div className="empty-state">加载中...</div>
  }

  const actions = getAvailableActions()

  return (
    <div className="detail-page">
      <div className="detail-header">
        <div>
          <h2>{order.order_no} - {order.fabric_name}</h2>
          <div style={{ marginTop: '8px', display: 'flex', gap: '12px' }}>
            <span className={`status-badge status-${order.status}`}>
              {statusLabels[order.status]}
            </span>
            <span className={`warning-badge warning-${order.warning_level}`}>
              {warningLabels[order.warning_level]}
            </span>
            <span style={{ color: '#999', fontSize: '13px' }}>
              版本号：v{order.version}
            </span>
          </div>
        </div>
        <button className="btn" onClick={() => navigate('/orders')}>返回列表</button>
      </div>

      {error && <div className="error-message">{error}</div>}
      {success && <div className="success-message">{success}</div>}

      {order.last_opinion && (
        <div className="opinion-box">
          <div className="opinion-label">上一处理人意见</div>
          <div className="opinion-content">{order.last_opinion}</div>
          <div className="opinion-handler">处理人：{order.last_handler}</div>
        </div>
      )}

      {actions.length > 0 && (
        <div className="action-bar">
          <span style={{ marginRight: '12px', color: '#666' }}>操作：</span>
          {actions.map(action => (
            <button
              key={action.key}
              className={`btn btn-${action.type}`}
              onClick={() => handleActionClick(action.key)}
            >
              {action.label}
            </button>
          ))}
        </div>
      )}

      <div className="tabs">
        <div
          className={`tab ${activeTab === 'info' ? 'active' : ''}`}
          onClick={() => setActiveTab('info')}
        >
          基本信息
        </div>
        <div
          className={`tab ${activeTab === 'modules' ? 'active' : ''}`}
          onClick={() => setActiveTab('modules')}
        >
          业务模块
        </div>
        <div
          className={`tab ${activeTab === 'records' ? 'active' : ''}`}
          onClick={() => setActiveTab('records')}
        >
          处理记录
        </div>
        <div
          className={`tab ${activeTab === 'exceptions' ? 'active' : ''}`}
          onClick={() => setActiveTab('exceptions')}
        >
          异常原因
        </div>
        <div
          className={`tab ${activeTab === 'audit' ? 'active' : ''}`}
          onClick={() => setActiveTab('audit')}
        >
          审计备注
        </div>
        <div
          className={`tab ${activeTab === 'attachments' ? 'active' : ''}`}
          onClick={() => setActiveTab('attachments')}
        >
          附件
        </div>
      </div>

      {activeTab === 'info' && (
        <div className="detail-section">
          <h3>基本信息</h3>
          <div className="detail-grid">
            <div className="detail-item">
              <span className="label">采购单号</span>
              <span className="value">{order.order_no}</span>
            </div>
            <div className="detail-item">
              <span className="label">面料名称</span>
              <span className="value">{order.fabric_name}</span>
            </div>
            <div className="detail-item">
              <span className="label">面料类型</span>
              <span className="value">{order.fabric_type || '-'}</span>
            </div>
            <div className="detail-item">
              <span className="label">数量</span>
              <span className="value">{order.quantity} {order.unit}</span>
            </div>
            <div className="detail-item">
              <span className="label">供应商</span>
              <span className="value">{order.supplier || '-'}</span>
            </div>
            <div className="detail-item">
              <span className="label">预计到货日期</span>
              <span className="value">{order.expected_date ? new Date(order.expected_date).toLocaleDateString('zh-CN') : '-'}</span>
            </div>
            <div className="detail-item">
              <span className="label">实际到货日期</span>
              <span className="value">{order.actual_date ? new Date(order.actual_date).toLocaleDateString('zh-CN') : '-'}</span>
            </div>
            <div className="detail-item">
              <span className="label">截止日期</span>
              <span className="value">{order.deadline ? new Date(order.deadline).toLocaleDateString('zh-CN') : '-'}</span>
            </div>
            <div className="detail-item">
              <span className="label">创建人</span>
              <span className="value">{order.created_by || '-'}</span>
            </div>
            <div className="detail-item">
              <span className="label">当前处理人</span>
              <span className="value">{order.current_handler || '-'}</span>
            </div>
            <div className="detail-item">
              <span className="label">创建时间</span>
              <span className="value">{new Date(order.created_at).toLocaleString('zh-CN')}</span>
            </div>
            <div className="detail-item">
              <span className="label">更新时间</span>
              <span className="value">{new Date(order.updated_at).toLocaleString('zh-CN')}</span>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'modules' && (
        <div className="detail-section">
          <h3>业务模块资料</h3>
          {['fabric_purchase', 'arrival_inspection', 'registration'].map(module => {
            const data = order[`${module}_data`]
            const isComplete = !!data
            return (
              <div key={module} className="module-card">
                <h4>
                  {moduleLabels[module]}
                  <span className={`module-status ${isComplete ? 'complete' : 'missing'}`}>
                    {isComplete ? '已填写' : '资料缺失'}
                  </span>
                  {canSupplement() && (
                    <button
                      className="btn btn-sm btn-primary"
                      style={{ marginLeft: 'auto' }}
                      onClick={() => handleSupplementClick(module)}
                    >
                      {isComplete ? '编辑补正' : '补正资料'}
                    </button>
                  )}
                </h4>
                <div className="module-content">
                  {data || '暂无资料'}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {activeTab === 'records' && (
        <div className="detail-section">
          <h3>处理记录</h3>
          {order.processing_records.length === 0 ? (
            <div className="empty-state">暂无处理记录</div>
          ) : (
            order.processing_records.slice().reverse().map(record => (
              <div key={record.id} className="record-item">
                <div className="record-header">
                  <span className="record-action">{record.action}</span>
                  <span className="record-time">{new Date(record.created_at).toLocaleString('zh-CN')}</span>
                </div>
                <div className="record-detail">
                  处理人：{record.handler} ({record.handler_role})
                  {record.from_status && record.to_status && (
                    <span> | 状态：{statusLabels[record.from_status] || '-'} → {statusLabels[record.to_status] || '-'}</span>
                  )}
                </div>
                {record.opinion && (
                  <div className="record-detail" style={{ marginTop: '4px' }}>
                    意见：{record.opinion}
                  </div>
                )}
                {record.remark && (
                  <div className="record-detail" style={{ marginTop: '4px' }}>
                    备注：{record.remark}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'exceptions' && (
        <div className="detail-section">
          <h3>异常原因</h3>
          {order.exception_reasons.length === 0 ? (
            <div className="empty-state">暂无异常记录</div>
          ) : (
            order.exception_reasons.slice().reverse().map(exc => (
              <div key={exc.id} className={`exception-item ${exc.resolved ? 'resolved' : ''}`}>
                <div className="exception-type">
                  {exc.reason_type}
                  {exc.resolved && <span style={{ marginLeft: '8px' }}>（已解决）</span>}
                </div>
                <div className="exception-desc">{exc.description}</div>
                <div style={{ fontSize: '12px', color: '#999', marginTop: '4px' }}>
                  相关模块：{exc.related_module || '-'} | 创建人：{exc.created_by || '-'} | {new Date(exc.created_at).toLocaleString('zh-CN')}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="detail-section">
          <h3>审计备注</h3>
          {order.audit_remarks.length === 0 ? (
            <div className="empty-state">暂无审计备注</div>
          ) : (
            order.audit_remarks.slice().reverse().map(remark => (
              <div key={remark.id} className="record-item">
                <div className="record-header">
                  <span className="record-action">审计备注</span>
                  <span className="record-time">{new Date(remark.created_at).toLocaleString('zh-CN')}</span>
                </div>
                <div className="record-detail">{remark.content}</div>
                <div style={{ fontSize: '12px', color: '#999', marginTop: '4px' }}>
                  创建人：{remark.created_by || '-'}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'attachments' && (
        <div className="detail-section">
          <h3>附件</h3>
          {order.attachments.length === 0 ? (
            <div className="empty-state">暂无附件</div>
          ) : (
            order.attachments.map(att => (
              <div key={att.id} className="attachment-item">
                <div className="file-icon">
                  {att.file_type ? att.file_type.toUpperCase().slice(0, 3) : 'FILE'}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '14px', color: '#333' }}>{att.file_name}</div>
                  <div style={{ fontSize: '12px', color: '#999' }}>
                    {att.file_size ? `${(att.file_size / 1024).toFixed(1)} KB` : ''}
                    {att.category && ` · ${moduleLabels[att.category] || att.category}`}
                    {att.uploaded_by && ` · 上传人：${att.uploaded_by}`}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {showActionModal && (
        <div className="modal-overlay" onClick={() => setShowActionModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>确认操作</h3>
              <button className="modal-close" onClick={() => setShowActionModal(false)}>×</button>
            </div>
            <div className="modal-body">
              {error && <div className="error-message">{error}</div>}
              <p style={{ marginBottom: '16px' }}>
                确定要执行 <strong>{actions.find(a => a.key === currentAction)?.label}</strong> 操作吗？
              </p>
              <div className="form-group">
                <label>处理意见</label>
                <textarea
                  value={actionOpinion}
                  onChange={(e) => setActionOpinion(e.target.value)}
                  placeholder="请输入处理意见..."
                />
              </div>
              <div className="form-group">
                <label>备注</label>
                <textarea
                  value={actionRemark}
                  onChange={(e) => setActionRemark(e.target.value)}
                  placeholder="可选：填写备注信息"
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setShowActionModal(false)}>取消</button>
              <button
                className="btn btn-primary"
                onClick={handleActionSubmit}
                disabled={loading}
              >
                {loading ? '处理中...' : '确认'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showSupplementModal && (
        <div className="modal-overlay" onClick={() => setShowSupplementModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>补正{moduleLabels[supplementModule]}资料</h3>
              <button className="modal-close" onClick={() => setShowSupplementModal(false)}>×</button>
            </div>
            <div className="modal-body">
              {error && <div className="error-message">{error}</div>}
              <div className="form-group">
                <label>资料内容 *</label>
                <textarea
                  value={supplementData}
                  onChange={(e) => setSupplementData(e.target.value)}
                  placeholder={`请输入${moduleLabels[supplementModule]}的详细资料...`}
                  style={{ minHeight: '150px' }}
                />
              </div>
              <div className="form-group">
                <label>补正说明</label>
                <textarea
                  value={supplementOpinion}
                  onChange={(e) => setSupplementOpinion(e.target.value)}
                  placeholder="请输入补正说明..."
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setShowSupplementModal(false)}>取消</button>
              <button
                className="btn btn-primary"
                onClick={handleSupplementSubmit}
                disabled={loading || !supplementData}
              >
                {loading ? '提交中...' : '提交补正'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
