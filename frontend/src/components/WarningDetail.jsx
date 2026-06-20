import { useState, useEffect } from 'react'
import { getRoleApi } from '../api/client'

function WarningDetail({ warningId, role, onClose, onUpdated }) {
  const api = getRoleApi(role)
  const [warning, setWarning] = useState(null)
  const [activeTab, setActiveTab] = useState('info')
  const [showDispatch, setShowDispatch] = useState(false)
  const [showReturn, setShowReturn] = useState(false)
  const [showAuditNote, setShowAuditNote] = useState(false)
  const [showException, setShowException] = useState(false)
  const [dispatchQueue, setDispatchQueue] = useState('risk_control')
  const [dispatchComment, setDispatchComment] = useState('')
  const [returnReason, setReturnReason] = useState('')
  const [returnComment, setReturnComment] = useState('')
  const [auditNote, setAuditNote] = useState('')
  const [exceptionType, setExceptionType] = useState('material_missing')
  const [exceptionDesc, setExceptionDesc] = useState('')
  const [editing, setEditing] = useState(false)
  const [editForm, setEditForm] = useState({ evidence: '', exception_reason: '' })

  useEffect(() => {
    if (warningId) {
      loadDetail()
    }
  }, [warningId])

  const loadDetail = () => {
    api.getWarning(warningId).then(setWarning).catch(console.error)
  }

  const handleDispatch = async () => {
    try {
      await api.dispatchWarning(warningId, { queue: dispatchQueue, comment: dispatchComment })
      setShowDispatch(false)
      setDispatchComment('')
      loadDetail()
      onUpdated?.()
    } catch (e) {
      alert('派发失败')
    }
  }

  const handleReturn = async () => {
    try {
      await api.returnWarning(warningId, { reason: returnReason, comment: returnComment })
      setShowReturn(false)
      setReturnReason('')
      setReturnComment('')
      loadDetail()
      onUpdated?.()
    } catch (e) {
      alert('退回失败')
    }
  }

  const handleResubmit = async () => {
    if (!confirm('确认重新提交该预警单？')) return
    try {
      await api.resubmitWarning(warningId)
      loadDetail()
      onUpdated?.()
    } catch (e) {
      alert('提交失败')
    }
  }

  const handleProcess = async (action, targetQueue = null, targetStatus = null) => {
    try {
      await api.processWarning(warningId, {
        action,
        target_queue: targetQueue,
        target_status: targetStatus,
        comment: '',
      })
      loadDetail()
      onUpdated?.()
    } catch (e) {
      alert('操作失败')
    }
  }

  const handleReview = async (action) => {
    try {
      await api.reviewWarning(warningId, {
        action,
        comment: '',
      })
      loadDetail()
      onUpdated?.()
    } catch (e) {
      alert('复核操作失败')
    }
  }

  const handleAuditNote = async () => {
    if (!auditNote.trim()) return
    try {
      await api.addAuditNote(warningId, { note: auditNote })
      setShowAuditNote(false)
      setAuditNote('')
      loadDetail()
    } catch (e) {
      alert('添加备注失败')
    }
  }

  const handleAddException = async () => {
    if (!exceptionDesc.trim()) return
    try {
      await api.addException(warningId, {
        reason_type: exceptionType,
        description: exceptionDesc,
      })
      setShowException(false)
      setExceptionDesc('')
      loadDetail()
      onUpdated?.()
    } catch (e) {
      alert('添加异常失败')
    }
  }

  const handleEdit = async () => {
    try {
      await api.updateWarning(warningId, editForm)
      setEditing(false)
      loadDetail()
      onUpdated?.()
    } catch (e) {
      alert('保存失败')
    }
  }

  if (!warning) return null

  const canEdit = role === 'registrar' && warning.status === 'pending_dispatch'
  const canDispatch = role === 'auditor' && warning.status !== 'closed'
  const canProcess = role === 'auditor' && warning.status === 'processing'
  const canReturn = (role === 'auditor' || role === 'reviewer') && warning.status !== 'closed'
  const canResubmit = role === 'registrar' && warning.is_returned && warning.status === 'pending_dispatch'
  const canReview = role === 'reviewer' && warning.status === 'processing' && warning.current_queue === 'funds_manager'

  const exceptionTypeMap = {
    material_missing: '缺材料',
    overdue: '超时逾期',
    returned: '退回补正',
    status_conflict: '状态冲突',
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" style={{ width: '800px' }} onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h3>
            风险预警单详情
            <span style={{ marginLeft: '10px', fontSize: '13px', fontWeight: 'normal', color: '#6b7280' }}>
              {warning.warning_no}
            </span>
          </h3>
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>

        <div className="modal-body">
          <div style={{ display: 'flex', gap: '12px', marginBottom: '16px' }}>
            <span className={`status-badge ${warning.status === 'closed' ? 'closed' : warning.status === 'pending_dispatch' ? 'pending' : 'processing'}`}>
              {warning.status_display}
            </span>
            <span className="tag info">{warning.current_queue_display}</span>
            <span className="tag">{warning.source_display}</span>
            {warning.is_overdue && <span className="tag danger">已逾期</span>}
            {warning.has_material_missing && <span className="tag warning">缺材料</span>}
            {warning.has_status_conflict && <span className="tag warning">状态冲突</span>}
            {warning.is_returned && <span className="tag danger">退回补正</span>}
          </div>

          <div className="tabs-header">
            <button className={`tab-btn ${activeTab === 'info' ? 'active' : ''}`} onClick={() => setActiveTab('info')}>
              基本信息
            </button>
            <button className={`tab-btn ${activeTab === 'evidence' ? 'active' : ''}`} onClick={() => setActiveTab('evidence')}>
              证据材料
            </button>
            <button className={`tab-btn ${activeTab === 'exception' ? 'active' : ''}`} onClick={() => setActiveTab('exception')}>
              异常原因
            </button>
            <button className={`tab-btn ${activeTab === 'process' ? 'active' : ''}`} onClick={() => setActiveTab('process')}>
              处理记录
            </button>
            <button className={`tab-btn ${activeTab === 'audit' ? 'active' : ''}`} onClick={() => setActiveTab('audit')}>
              审计备注
            </button>
          </div>

          {activeTab === 'info' && (
            <div>
              {editing ? (
                <div>
                  <div className="form-group">
                    <label>证据描述</label>
                    <textarea
                      value={editForm.evidence}
                      onChange={e => setEditForm({ ...editForm, evidence: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label>异常原因</label>
                    <textarea
                      value={editForm.exception_reason}
                      onChange={e => setEditForm({ ...editForm, exception_reason: e.target.value })}
                    />
                  </div>
                  <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                    <button className="btn" onClick={() => setEditing(false)}>取消</button>
                    <button className="btn btn-primary" onClick={handleEdit}>保存</button>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="detail-grid">
                    <div className="detail-item">
                      <span className="label">预警单号</span>
                      <span className="value">{warning.warning_no}</span>
                    </div>
                    <div className="detail-item">
                      <span className="label">客户名称</span>
                      <span className="value">{warning.customer_name}</span>
                    </div>
                    <div className="detail-item">
                      <span className="label">预警类型</span>
                      <span className="value">{warning.warning_type}</span>
                    </div>
                    <div className="detail-item">
                      <span className="label">预警级别</span>
                      <span className="value">{warning.warning_level}</span>
                    </div>
                    <div className="detail-item">
                      <span className="label">批次号</span>
                      <span className="value">{warning.batch_no}</span>
                    </div>
                    <div className="detail-item">
                      <span className="label">来源</span>
                      <span className="value">{warning.source_display}</span>
                    </div>
                    <div className="detail-item">
                      <span className="label">创建人</span>
                      <span className="value">{warning.created_by_name}</span>
                    </div>
                    <div className="detail-item">
                      <span className="label">创建时间</span>
                      <span className="value">{new Date(warning.created_at).toLocaleString()}</span>
                    </div>
                    {warning.deadline && (
                      <div className="detail-item">
                        <span className="label">截止时间</span>
                        <span className="value" style={{ color: warning.is_overdue ? '#dc2626' : 'inherit' }}>
                          {new Date(warning.deadline).toLocaleString()}
                        </span>
                      </div>
                    )}
                    {warning.closed_at && (
                      <div className="detail-item">
                        <span className="label">关闭时间</span>
                        <span className="value">{new Date(warning.closed_at).toLocaleString()}</span>
                      </div>
                    )}
                  </div>

                  <div className="detail-section">
                    <div className="detail-section-title">证据描述</div>
                    <p style={{ fontSize: '13px', lineHeight: 1.7, color: '#374151', whiteSpace: 'pre-wrap' }}>
                      {warning.evidence || '暂无'}
                    </p>
                  </div>

                  {warning.exception_reason && (
                    <div className="detail-section">
                      <div className="detail-section-title">异常原因</div>
                      <p style={{ fontSize: '13px', lineHeight: 1.7, color: '#b91c1c', whiteSpace: 'pre-wrap' }}>
                        {warning.exception_reason}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {activeTab === 'evidence' && (
            <div>
              <div className="detail-section">
                <div className="detail-section-title">附件列表</div>
                {warning.attachments?.length > 0 ? (
                  <div className="attachment-list">
                    {warning.attachments.map(att => (
                      <div key={att.id} className="attachment-item">
                        <span className="file-icon">📄</span>
                        <span className="file-name">{att.file_name}</span>
                        <span className="file-meta">{att.file_type}</span>
                        <span className="file-meta">{att.uploaded_by_name}</span>
                        <span className="file-meta">{new Date(att.uploaded_at).toLocaleDateString()}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="empty-state">暂无附件</div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'exception' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <div className="detail-section-title" style={{ marginBottom: 0, borderBottom: 'none', paddingBottom: 0 }}>
                  异常原因记录
                </div>
                {(role === 'auditor' || role === 'registrar') && warning.status !== 'closed' && (
                  <button className="btn btn-sm btn-warning" onClick={() => setShowException(true)}>
                    + 添加异常
                  </button>
                )}
              </div>
              {warning.exception_reasons?.length > 0 ? (
                <div className="exception-list">
                  {warning.exception_reasons.map(ex => (
                    <div key={ex.id} className={`exception-item ${ex.resolved ? 'resolved' : ''}`}>
                      <div className="exception-type">
                        {exceptionTypeMap[ex.reason_type] || ex.reason_type}
                        {ex.resolved && <span style={{ marginLeft: '8px', fontSize: '11px' }}>✓ 已解决</span>}
                      </div>
                      <div className="exception-desc">{ex.description}</div>
                      <div className="exception-status">
                        {ex.created_by_name} · {new Date(ex.created_at).toLocaleString()}
                        {ex.resolved && ex.resolved_at && (
                          <span> · 解决于 {new Date(ex.resolved_at).toLocaleString()}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-state">暂无异常记录</div>
              )}
            </div>
          )}

          {activeTab === 'process' && (
            <div>
              <div className="detail-section-title">处理流程</div>
              {warning.processing_records?.length > 0 ? (
                <div className="timeline">
                  {warning.processing_records.map(record => (
                    <div key={record.id} className="timeline-item">
                      <div className="time">{new Date(record.created_at).toLocaleString()}</div>
                      <div className="action">{record.action}</div>
                      <div className="operator">操作人: {record.operator_name} ({record.operator_role})</div>
                      {record.comment && <div className="comment">{record.comment}</div>}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-state">暂无处理记录</div>
              )}
            </div>
          )}

          {activeTab === 'audit' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <div className="detail-section-title" style={{ marginBottom: 0, borderBottom: 'none', paddingBottom: 0 }}>
                  审计备注
                </div>
                <button className="btn btn-sm" onClick={() => setShowAuditNote(true)}>
                  + 添加备注
                </button>
              </div>
              {warning.audit_notes?.length > 0 ? (
                <div className="audit-notes">
                  {warning.audit_notes.map(note => (
                    <div key={note.id} className="audit-note-item">
                      <div className="note-meta">
                        {note.author_name} · {new Date(note.created_at).toLocaleString()}
                      </div>
                      <div className="note-content">{note.note}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-state">暂无审计备注</div>
              )}
            </div>
          )}
        </div>

        <div className="modal-footer">
          {canEdit && !editing && (
            <button className="btn" onClick={() => {
              setEditForm({ evidence: warning.evidence, exception_reason: warning.exception_reason })
              setEditing(true)
            }}>
              编辑补正
            </button>
          )}
          {canResubmit && (
            <button className="btn btn-primary" onClick={handleResubmit}>
              重新提交
            </button>
          )}
          {canDispatch && (
            <button className="btn btn-primary" onClick={() => setShowDispatch(true)}>
              派发
            </button>
          )}
          {canProcess && warning.current_queue === 'risk_control' && (
            <button className="btn btn-success" onClick={() => handleProcess('approve')}>
              审核通过
            </button>
          )}
          {canProcess && warning.current_queue === 'funds_manager' && role === 'auditor' && (
            <button className="btn btn-success" onClick={() => handleProcess('verify')}>
              核验通过
            </button>
          )}
          {canReturn && (
            <button className="btn btn-danger" onClick={() => setShowReturn(true)}>
              退回补正
            </button>
          )}
          {canReview && (
            <>
              <button className="btn btn-danger" onClick={() => handleReview('return')}>
                复核退回
              </button>
              <button className="btn btn-success" onClick={() => {
                if (confirm('确认复核通过并归档？')) handleReview('approve')
              }}>
                复核归档
              </button>
            </>
          )}
          <button className="btn" onClick={onClose}>关闭</button>
        </div>
      </div>

      {showDispatch && (
        <div className="modal-overlay" onClick={() => setShowDispatch(false)}>
          <div className="modal" style={{ width: '400px' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>派发预警单</h3>
              <button className="modal-close" onClick={() => setShowDispatch(false)}>&times;</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>派发到队列</label>
                <select value={dispatchQueue} onChange={e => setDispatchQueue(e.target.value)}>
                  <option value="customer_ops">客户运营补齐材料</option>
                  <option value="risk_control">风控审核办理</option>
                  <option value="funds_manager">资金经理收口</option>
                </select>
              </div>
              <div className="form-group">
                <label>派发备注</label>
                <textarea value={dispatchComment} onChange={e => setDispatchComment(e.target.value)} />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setShowDispatch(false)}>取消</button>
              <button className="btn btn-primary" onClick={handleDispatch}>确认派发</button>
            </div>
          </div>
        </div>
      )}

      {showReturn && (
        <div className="modal-overlay" onClick={() => setShowReturn(false)}>
          <div className="modal" style={{ width: '400px' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>退回补正</h3>
              <button className="modal-close" onClick={() => setShowReturn(false)}>&times;</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>退回原因</label>
                <textarea
                  value={returnReason}
                  onChange={e => setReturnReason(e.target.value)}
                  placeholder="请说明退回原因..."
                />
              </div>
              <div className="form-group">
                <label>补充说明</label>
                <textarea value={returnComment} onChange={e => setReturnComment(e.target.value)} />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setShowReturn(false)}>取消</button>
              <button className="btn btn-danger" onClick={handleReturn}>确认退回</button>
            </div>
          </div>
        </div>
      )}

      {showAuditNote && (
        <div className="modal-overlay" onClick={() => setShowAuditNote(false)}>
          <div className="modal" style={{ width: '400px' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>添加审计备注</h3>
              <button className="modal-close" onClick={() => setShowAuditNote(false)}>&times;</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>备注内容</label>
                <textarea
                  value={auditNote}
                  onChange={e => setAuditNote(e.target.value)}
                  placeholder="请输入备注内容..."
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setShowAuditNote(false)}>取消</button>
              <button className="btn btn-primary" onClick={handleAuditNote}>添加</button>
            </div>
          </div>
        </div>
      )}

      {showException && (
        <div className="modal-overlay" onClick={() => setShowException(false)}>
          <div className="modal" style={{ width: '400px' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>添加异常原因</h3>
              <button className="modal-close" onClick={() => setShowException(false)}>&times;</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>异常类型</label>
                <select value={exceptionType} onChange={e => setExceptionType(e.target.value)}>
                  <option value="material_missing">缺材料</option>
                  <option value="overdue">超时逾期</option>
                  <option value="returned">退回补正</option>
                  <option value="status_conflict">状态冲突</option>
                </select>
              </div>
              <div className="form-group">
                <label>异常描述</label>
                <textarea
                  value={exceptionDesc}
                  onChange={e => setExceptionDesc(e.target.value)}
                  placeholder="请详细描述异常情况..."
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setShowException(false)}>取消</button>
              <button className="btn btn-warning" onClick={handleAddException}>添加</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default WarningDetail
