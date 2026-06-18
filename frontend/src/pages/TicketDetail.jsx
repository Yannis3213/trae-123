import { useState, useEffect } from 'preact/hooks'
import { route } from 'preact-router'
import { ticketApi } from '../api/index.js'
import { useAuth } from '../context/auth.jsx'

function TicketDetail(props) {
  const { user } = useAuth()
  const [ticket, setTicket] = useState(null)
  const [audits, setAudits] = useState([])
  const [activeModule, setActiveModule] = useState('complaint')
  const [editing, setEditing] = useState(false)
  const [editData, setEditData] = useState({})
  const [showReturnModal, setShowReturnModal] = useState(false)
  const [returnReason, setReturnReason] = useState('')
  const [showArchiveModal, setShowArchiveModal] = useState(false)
  const [archiveRemark, setArchiveRemark] = useState('')
  const [loading, setLoading] = useState(false)

  const ticketId = props.id

  useEffect(() => {
    loadTicket()
    loadAudits()
  }, [ticketId])

  const loadTicket = async () => {
    try {
      const data = await ticketApi.get(ticketId)
      setTicket(data.ticket)
      setEditData(data.ticket)
    } catch (err) {
      alert(err.message)
    }
  }

  const loadAudits = async () => {
    try {
      const data = await ticketApi.audits(ticketId)
      setAudits(data.audits)
    } catch (err) {
      console.error('加载审计轨迹失败', err)
    }
  }

  const refreshAll = async () => {
    await loadTicket()
    await loadAudits()
  }

  const goBack = () => {
    route('/tickets')
  }

  const handleEdit = () => {
    setEditing(true)
  }

  const handleSave = async () => {
    setLoading(true)
    try {
      await ticketApi.update(ticketId, editData)
      setEditing(false)
      await refreshAll()
    } catch (err) {
      alert(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async () => {
    if (!confirm('确定提交该投诉工单进行审核？')) return
    try {
      await ticketApi.submit(ticketId)
      await refreshAll()
    } catch (err) {
      alert(err.message)
    }
  }

  const handleReturn = async () => {
    if (!returnReason.trim()) {
      alert('请输入退回原因')
      return
    }
    try {
      await ticketApi.return(ticketId, returnReason)
      setShowReturnModal(false)
      setReturnReason('')
      await refreshAll()
    } catch (err) {
      alert(err.message)
    }
  }

  const handleResubmit = async () => {
    if (!confirm('确定重新提交该投诉工单？')) return
    try {
      await ticketApi.resubmit(ticketId)
      await refreshAll()
    } catch (err) {
      alert(err.message)
    }
  }

  const handleAuditPass = async () => {
    if (!confirm('确定审核通过？')) return
    try {
      await ticketApi.auditPass(ticketId)
      await refreshAll()
    } catch (err) {
      alert(err.message)
    }
  }

  const handleProcessSave = async () => {
    setLoading(true)
    try {
      await ticketApi.process(ticketId, editData)
      setEditing(false)
      await refreshAll()
    } catch (err) {
      alert(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleSubmitArchive = async () => {
    if (!confirm('确定提交归档？')) return
    try {
      await ticketApi.submitArchive(ticketId)
      await refreshAll()
    } catch (err) {
      alert(err.message)
    }
  }

  const handleArchive = async () => {
    if (!archiveRemark.trim()) {
      alert('请输入归档意见')
      return
    }
    try {
      await ticketApi.archive(ticketId, archiveRemark)
      setShowArchiveModal(false)
      setArchiveRemark('')
      await refreshAll()
    } catch (err) {
      alert(err.message)
    }
  }

  const canEdit = ticket && ticket.allowed_actions?.includes('edit')
  const canSubmit = ticket && ticket.allowed_actions?.includes('submit')
  const canReturn = ticket && ticket.allowed_actions?.includes('return')
  const canResubmit = ticket && ticket.allowed_actions?.includes('resubmit')
  const canAuditPass = ticket && ticket.allowed_actions?.includes('audit_pass')
  const canProcess = ticket && ticket.allowed_actions?.includes('process')
  const canSubmitArchive = ticket && ticket.allowed_actions?.includes('submit_archive')
  const canArchive = ticket && ticket.allowed_actions?.includes('archive')

  const modules = [
    { key: 'complaint', label: '乘客投诉' },
    { key: 'responsibility', label: '责任认定' },
    { key: 'reply', label: '回复归档' },
  ]

  if (!ticket) {
    return <div style={{ padding: 40, textAlign: 'center' }}>加载中...</div>
  }

  return (
    <div>
      <div class="back-link" onClick={goBack}>
        ← 返回投诉工单列表
      </div>

      <div class="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <h2 style={{ fontSize: 20, fontWeight: 600 }}>
              投诉工单 {ticket.ticket_no}
            </h2>
            <span class={`status-tag status-${ticket.status}`} style={{ fontSize: 14, padding: '4px 14px' }}>
              {ticket.status_label}
            </span>
            <span class={`warning-${ticket.warning_level}`}>
              ⚠ {ticket.warning_level_label}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button class="btn" onClick={refreshAll}>
              刷新
            </button>
            {(canEdit && activeModule === 'complaint') && (
              <>
                {!editing ? (
                  <button class="btn btn-primary" onClick={handleEdit}>
                    编辑
                  </button>
                ) : (
                  <>
                    <button class="btn" onClick={() => { setEditing(false); setEditData(ticket) }}>
                      取消
                    </button>
                    <button class="btn btn-primary" onClick={handleSave} disabled={loading}>
                      {loading ? '保存中...' : '保存'}
                    </button>
                  </>
                )}
              </>
            )}
            {(canProcess && activeModule === 'responsibility') && (
              <>
                {!editing ? (
                  <button class="btn btn-primary" onClick={() => { setEditing(true); setEditData(ticket) }}>
                    办理
                  </button>
                ) : (
                  <>
                    <button class="btn" onClick={() => { setEditing(false); setEditData(ticket) }}>
                      取消
                    </button>
                    <button class="btn btn-primary" onClick={handleProcessSave} disabled={loading}>
                      {loading ? '保存中...' : '保存办理结果'}
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      <div class="tab-bar">
        {modules.map((m) => (
          <div
            class={`tab ${activeModule === m.key ? 'active' : ''}`}
            onClick={() => setActiveModule(m.key)}
          >
            {m.label}
          </div>
        ))}
      </div>

      {activeModule === 'complaint' && (
        <ComplaintModule ticket={ticket} editing={editing} editData={editData} setEditData={setEditData} />
      )}

      {activeModule === 'responsibility' && (
        <ResponsibilityModule ticket={ticket} editing={editing} editData={editData} setEditData={setEditData} canProcess={canProcess} />
      )}

      {activeModule === 'reply' && (
        <ReplyModule ticket={ticket} editing={editing} editData={editData} setEditData={setEditData} canProcess={canProcess} />
      )}

      <div class="card" style={{ marginTop: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div class="card-title" style={{ marginBottom: 0, paddingBottom: 0, borderBottom: 'none' }}>
            操作按钮
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
          {canSubmit && (
            <button class="btn btn-primary" onClick={handleSubmit}>
              提交审核
            </button>
          )}
          {canReturn && (
            <button class="btn btn-warning" onClick={() => setShowReturnModal(true)}>
              退回补正
            </button>
          )}
          {canResubmit && (
            <button class="btn btn-primary" onClick={handleResubmit}>
              重新提交
            </button>
          )}
          {canAuditPass && (
            <button class="btn btn-success" onClick={handleAuditPass}>
              审核通过
            </button>
          )}
          {canSubmitArchive && (
            <button class="btn btn-primary" onClick={handleSubmitArchive}>
              提交归档
            </button>
          )}
          {canArchive && (
            <button class="btn btn-success" onClick={() => setShowArchiveModal(true)}>
              归档
            </button>
          )}
          {!canSubmit && !canReturn && !canResubmit && !canAuditPass && !canSubmitArchive && !canArchive && (
            <span style={{ color: '#999' }}>当前状态无可操作按钮</span>
          )}
        </div>
      </div>

      <div class="card">
        <div class="card-title">审计轨迹（投诉工单）</div>
        <div class="audit-trail">
          {audits.length === 0 ? (
            <div style={{ color: '#999', padding: 20, textAlign: 'center' }}>暂无操作记录</div>
          ) : (
            audits.map((audit) => (
              <div class="audit-item" key={audit.id}>
                <div class="audit-dot"></div>
                <div class="audit-content">
                  <div>
                    <strong>{audit.remark}</strong>
                    <span class="audit-operator">
                      {audit.operator_role} - {audit.operator}
                    </span>
                  </div>
                  {audit.old_status && audit.new_status && (
                    <div style={{ color: '#666', fontSize: 13, marginTop: 4 }}>
                      状态变更：{audit.old_status} → {audit.new_status}
                    </div>
                  )}
                  <div class="audit-time">{audit.created_at}</div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {showReturnModal && (
        <div class="modal-mask" onClick={() => setShowReturnModal(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <div class="modal-title">退回补正</div>
            <div class="form-group">
              <label>退回原因 <span class="required">*</span></label>
              <textarea
                value={returnReason}
                onInput={(e) => setReturnReason(e.target.value)}
                placeholder="请输入退回原因..."
                rows={4}
              />
            </div>
            <div class="modal-footer">
              <button class="btn" onClick={() => setShowReturnModal(false)}>
                取消
              </button>
              <button class="btn btn-warning" onClick={handleReturn}>
                确认退回
              </button>
            </div>
          </div>
        </div>
      )}

      {showArchiveModal && (
        <div class="modal-mask" onClick={() => setShowArchiveModal(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <div class="modal-title">归档投诉工单</div>
            <div class="form-group">
              <label>归档意见 <span class="required">*</span></label>
              <textarea
                value={archiveRemark}
                onInput={(e) => setArchiveRemark(e.target.value)}
                placeholder="请输入归档意见..."
                rows={4}
              />
            </div>
            <div class="modal-footer">
              <button class="btn" onClick={() => setShowArchiveModal(false)}>
                取消
              </button>
              <button class="btn btn-success" onClick={handleArchive}>
                确认归档
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function ComplaintModule({ ticket, editing, editData, setEditData }) {
  const updateField = (field, value) => {
    setEditData({ ...editData, [field]: value })
  }

  return (
    <div class="module-section">
      <div class="module-header">
        <div class="module-title">乘客投诉信息</div>
        <span style={{ color: '#999', fontSize: 12 }}>
          创建时间：{ticket.created_at}
        </span>
      </div>
      <div class="module-body">
        <div class="info-grid">
          <div class="info-item">
            <div class="label">工单号</div>
            <div class="value">{ticket.ticket_no}</div>
          </div>
          <div class="info-item">
            <div class="label">投诉类型</div>
            <div class="value">{ticket.complaint_type_label}</div>
          </div>
          <div class="info-item">
            <div class="label">乘客姓名</div>
            {editing ? (
              <input
                value={editData.passenger_name || ''}
                onInput={(e) => updateField('passenger_name', e.target.value)}
              />
            ) : (
              <div class="value">{ticket.passenger_name}</div>
            )}
          </div>
          <div class="info-item">
            <div class="label">乘客电话</div>
            {editing ? (
              <input
                value={editData.passenger_phone || ''}
                onInput={(e) => updateField('passenger_phone', e.target.value)}
              />
            ) : (
              <div class="value">{ticket.passenger_phone}</div>
            )}
          </div>
          <div class="info-item">
            <div class="label">公交线路</div>
            {editing ? (
              <input
                value={editData.bus_line || ''}
                onInput={(e) => updateField('bus_line', e.target.value)}
              />
            ) : (
              <div class="value">{ticket.bus_line}</div>
            )}
          </div>
          <div class="info-item">
            <div class="label">预警等级</div>
            {editing ? (
              <select
                value={editData.warning_level || 'normal'}
                onChange={(e) => updateField('warning_level', e.target.value)}
              >
                <option value="normal">普通</option>
                <option value="high">高</option>
                <option value="urgent">紧急</option>
              </select>
            ) : (
              <div class="value">
                <span class={`warning-${ticket.warning_level}`}>
                  {ticket.warning_level_label}
                </span>
              </div>
            )}
          </div>
          <div class="info-item">
            <div class="label">责任人</div>
            {editing ? (
              <input
                value={editData.responsible_person || ''}
                onInput={(e) => updateField('responsible_person', e.target.value)}
              />
            ) : (
              <div class="value">{ticket.responsible_person || '-'}</div>
            )}
          </div>
          <div class="info-item">
            <div class="label">截止时间</div>
            {editing ? (
              <input
                type="date"
                value={editData.deadline || ''}
                onInput={(e) => updateField('deadline', e.target.value)}
              />
            ) : (
              <div class="value">{ticket.deadline || '-'}</div>
            )}
          </div>
        </div>
        <div style={{ marginTop: 16 }}>
          <div class="info-item">
            <div class="label">投诉内容</div>
            {editing ? (
              <textarea
                value={editData.complaint_content || ''}
                onInput={(e) => updateField('complaint_content', e.target.value)}
                rows={4}
                style={{ width: '100%' }}
              />
            ) : (
              <div class="value" style={{ whiteSpace: 'pre-wrap' }}>
                {ticket.complaint_content}
              </div>
            )}
          </div>
        </div>

        {ticket.is_returned && ticket.return_reason && (
          <div style={{ marginTop: 16, padding: 12, background: '#fff1f0', borderRadius: 6 }}>
            <div style={{ color: '#ff4d4f', fontWeight: 600, marginBottom: 6 }}>
              退回原因
            </div>
            <div style={{ color: '#666' }}>{ticket.return_reason}</div>
          </div>
        )}

        {ticket.resubmit_count > 0 && (
          <div style={{ marginTop: 12, color: '#fa8c16', fontSize: 13 }}>
            重新提交次数：{ticket.resubmit_count} 次
          </div>
        )}
      </div>
    </div>
  )
}

function ResponsibilityModule({ ticket, editing, editData, setEditData, canProcess }) {
  const updateField = (field, value) => {
    setEditData({ ...editData, [field]: value })
  }

  const isEditable = editing && canProcess

  return (
    <div class="module-section">
      <div class="module-header">
        <div class="module-title">责任认定</div>
        {!ticket.responsibility_determination && (
          <span style={{ color: '#ff4d4f', fontSize: 12 }}>信息不齐，工单停在原队列</span>
        )}
      </div>
      <div class="module-body">
        <div class="info-grid">
          <div class="info-item">
            <div class="label">责任认定</div>
            {isEditable ? (
              <textarea
                value={editData.responsibility_determination || ''}
                onInput={(e) => updateField('responsibility_determination', e.target.value)}
                rows={3}
                style={{ width: '100%' }}
                placeholder="请填写责任认定结果..."
              />
            ) : (
              <div class="value" style={{ whiteSpace: 'pre-wrap' }}>
                {ticket.responsibility_determination || '暂无'}
              </div>
            )}
          </div>
          <div class="info-item">
            <div class="label">责任人</div>
            {isEditable ? (
              <input
                value={editData.responsibility_person || ''}
                onInput={(e) => updateField('responsibility_person', e.target.value)}
                placeholder="请填写具体责任人"
              />
            ) : (
              <div class="value">{ticket.responsibility_person || '暂无'}</div>
            )}
          </div>
        </div>

        {(!ticket.responsibility_determination || !ticket.responsibility_person) && (
          <div style={{ marginTop: 12, padding: 12, background: '#fffbe6', borderRadius: 6, fontSize: 13, color: '#fa8c16' }}>
            ⚠ 提示：责任认定和责任人信息不齐时，投诉工单将停在原队列，无法进入下一环节
          </div>
        )}
      </div>
    </div>
  )
}

function ReplyModule({ ticket, editing, editData, setEditData, canProcess }) {
  const updateField = (field, value) => {
    setEditData({ ...editData, [field]: value })
  }

  const isEditable = editing && canProcess

  return (
    <div class="module-section">
      <div class="module-header">
        <div class="module-title">回复归档</div>
        {!ticket.reply_content && (
          <span style={{ color: '#ff4d4f', fontSize: 12 }}>信息不齐，无法归档</span>
        )}
      </div>
      <div class="module-body">
        <div class="info-item" style={{ marginBottom: 16 }}>
          <div class="label">回复内容</div>
          {isEditable ? (
            <textarea
              value={editData.reply_content || ''}
              onInput={(e) => updateField('reply_content', e.target.value)}
              rows={5}
              style={{ width: '100%' }}
              placeholder="请填写回复内容..."
            />
          ) : (
            <div class="value" style={{ whiteSpace: 'pre-wrap' }}>
              {ticket.reply_content || '暂无'}
            </div>
          )}
        </div>

        {ticket.reply_time && (
          <div class="info-item" style={{ marginBottom: 16 }}>
            <div class="label">回复时间</div>
            <div class="value">{ticket.reply_time}</div>
          </div>
        )}

        {ticket.archive_remark && (
          <div class="info-item" style={{ marginBottom: 16 }}>
            <div class="label">归档意见</div>
            <div class="value" style={{ whiteSpace: 'pre-wrap' }}>
              {ticket.archive_remark}
            </div>
          </div>
        )}

        {ticket.archive_time && (
          <div class="info-item">
            <div class="label">归档时间</div>
            <div class="value">{ticket.archive_time}</div>
          </div>
        )}

        {!ticket.reply_content && (
          <div style={{ marginTop: 12, padding: 12, background: '#fffbe6', borderRadius: 6, fontSize: 13, color: '#fa8c16' }}>
            ⚠ 提示：回复内容不齐时，投诉工单无法进入归档环节
          </div>
        )}
      </div>
    </div>
  )
}

export default TicketDetail
