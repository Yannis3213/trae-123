import { useState, useEffect } from 'preact/hooks'
import { route } from 'preact-router'
import { useAuth } from '../context/AuthContext.jsx'
import { api } from '../utils/api.js'
import { toast } from '../components/Toast.jsx'
import Header from '../components/Header.jsx'

const statusLabels = {
  pending_review: '待审核',
  reviewed: '审核通过',
  synced: '已同步',
  returned: '退回补正',
}

const roleNames = {
  clerk: '客房登记员',
  supervisor: '客房审核主管',
  manager: '酒店集团复核负责人',
}

const typeLabels = {
  cleaning: '客房清扫',
  deep_clean: '深度清洁',
  turn_down: '夜床服务',
  maintenance: '维修复检',
}

const evidenceTypeLabels = {
  cleaning: '清扫证据',
  quality: '质检证据',
  status: '房态证据',
}

function formatDateTime(str) {
  if (!str) return '-'
  const d = new Date(str)
  return d.toLocaleString('zh-CN', { hour12: false })
}

function formatDeadline(deadline, isOverdue, isNearDue) {
  if (!deadline) return null
  const d = new Date(deadline)
  const now = new Date()
  const diffMs = d - now
  const diffHours = diffMs / (1000 * 60 * 60)
  const diffDays = diffHours / 24
  if (diffHours < 0) {
    return { text: `已逾期 ${Math.abs(Math.floor(diffDays))} 天`, className: 'overdue' }
  } else if (diffHours <= 24) {
    return { text: `还剩 ${Math.floor(diffHours)} 小时`, className: 'near' }
  } else {
    return { text: `还剩 ${Math.floor(diffDays)} 天`, className: '' }
  }
}

function EvidenceModal({ visible, onClose, onSubmit }) {
  const [evidenceType, setEvidenceType] = useState('cleaning')
  const [fileName, setFileName] = useState('')
  const [description, setDescription] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (visible) {
      setEvidenceType('cleaning')
      setFileName('')
      setDescription('')
    }
  }, [visible])

  if (!visible) return null

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!fileName) {
      toast('请填写文件名', 'error')
      return
    }
    setLoading(true)
    try {
      await onSubmit({
        evidence_type: evidenceType,
        file_name: fileName,
        description: description || undefined,
      })
      toast('证据添加成功', 'success')
      onClose()
    } catch (err) {
      toast(err.message || '添加失败', 'error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>添加证据</h3>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>证据类型</label>
            <select value={evidenceType} onChange={(e) => setEvidenceType(e.target.value)}>
              <option value="cleaning">客房清扫</option>
              <option value="quality">质检复核</option>
              <option value="status">房态更新</option>
            </select>
          </div>
          <div className="form-group">
            <label>文件名 *</label>
            <input
              type="text"
              value={fileName}
              onInput={(e) => setFileName(e.target.value)}
              placeholder="如：清扫记录单.jpg"
            />
          </div>
          <div className="form-group">
            <label>描述</label>
            <textarea
              value={description}
              onInput={(e) => setDescription(e.target.value)}
              placeholder="证据描述说明"
              rows={3}
            />
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-default" onClick={onClose}>
              取消
            </button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? '提交中...' : '添加证据'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function AuditModal({ visible, type, onClose, onSubmit }) {
  const [passed, setPassed] = useState(true)
  const [remark, setRemark] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (visible) {
      setPassed(true)
      setRemark('')
    }
  }, [visible])

  if (!visible) return null

  const title = type === 'review' ? '复核确认' : '审核确认'
  const passText = type === 'review' ? '复核通过并归档' : '审核通过'
  const rejectText = '退回补正'

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!passed && !remark) {
      toast('退回请填写原因', 'error')
      return
    }
    setLoading(true)
    try {
      await onSubmit({ passed, remark: remark || undefined })
      toast(passed ? `${passText}成功` : '退回成功', 'success')
      onClose()
    } catch (err) {
      toast(err.message || '操作失败', 'error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>处理结果</label>
            <div style={{ display: 'flex', gap: 16, marginTop: 8 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input
                  type="radio"
                  name="result"
                  checked={passed}
                  onChange={() => setPassed(true)}
                />
                <span style={{ color: '#059669', fontWeight: 500 }}>{passText}</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input
                  type="radio"
                  name="result"
                  checked={!passed}
                  onChange={() => setPassed(false)}
                />
                <span style={{ color: '#dc2626', fontWeight: 500 }}>{rejectText}</span>
              </label>
            </div>
          </div>
          <div className="form-group">
            <label>{passed ? '备注（可选）' : '退回原因 *'}</label>
            <textarea
              value={remark}
              onInput={(e) => setRemark(e.target.value)}
              placeholder={passed ? '填写审核/复核意见' : '请详细说明退回原因'}
              rows={4}
              required={!passed}
            />
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-default" onClick={onClose}>
              取消
            </button>
            <button
              type="submit"
              className={`btn ${passed ? 'btn-success' : 'btn-danger'}`}
              disabled={loading}
            >
              {loading ? '处理中...' : (passed ? passText : rejectText)}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function ResubmitModal({ visible, onClose, onSubmit }) {
  const [loading, setLoading] = useState(false)

  if (!visible) return null

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    try {
      await onSubmit()
      toast('重新提交成功', 'success')
      onClose()
    } catch (err) {
      toast(err.message || '提交失败', 'error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>补正后重新提交</h3>
        <p style={{ marginBottom: 16, fontSize: 13, color: '#6b7280' }}>
          确认已完成补正并重新提交审核？
        </p>
        <div className="modal-actions">
          <button type="button" className="btn btn-default" onClick={onClose}>
            取消
          </button>
          <button type="button" className="btn btn-primary" onClick={handleSubmit} disabled={loading}>
            {loading ? '提交中...' : '确认重新提交'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function TaskDetail({ id }) {
  const { user } = useAuth()
  const [detail, setDetail] = useState(null)
  const [loading, setLoading] = useState(true)
  const [showEvidenceModal, setShowEvidenceModal] = useState(false)
  const [showAuditModal, setShowAuditModal] = useState(false)
  const [showReviewModal, setShowReviewModal] = useState(false)
  const [showResubmitModal, setShowResubmitModal] = useState(false)
  const [noteText, setNoteText] = useState('')
  const [addingNote, setAddingNote] = useState(false)

  const loadDetail = async () => {
    setLoading(true)
    try {
      const data = await api.getTask(id)
      setDetail(data)
    } catch (err) {
      toast(err.message || '加载失败', 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDetail()
  }, [id])

  const stillAssigned = (result) => {
    return result?.current_handler_role === user?.role && result?.assigned_to === user?.id
  }

  const showHandoverAndBack = (result) => {
    const nextHandler = result?.assigned_to_name || '下一处理人'
    const nextRole = roleNames[result?.current_handler_role] || ''
    toast(`已交接给 ${nextHandler}（${nextRole}）`, 'success')
    setTimeout(() => route('/'), 1200)
  }

  const handleAddEvidence = async (data) => {
    await api.addEvidence({
      task_id: id,
      ...data,
      version: detail.version,
    })
    loadDetail()
  }

  const handleAudit = async ({ passed, remark }) => {
    const result = await api.auditTask({
      task_id: id,
      passed,
      remark,
      version: detail.version,
    })
    if (!stillAssigned(result)) {
      showHandoverAndBack(result)
    } else {
      loadDetail()
    }
  }

  const handleReview = async ({ passed, remark }) => {
    const result = await api.reviewTask({
      task_id: id,
      passed,
      remark,
      version: detail.version,
    })
    if (!stillAssigned(result)) {
      showHandoverAndBack(result)
    } else {
      loadDetail()
    }
  }

  const handleResubmit = async () => {
    const result = await api.resubmitTask(id, detail.version)
    if (!stillAssigned(result)) {
      showHandoverAndBack(result)
    } else {
      loadDetail()
    }
  }

  const handleAddNote = async () => {
    if (!noteText.trim()) return
    setAddingNote(true)
    try {
      await api.addAuditNote({
        task_id: id,
        content: noteText.trim(),
      })
      setNoteText('')
      toast('备注添加成功', 'success')
      loadDetail()
    } catch (err) {
      toast(err.message || '添加失败', 'error')
    } finally {
      setAddingNote(false)
    }
  }

  const task = detail

  const isMyTurn = task?.current_handler_role === user?.role && task?.assigned_to === user?.id
  const trackOnly = detail?.track_only === true
  const handoverHint = detail?.handover_hint || ''
  const handlerLabel = task?.assigned_to_name || (task ? roleNames[task.current_handler_role] : '')
  const deadlineInfo = task ? formatDeadline(task.deadline, task.is_overdue, task.is_near_due) : null

  const canAddEvidence = isMyTurn &&
    (user?.role === 'clerk' || user?.role === 'supervisor') &&
    task?.status !== 'synced'

  const canAudit = isMyTurn && user?.role === 'supervisor' && task?.status === 'pending_review'

  const canReview = isMyTurn && user?.role === 'manager' && task?.status === 'reviewed'

  const canResubmit = isMyTurn && user?.role === 'clerk' && task?.status === 'returned'

  const missingEvidence = []
  if (task) {
    if (!task.has_cleaning_evidence) missingEvidence.push('客房清扫')
    if (!task.has_quality_evidence) missingEvidence.push('质检复核')
    if (!task.has_status_evidence) missingEvidence.push('房态更新')
  }

  if (loading) {
    return (
      <div className="app-container">
        <Header />
        <div className="main-content">
          <div>加载中...</div>
        </div>
      </div>
    )
  }

  return (
    <div className="app-container">
      <Header />
      <div className="main-content">
        <button className="back-btn" onClick={() => route('/')}>
          ← 返回任务列表
        </button>

        <div className="detail-page">
          <div className="detail-main">
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
                <h3 style={{ margin: 0, borderBottom: 'none', paddingBottom: 0 }}>📋 任务信息</h3>
                {isMyTurn && (
                  <span className="my-turn-detail-badge">👤 轮到我处理</span>
                )}
                {trackOnly && !isMyTurn && (
                  <span className="track-only-badge">👁️ 追踪中</span>
                )}
              </div>

              {trackOnly && handoverHint && (
                <div className="handover-hint-bar">
                  🔄 {handoverHint}
                </div>
              )}

              <div className="task-info-grid">
                <div className="info-item">
                  <label>房号</label>
                  <div className="value" style={{ fontSize: 20, fontWeight: 700 }}>
                    🏠 {task.room_number}
                  </div>
                </div>
                <div className="info-item">
                  <label>状态</label>
                  <div className="value">
                    <span className={`status-tag status-${task.status}`}>
                      {statusLabels[task.status]}
                    </span>
                  </div>
                </div>
                <div className="info-item">
                  <label>任务类型</label>
                  <div className="value">{typeLabels[task.task_type] || task.task_type}</div>
                </div>
                <div className="info-item">
                  <label>当前处理角色</label>
                  <div className="value">
                    <span className={`handler-badge ${isMyTurn ? 'my-turn-badge' : ''}`}>
                      {roleNames[task.current_handler_role] || task.current_handler_role}
                    </span>
                  </div>
                </div>
                <div className="info-item">
                  <label>当前处理人</label>
                  <div className="value" style={{ fontWeight: 600 }}>
                    {task.assigned_to_name || '待分配'}
                  </div>
                </div>
                <div className="info-item">
                  <label>创建人</label>
                  <div className="value">{task.created_by_name}</div>
                </div>
                <div className="info-item">
                  <label>截止时间</label>
                  <div className="value" style={{
                    color: task.is_overdue ? '#dc2626' : task.is_near_due ? '#d97706' : 'inherit'
                  }}>
                    {formatDateTime(task.deadline)}
                    {deadlineInfo && (
                      <span style={{ marginLeft: 8, fontSize: 12 }} className={deadlineInfo.className}>
                        ({deadlineInfo.text})
                      </span>
                    )}
                  </div>
                </div>
                <div className="info-item">
                  <label>版本号</label>
                  <div className="value">v{task.version}</div>
                </div>
                <div className="info-item">
                  <label>创建时间</label>
                  <div className="value">{formatDateTime(task.created_at)}</div>
                </div>
                {task.completed_at && (
                  <div className="info-item">
                    <label>完成时间</label>
                    <div className="value" style={{ color: '#059669' }}>{formatDateTime(task.completed_at)}</div>
                  </div>
                )}
              </div>

              {task.is_overdue && (
                <div className="overdue-warning">
                  ⚠️ 任务已逾期 — 当前责任人：{handlerLabel || roleNames[task.current_handler_role]}
                </div>
              )}

              <div style={{ marginTop: 16 }}>
                <label style={{ fontSize: 12, color: '#6b7280', display: 'block', marginBottom: 4 }}>
                  任务描述
                </label>
                <div style={{ padding: 12, background: '#f9fafb', borderRadius: 6 }}>
                  {task.description || '暂无描述'}
                </div>
              </div>

              <div style={{ marginTop: 16 }}>
                <label style={{ fontSize: 12, color: '#6b7280', display: 'block', marginBottom: 8 }}>
                  证据完成情况
                </label>
                <div className="evidence-summary">
                  <span className={`evidence-chip ${task.has_cleaning_evidence ? 'has' : 'missing'}`}>
                    {task.has_cleaning_evidence ? '✓' : '✗'} 客房清扫
                  </span>
                  <span className={`evidence-chip ${task.has_quality_evidence ? 'has' : 'missing'}`}>
                    {task.has_quality_evidence ? '✓' : '✗'} 质检复核
                  </span>
                  <span className={`evidence-chip ${task.has_status_evidence ? 'has' : 'missing'}`}>
                    {task.has_status_evidence ? '✓' : '✗'} 房态更新
                  </span>
                </div>
                {missingEvidence.length > 0 && task.status !== 'synced' && (
                  <p style={{ fontSize: 12, color: '#dc2626', marginTop: 8 }}>
                    ⚠️ 缺少证据：{missingEvidence.join('、')}
                    {(canAudit || canReview) && ' — 审核前必须补齐'}
                  </p>
                )}
              </div>

              <div className="action-section">
                {canAddEvidence && (
                  <button
                    className="btn btn-primary"
                    onClick={() => setShowEvidenceModal(true)}
                  >
                    + 添加证据
                  </button>
                )}
                {canAudit && (
                  <button
                    className="btn btn-success"
                    onClick={() => setShowAuditModal(true)}
                  >
                    主管审核
                  </button>
                )}
                {canReview && (
                  <button
                    className="btn btn-success"
                    onClick={() => setShowReviewModal(true)}
                  >
                    经理复核归档
                  </button>
                )}
                {canResubmit && (
                  <button
                    className="btn btn-warning"
                    onClick={() => setShowResubmitModal(true)}
                  >
                    补正重新提交
                  </button>
                )}
                {task.status === 'synced' && (
                  <span style={{ color: '#059669', fontSize: 13, padding: '8px 0' }}>
                    ✅ 该任务已归档，不可再修改
                  </span>
                )}
                {!isMyTurn && task.status !== 'synced' && (
                  <span style={{ color: '#9ca3af', fontSize: 12, padding: '8px 0' }}>
                    {trackOnly
                      ? `📋 追踪中 — 当前由 ${handlerLabel} 处理`
                      : `📋 当前轮到 ${handlerLabel} 处理`
                    }
                  </span>
                )}
              </div>
            </div>

            <div className="card">
              <h3>📎 证据附件 ({detail.attachments.length})</h3>
              {detail.attachments.length === 0 ? (
                <div className="empty-state">
                  <div className="icon">📎</div>
                  <div>暂无附件</div>
                </div>
              ) : (
                <div className="attachment-list">
                  {detail.attachments.map((att) => (
                    <div key={att.id} className={`attachment-item type-${att.type}`}>
                      <div className="attachment-info">
                        <div className="name">
                          <strong>{evidenceTypeLabels[att.type]}：</strong>
                          {att.file_name}
                        </div>
                        {att.description && (
                          <div className="desc">{att.description}</div>
                        )}
                      </div>
                      <div className="attachment-meta">
                        {att.uploaded_by_name}
                        <br />
                        {formatDateTime(att.created_at)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card">
              <h3>📝 处理记录 ({detail.records.length})</h3>
              {detail.records.length === 0 ? (
                <div className="empty-state">
                  <div className="icon">📝</div>
                  <div>暂无记录</div>
                </div>
              ) : (
                <div className="record-list">
                  {detail.records.map((rec) => (
                    <div key={rec.id} className="record-item">
                      <div className="record-header">
                        <span className="record-action">{rec.action}</span>
                        <span className="record-time">{formatDateTime(rec.created_at)}</span>
                      </div>
                      {rec.from_status && rec.to_status && rec.from_status !== rec.to_status && (
                        <div className="record-detail">
                          状态变更：
                          <span className="status-change">
                            {statusLabels[rec.from_status]} → {statusLabels[rec.to_status]}
                          </span>
                        </div>
                      )}
                      {rec.remark && (
                        <div className="record-detail">备注：{rec.remark}</div>
                      )}
                      <div className="record-operator">
                        操作人：{rec.operator_name} ({roleNames[rec.operator_role] || rec.operator_role}) · 版本 v{rec.version_after}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="detail-side">
            {detail.exceptions.length > 0 && (
              <div className="card">
                <h3>⚠️ 异常原因 ({detail.exceptions.length})</h3>
                <div className="exception-list">
                  {detail.exceptions.map((ex) => (
                    <div key={ex.id} className="exception-item">
                      <div className="record-header">
                        <span className="record-action">
                          {ex.type === 'missing_evidence' ? '缺证据' :
                           ex.type === 'overdue' ? '逾期' :
                           ex.type === 'status_conflict' ? '状态冲突' :
                           ex.type === 'returned' ? '退回补正' : '其他'}
                        </span>
                        <span className="record-time">{formatDateTime(ex.created_at)}</span>
                      </div>
                      <div className="record-detail">{ex.reason}</div>
                      <div className="record-operator">记录人：{ex.operator_name}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="card">
              <h3>💬 审计备注</h3>
              <div className="audit-note-input">
                <textarea
                  value={noteText}
                  onInput={(e) => setNoteText(e.target.value)}
                  placeholder="添加审计备注..."
                />
              </div>
              <div style={{ textAlign: 'right', marginTop: 8 }}>
                <button
                  className="btn btn-default"
                  onClick={handleAddNote}
                  disabled={!noteText.trim() || addingNote}
                >
                  {addingNote ? '添加中...' : '添加备注'}
                </button>
              </div>

              <div className="note-list" style={{ marginTop: 12 }}>
                {detail.audit_notes.length === 0 ? (
                  <div className="empty-state" style={{ padding: '20px 0' }}>
                    <div style={{ fontSize: 12 }}>暂无备注</div>
                  </div>
                ) : (
                  detail.audit_notes.map((note) => (
                    <div key={note.id} className="note-item">
                      <div className="record-header">
                        <span className="record-action">{note.author_name}</span>
                        <span className="record-time">{formatDateTime(note.created_at)}</span>
                      </div>
                      <div className="record-detail">{note.content}</div>
                      <div className="record-operator">
                        角色：{roleNames[note.author_role] || note.author_role}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <EvidenceModal
        visible={showEvidenceModal}
        onClose={() => setShowEvidenceModal(false)}
        onSubmit={handleAddEvidence}
      />

      <AuditModal
        visible={showAuditModal}
        type="audit"
        onClose={() => setShowAuditModal(false)}
        onSubmit={handleAudit}
      />

      <AuditModal
        visible={showReviewModal}
        type="review"
        onClose={() => setShowReviewModal(false)}
        onSubmit={handleReview}
      />

      <ResubmitModal
        visible={showResubmitModal}
        onClose={() => setShowResubmitModal(false)}
        onSubmit={handleResubmit}
      />
    </div>
  )
}
