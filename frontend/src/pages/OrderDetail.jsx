import { useState, useEffect } from 'preact/hooks'
import { useParams, useNavigate } from 'react-router-dom'
import { getOrder, updateOrderStatus, supplementOrder, createCuttingReceipt } from '../api.js'
import { roleLabels, statusLabels, archiveStatusLabels } from '../App.jsx'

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
  const [showCuttingReceiptModal, setShowCuttingReceiptModal] = useState(false)
  const [cuttingReceiptForm, setCuttingReceiptForm] = useState({
    receipt_no: '',
    cutting_quantity: '',
    cutting_unit: '米',
    received_by: '',
    warehouse_keeper: '',
    pattern_room_remark: '',
    remark: ''
  })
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

  const handleCuttingReceiptSubmit = async () => {
    setError('')
    const missingFields = []
    if (!cuttingReceiptForm.receipt_no?.trim()) missingFields.push('裁剪领用单号')
    if (!cuttingReceiptForm.cutting_quantity || parseInt(cuttingReceiptForm.cutting_quantity) <= 0) missingFields.push('领用数量')
    if (!cuttingReceiptForm.received_by?.trim()) missingFields.push('领用人')
    if (!cuttingReceiptForm.warehouse_keeper?.trim()) missingFields.push('仓库管理员')
    
    if (missingFields.length > 0) {
      setError(`请填写必填字段：${missingFields.join('、')}`)
      return
    }
    
    setLoading(true)
    try {
      const data = {
        receipt_no: cuttingReceiptForm.receipt_no.trim(),
        cutting_quantity: parseInt(cuttingReceiptForm.cutting_quantity) || 0,
        cutting_unit: cuttingReceiptForm.cutting_unit || '米',
        received_by: cuttingReceiptForm.received_by.trim(),
        received_by_name: cuttingReceiptForm.received_by.trim(),
        warehouse_keeper: cuttingReceiptForm.warehouse_keeper.trim(),
        pattern_room_remark: cuttingReceiptForm.pattern_room_remark?.trim() || undefined,
        remark: cuttingReceiptForm.remark?.trim() || undefined,
        version: order.version
      }
      const result = await createCuttingReceipt(id, data)
      setOrder(result)
      setShowCuttingReceiptModal(false)
      setCuttingReceiptForm({
        receipt_no: '',
        cutting_quantity: '',
        cutting_unit: '米',
        received_by: '',
        warehouse_keeper: '',
        pattern_room_remark: '',
        remark: ''
      })
      setSuccess('裁剪领用证据补录成功')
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
        actions.push({ key: 'start_cutting_process', label: '启动裁剪领用流程', type: 'primary' })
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

    if (status === 'pending_cutting_receipt') {
      if (role === 'fabric_registrar' && order.created_by === currentUser.username) {
        actions.push({ key: 'submit_cutting_receipt', label: '提交裁剪领用证据', type: 'primary' })
      }
    }

    if (status === 'pending_follower_confirm') {
      if (role === 'order_follower') {
        actions.push({ key: 'follower_confirm_pass', label: '跟单确认通过', type: 'success' })
        actions.push({ key: 'follower_confirm_fail', label: '跟单退回', type: 'warning' })
      }
    }

    if (status === 'pending_pattern_confirm') {
      if (role === 'pattern_supervisor') {
        actions.push({ key: 'pattern_confirm_pass', label: '版房确认通过', type: 'success' })
        actions.push({ key: 'pattern_confirm_fail', label: '版房退回', type: 'warning' })
      }
    }

    if (status === 'pending_final_archive') {
      if (role === 'factory_reviewer') {
        actions.push({ key: 'final_archive', label: '厂长复核归档', type: 'success' })
        actions.push({ key: 'final_archive_fail', label: '退回补正', type: 'warning' })
      }
    }

    if (status === 'verification_completed') {
      if (role === 'factory_reviewer') {
        actions.push({ key: 'archive', label: '归档', type: 'success' })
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

  const canAddCuttingReceipt = () => {
    if (!order || !currentUser) return false
    if (currentUser.role !== 'fabric_registrar') return false
    if (order.created_by !== currentUser.username) return false
    if (order.current_handler && order.current_handler !== currentUser.username) return false
    return ['pending_cutting_receipt', 'verification_failed', 'pending_follower_confirm', 'pending_pattern_confirm'].includes(order.status)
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
          <div style={{ marginTop: '8px', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <span className={`status-badge status-${order.status}`}>
              {statusLabels[order.status]}
            </span>
            <span className={`warning-badge warning-${order.warning_level}`}>
              {warningLabels[order.warning_level]}
            </span>
            <span style={{ color: '#999', fontSize: '13px' }}>
              版本号：v{order.version}
            </span>
            <span style={{ color: '#999', fontSize: '13px' }}>
              归档状态：{archiveStatusLabels[order.archive_status]}
            </span>
          </div>
          <div style={{ marginTop: '6px', fontSize: '13px', color: '#666' }}>
            责任岗位：<strong>{order.responsible_post ? roleLabels[order.responsible_post] : '-'}</strong>
            {order.current_handler_name && ` · 当前处理人：${order.current_handler_name}`}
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
          <div className="opinion-handler">
            处理人：{order.last_handler_name || order.last_handler}
          </div>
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
          {canAddCuttingReceipt() && (
            <button
              className="btn btn-primary"
              onClick={() => setShowCuttingReceiptModal(true)}
            >
              补录裁剪领用证据
            </button>
          )}
        </div>
      )}

      {canAddCuttingReceipt() && actions.length === 0 && (
        <div className="action-bar">
          <span style={{ marginRight: '12px', color: '#666' }}>操作：</span>
          <button
            className="btn btn-primary"
            onClick={() => setShowCuttingReceiptModal(true)}
          >
            补录裁剪领用证据
          </button>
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
          className={`tab ${activeTab === 'cutting' ? 'active' : ''}`}
          onClick={() => setActiveTab('cutting')}
        >
          裁剪领用证据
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
              <span className="label">责任岗位</span>
              <span className="value">{order.responsible_post ? roleLabels[order.responsible_post] : '-'}</span>
            </div>
            <div className="detail-item">
              <span className="label">当前处理人</span>
              <span className="value">{order.current_handler_name || order.current_handler || '-'}</span>
            </div>
            <div className="detail-item">
              <span className="label">创建人</span>
              <span className="value">{order.created_by || '-'}</span>
            </div>
            <div className="detail-item">
              <span className="label">归档状态</span>
              <span className="value">{archiveStatusLabels[order.archive_status]}</span>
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

      {activeTab === 'cutting' && (
        <div className="detail-section">
          <h3>裁剪领用证据</h3>
          {canAddCuttingReceipt() && (
            <div style={{ marginBottom: '16px' }}>
              <button
                className="btn btn-primary"
                onClick={() => setShowCuttingReceiptModal(true)}
              >
                + 补录裁剪领用证据
              </button>
            </div>
          )}
          {order.cutting_receipts.length === 0 && !order.cutting_receipt_data ? (
            <div className="empty-state">暂无裁剪领用证据</div>
          ) : (
            <div>
              {order.cutting_receipt_data && order.cutting_receipts.length === 0 && (
                <div className="module-card">
                  <h4>
                    裁剪领用资料
                    <span className="module-status complete">已填写</span>
                  </h4>
                  <div className="module-content">{order.cutting_receipt_data}</div>
                </div>
              )}
              {order.cutting_receipts.map(receipt => (
                <div key={receipt.id} className="module-card">
                  <h4>
                    裁剪领用单：{receipt.receipt_no || `#${receipt.id}`}
                    <span className={`module-status ${receipt.confirmed_by_follower ? 'complete' : 'missing'}`}>
                      {receipt.confirmed_by_follower ? '跟单已确认' : '待跟单确认'}
                    </span>
                    <span className={`module-status ${receipt.confirmed_by_pattern ? 'complete' : 'missing'}`} style={{ marginLeft: '8px' }}>
                      {receipt.confirmed_by_pattern ? '版房已确认' : '待版房确认'}
                    </span>
                  </h4>
                  <div className="detail-grid" style={{ marginTop: '12px' }}>
                    <div className="detail-item">
                      <span className="label">领用数量</span>
                      <span className="value">{receipt.cutting_quantity || '-'} {receipt.cutting_unit}</span>
                    </div>
                    <div className="detail-item">
                      <span className="label">领用人</span>
                      <span className="value">{receipt.received_by_name || receipt.received_by || '-'}</span>
                    </div>
                    <div className="detail-item">
                      <span className="label">仓库管理员</span>
                      <span className="value">{receipt.warehouse_keeper || '-'}</span>
                    </div>
                    <div className="detail-item">
                      <span className="label">领用时间</span>
                      <span className="value">{receipt.received_at ? new Date(receipt.received_at).toLocaleDateString('zh-CN') : '-'}</span>
                    </div>
                  </div>
                  {receipt.pattern_room_remark && (
                    <div style={{ marginTop: '12px' }}>
                      <div className="detail-item">
                        <span className="label">版房备注</span>
                        <div className="value" style={{ marginTop: '4px' }}>{receipt.pattern_room_remark}</div>
                      </div>
                    </div>
                  )}
                  {receipt.remark && (
                    <div style={{ marginTop: '12px' }}>
                      <div className="detail-item">
                        <span className="label">备注</span>
                        <div className="value" style={{ marginTop: '4px', whiteSpace: 'pre-wrap' }}>{receipt.remark}</div>
                      </div>
                    </div>
                  )}
                  <div style={{ marginTop: '12px', fontSize: '12px', color: '#999' }}>
                    补录人：{receipt.created_by_name || receipt.created_by} · {new Date(receipt.created_at).toLocaleString('zh-CN')}
                    {receipt.follower_confirmed_by && ` · 跟单确认：${receipt.follower_confirmed_by} (${new Date(receipt.follower_confirmed_at).toLocaleDateString('zh-CN')})`}
                    {receipt.pattern_confirmed_by && ` · 版房确认：${receipt.pattern_confirmed_by} (${new Date(receipt.pattern_confirmed_at).toLocaleDateString('zh-CN')})`}
                  </div>
                  {((currentUser?.role === 'order_follower' && order.status === 'pending_follower_confirm' && !receipt.confirmed_by_follower) ||
                    (currentUser?.role === 'pattern_supervisor' && order.status === 'pending_pattern_confirm' && !receipt.confirmed_by_pattern)) && (
                    <div style={{ marginTop: '8px', padding: '8px 12px', background: '#e6f7ff', borderRadius: '4px', fontSize: '12px', color: '#1890ff' }}>
                      请使用页面顶部的「{currentUser?.role === 'order_follower' ? '跟单确认通过' : '版房确认通过'}」按钮进行确认操作
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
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
                  处理人：{record.handler} ({record.handler_role ? roleLabels[record.handler_role] || record.handler_role : '-'})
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

      {showCuttingReceiptModal && (
        <div className="modal-overlay" onClick={() => setShowCuttingReceiptModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>补录裁剪领用证据</h3>
              <button className="modal-close" onClick={() => setShowCuttingReceiptModal(false)}>×</button>
            </div>
            <div className="modal-body">
              {error && <div className="error-message">{error}</div>}
              <div style={{ marginBottom: '12px', padding: '8px 12px', background: '#f0f5ff', borderRadius: '4px', fontSize: '13px', color: '#666' }}>
                当前版本：v{order?.version || '-'} · 状态：{statusLabels[order?.status] || '-'}
              </div>
              <div className="form-group">
                <label>裁剪领用单号 <span style={{ color: '#ff4d4f' }}>*</span></label>
                <input
                  type="text"
                  value={cuttingReceiptForm.receipt_no}
                  onChange={(e) => setCuttingReceiptForm({ ...cuttingReceiptForm, receipt_no: e.target.value })}
                  placeholder="如：CL202606001"
                />
              </div>
              <div className="form-group">
                <label>领用数量 <span style={{ color: '#ff4d4f' }}>*</span></label>
                <input
                  type="number"
                  value={cuttingReceiptForm.cutting_quantity}
                  onChange={(e) => setCuttingReceiptForm({ ...cuttingReceiptForm, cutting_quantity: e.target.value })}
                  placeholder="请输入领用数量（大于0）"
                  min="1"
                />
              </div>
              <div className="form-group">
                <label>领用人 <span style={{ color: '#ff4d4f' }}>*</span></label>
                <input
                  type="text"
                  value={cuttingReceiptForm.received_by}
                  onChange={(e) => setCuttingReceiptForm({ ...cuttingReceiptForm, received_by: e.target.value })}
                  placeholder="请输入领用人姓名"
                />
              </div>
              <div className="form-group">
                <label>仓库管理员 <span style={{ color: '#ff4d4f' }}>*</span></label>
                <input
                  type="text"
                  value={cuttingReceiptForm.warehouse_keeper}
                  onChange={(e) => setCuttingReceiptForm({ ...cuttingReceiptForm, warehouse_keeper: e.target.value })}
                  placeholder="请输入仓库管理员姓名"
                />
              </div>
              <div className="form-group">
                <label>版房备注</label>
                <textarea
                  value={cuttingReceiptForm.pattern_room_remark}
                  onChange={(e) => setCuttingReceiptForm({ ...cuttingReceiptForm, pattern_room_remark: e.target.value })}
                  placeholder="可选：版房相关备注"
                />
              </div>
              <div className="form-group">
                <label>备注说明</label>
                <textarea
                  value={cuttingReceiptForm.remark}
                  onChange={(e) => setCuttingReceiptForm({ ...cuttingReceiptForm, remark: e.target.value })}
                  placeholder="请输入备注说明"
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setShowCuttingReceiptModal(false)}>取消</button>
              <button
                className="btn btn-primary"
                onClick={handleCuttingReceiptSubmit}
                disabled={loading}
              >
                {loading ? '提交中...' : '提交补录'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
