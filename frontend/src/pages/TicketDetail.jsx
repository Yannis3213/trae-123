import { useState, useEffect } from 'preact/hooks'
import { route } from 'preact-router'
import { ticketApi } from '../api/index.js'
import { useAuth } from '../context/auth.jsx'

const STATUS_LABELS = {
  pending_submit: '待提交', pending_audit: '待审核', returned: '已退回',
  resubmitted: '重新提交', processing: '办理中', pending_archive: '待归档', archived: '已归档',
}

function TicketDetail(props) {
  const { user } = useAuth()
  const [ticket, setTicket] = useState(null)
  const [audits, setAudits] = useState([])
  const [suppDetails, setSuppDetails] = useState([])
  const [ticketBatches, setTicketBatches] = useState([])
  const [activeModule, setActiveModule] = useState('complaint')
  const [supplementing, setSupplementing] = useState(false)
  const [suppData, setSuppData] = useState({})
  const [showReturnModal, setShowReturnModal] = useState(false)
  const [returnReason, setReturnReason] = useState('')
  const [showArchiveModal, setShowArchiveModal] = useState(false)
  const [archiveRemark, setArchiveRemark] = useState('')
  const [loading, setLoading] = useState(false)
  const [suppMsg, setSuppMsg] = useState('')
  const [showSuppDiff, setShowSuppDiff] = useState(false)
  const [showBatchList, setShowBatchList] = useState(false)

  const ticketId = props.id

  useEffect(() => {
    loadTicket()
    loadAudits()
    loadSuppDetails()
    loadTicketBatches()
  }, [ticketId])

  const loadTicket = async () => {
    try {
      const data = await ticketApi.get(ticketId)
      setTicket(data.ticket)
      setSuppData(data.ticket)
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

  const loadSuppDetails = async () => {
    try {
      const data = await ticketApi.supplementDetails(ticketId)
      setSuppDetails(data.details)
    } catch (err) {
      console.error('加载补正明细失败', err)
    }
  }

  const loadTicketBatches = async () => {
    try {
      const data = await ticketApi.ticketBatches(ticketId)
      setTicketBatches(data.batches || [])
    } catch (err) {
      console.error('加载关联批次失败', err)
    }
  }

  const refreshAll = async () => {
    await loadTicket()
    await loadAudits()
    await loadSuppDetails()
    await loadTicketBatches()
  }

  const goBack = () => route('/tickets')

  const handleSupplement = () => {
    setSupplementing(true)
    setSuppData({ ...ticket })
    setSuppMsg('')
  }

  const handleSuppSave = async () => {
    setLoading(true)
    setSuppMsg('')
    try {
      const result = await ticketApi.supplement(ticketId, suppData)
      setSupplementing(false)
      setSuppMsg(`补正成功：${result.changed_fields?.join('、') || '已更新'}，投诉工单状态停在原队列（${result.status_label}）`)
      await refreshAll()
    } catch (err) {
      alert(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async () => {
    if (!confirm('确定提交该投诉工单进行审核？')) return
    try { await ticketApi.submit(ticketId); await refreshAll() }
    catch (err) { alert(err.message) }
  }

  const handleReturn = async () => {
    if (!returnReason.trim()) { alert('请输入退回原因'); return }
    try {
      await ticketApi.return(ticketId, returnReason)
      setShowReturnModal(false); setReturnReason(''); await refreshAll()
    } catch (err) { alert(err.message) }
  }

  const handleResubmit = async () => {
    if (!confirm('确定重新提交该投诉工单？')) return
    try { await ticketApi.resubmit(ticketId); await refreshAll() }
    catch (err) { alert(err.message) }
  }

  const handleAuditPass = async () => {
    if (!confirm('确定审核通过？')) return
    try { await ticketApi.auditPass(ticketId); await refreshAll() }
    catch (err) { alert(err.message) }
  }

  const handleProcessSave = async () => {
    setLoading(true)
    try { await ticketApi.process(ticketId, suppData); setSupplementing(false); await refreshAll() }
    catch (err) { alert(err.message) } finally { setLoading(false) }
  }

  const handleSubmitArchive = async () => {
    if (!confirm('确定提交归档？')) return
    try { await ticketApi.submitArchive(ticketId); await refreshAll() }
    catch (err) { alert(err.message) }
  }

  const handleArchive = async () => {
    if (!archiveRemark.trim()) { alert('请输入归档意见'); return }
    try {
      await ticketApi.archive(ticketId, archiveRemark)
      setShowArchiveModal(false); setArchiveRemark(''); await refreshAll()
    } catch (err) { alert(err.message) }
  }

  if (!ticket) {
    return <div style={{ padding: 40, textAlign: 'center' }}>加载中...</div>
  }

  const canEdit = ticket.allowed_actions?.includes('edit')
  const canSubmit = ticket.allowed_actions?.includes('submit')
  const canReturn = ticket.allowed_actions?.includes('return')
  const canResubmit = ticket.allowed_actions?.includes('resubmit')
  const canAuditPass = ticket.allowed_actions?.includes('audit_pass')
  const canProcess = ticket.allowed_actions?.includes('process')
  const canSubmitArchive = ticket.allowed_actions?.includes('submit_archive')
  const canArchive = ticket.allowed_actions?.includes('archive')
  const canSupplement = (ticket.supplement_fields?.length || 0) > 0

  const suppFieldsForModule = (moduleKey) => {
    if (!ticket.supplement_fields) return []
    const moduleFieldMap = {
      complaint: ['passenger_name', 'passenger_phone', 'bus_line', 'complaint_type',
                   'complaint_content', 'responsible_person', 'deadline', 'warning_level'],
      responsibility: ['responsibility_determination', 'responsibility_person'],
      reply: ['reply_content', 'archive_remark'],
    }
    return ticket.supplement_fields.filter((f) => (moduleFieldMap[moduleKey] || []).includes(f))
  }

  const modules = [
    { key: 'complaint', label: '乘客投诉' },
    { key: 'responsibility', label: '责任认定' },
    { key: 'reply', label: '回复归档' },
  ]

  return (
    <div>
      <div class="back-link" onClick={goBack}>← 返回投诉工单列表</div>

      <div class="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <h2 style={{ fontSize: 20, fontWeight: 600 }}>投诉工单 {ticket.ticket_no}</h2>
            <span class={`status-tag status-${ticket.status}`} style={{ fontSize: 14, padding: '4px 14px' }}>
              {ticket.status_label}
            </span>
            <span class={`warning-${ticket.warning_level}`}>⚠ {ticket.warning_level_label}</span>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button class="btn" onClick={refreshAll}>刷新</button>
            {ticketBatches.length > 0 && (
              <button class="btn" onClick={() => setShowBatchList(!showBatchList)}>
                {showBatchList ? '隐藏关联批次' : '关联批次'} ({ticketBatches.length})
              </button>
            )}
            {suppDetails.length > 0 && (
              <button class="btn" onClick={() => setShowSuppDiff(!showSuppDiff)}>
                {showSuppDiff ? '隐藏补正差异' : '查看补正差异'} ({suppDetails.length})
              </button>
            )}
            {canSupplement && !supplementing && (
              <button class="btn btn-primary" onClick={handleSupplement}>补正</button>
            )}
            {supplementing && (
              <>
                <button class="btn" onClick={() => { setSupplementing(false); setSuppData(ticket); setSuppMsg('') }}>取消补正</button>
                <button class="btn btn-primary" onClick={handleSuppSave} disabled={loading}>
                  {loading ? '保存中...' : '保存补正'}
                </button>
              </>
            )}
            {canProcess && !supplementing && (
              <button class="btn btn-primary" onClick={() => { setSupplementing(true); setSuppData({ ...ticket }); setSuppMsg('') }}>办理</button>
            )}
            {canProcess && supplementing && (
              <>
                <button class="btn" onClick={() => { setSupplementing(false); setSuppData(ticket); setSuppMsg('') }}>取消</button>
                <button class="btn btn-primary" onClick={handleProcessSave} disabled={loading}>
                  {loading ? '保存中...' : '保存办理结果'}
                </button>
              </>
            )}
          </div>
        </div>

        {showBatchList && ticketBatches.length > 0 && (
          <div style={{ marginTop: 16, padding: 16, background: '#e6f7ff', borderRadius: 6, border: '1px solid #91d5ff' }}>
            <div style={{ fontWeight: 600, color: '#1890ff', marginBottom: 12 }}>
              🔗 关联批次审计 - 共 {ticketBatches.length} 个批次
            </div>
            <div style={{ maxHeight: 400, overflowY: 'auto' }}>
              {ticketBatches.map((b) => (
                <div key={b.batch_id} style={{ padding: 12, background: '#fff', borderRadius: 4, marginBottom: 10, border: '1px solid #d9d9d9' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <div>
                      <span style={{ fontWeight: 600 }}>批次号：</span>
                      <span style={{ color: '#1890ff', fontFamily: 'monospace' }}>{b.batch_id}</span>
                      <span style={{ marginLeft: 12, padding: '2px 8px', borderRadius: 4, background: '#f0f5ff', color: '#1890ff', fontSize: 12 }}>
                        {b.operation_type_label}
                      </span>
                    </div>
                    <button
                      class="btn btn-sm"
                      onClick={() => route(`/batch-result?type=${b.operation_type}&batch_id=${b.batch_id}`)}
                    >
                      查看批次结果 →
                    </button>
                  </div>
                  <div style={{ display: 'flex', gap: 24, color: '#666', fontSize: 13, marginBottom: 8 }}>
                    <span>操作人：{b.operator_role} - {b.operator}</span>
                    <span>时间：{b.batch_time}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 16, fontSize: 13 }}>
                    <span>总计：<b>{b.total_count}</b> 条</span>
                    <span style={{ color: '#52c41a' }}>成功：<b>{b.success_count}</b> 条</span>
                    <span style={{ color: '#ff4d4f' }}>失败：<b>{b.failed_count}</b> 条</span>
                  </div>
                  {b.details && b.details.length > 0 && (
                    <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px dashed #e8e8e8' }}>
                      <div style={{ fontSize: 12, color: '#999', marginBottom: 6 }}>本批次明细：</div>
                      {b.details.map((d) => (
                        <div key={d.id} style={{ fontSize: 12, padding: 4, display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ color: d.success ? '#52c41a' : '#ff4d4f' }}>
                            {d.success ? '✓' : '✗'}
                          </span>
                          <span>{d.ticket_no}</span>
                          <span class={`status-tag status-${d.old_status}`} style={{ fontSize: 11, padding: '1px 6px' }}>
                            {d.old_status_label}
                          </span>
                          <span style={{ color: '#1890ff' }}>→</span>
                          <span class={`status-tag status-${d.new_status}`} style={{ fontSize: 11, padding: '1px 6px' }}>
                            {d.new_status_label}
                          </span>
                          {d.fail_reason && <span style={{ color: '#ff4d4f' }}>失败原因：{d.fail_reason}</span>}
                          {d.ticket_id == ticketId && d.latest_warning && (
                            <span style={{ color: d.latest_warning.is_overdue ? '#ff4d4f' : '#fa8c16', marginLeft: 'auto' }}>
                              {d.latest_warning.is_overdue ? '🚨' : '⏰'} {d.latest_warning.warning_message}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {ticket.warnings && ticket.warnings.length > 0 && (
          <div style={{ marginTop: 16, padding: 12, background: ticket.warnings[0].is_overdue ? '#fff1f0' : '#fffbe6', borderRadius: 6, border: ticket.warnings[0].is_overdue ? '1px solid #ffa39e' : '1px solid #ffe58f' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
              <span style={{ fontSize: 18 }}>{ticket.warnings[0].is_overdue ? '🚨' : '⏰'}</span>
              <div>
                <div style={{ fontWeight: 600, color: ticket.warnings[0].is_overdue ? '#ff4d4f' : '#fa8c16', marginBottom: 4 }}>
                  {ticket.warnings[0].is_overdue ? '时限预警 - 已逾期' : '时限预警 - 即将到期'}
                </div>
                <div style={{ color: '#666', fontSize: 13 }}>
                  {ticket.warnings[0].warning_message}
                  {ticket.warnings[0].days_overdue > 0 && <span style={{ marginLeft: 8, color: '#ff4d4f', fontWeight: 600 }}>逾期 {ticket.warnings[0].days_overdue} 天</span>}
                </div>
                <div style={{ color: '#999', fontSize: 12, marginTop: 4 }}>
                  触发时间：{ticket.warnings[0].triggered_at} | 预警等级：{ticket.warnings[0].warning_level_label}
                </div>
              </div>
            </div>
          </div>
        )}

        {showSuppDiff && suppDetails.length > 0 && (
          <div style={{ marginTop: 16, padding: 16, background: '#f6ffed', borderRadius: 6, border: '1px solid #b7eb8f' }}>
            <div style={{ fontWeight: 600, color: '#389e0d', marginBottom: 12 }}>📋 补正历史 - 字段差异对比</div>
            <div style={{ maxHeight: 300, overflowY: 'auto' }}>
              {suppDetails.map((sd) => (
                <div key={sd.id} style={{ padding: 10, background: '#fff', borderRadius: 4, marginBottom: 8, border: '1px solid #e8e8e8' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <span style={{ fontWeight: 600, color: '#1890ff' }}>{sd.field_label}</span>
                    <span style={{ color: '#999', fontSize: 12 }}>
                      {sd.operator_role} - {sd.operator} | {sd.created_at}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 16, alignItems: 'center', fontSize: 13 }}>
                    <div style={{ flex: 1, padding: 8, background: '#fff1f0', borderRadius: 4 }}>
                      <div style={{ color: '#ff4d4f', fontSize: 11, marginBottom: 2 }}>变更前</div>
                      <div style={{ color: '#666' }}>{sd.old_value || '(空)'}</div>
                    </div>
                    <div style={{ fontSize: 18, color: '#1890ff' }}>→</div>
                    <div style={{ flex: 1, padding: 8, background: '#f6ffed', borderRadius: 4 }}>
                      <div style={{ color: '#52c41a', fontSize: 11, marginBottom: 2 }}>变更后</div>
                      <div style={{ color: '#333' }}>{sd.new_value || '(空)'}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {suppMsg && (
          <div style={{ marginTop: 12, padding: 10, background: '#e6f7ff', borderRadius: 6, color: '#1890ff', fontSize: 13 }}>
            ✅ {suppMsg}
          </div>
        )}
      </div>

      <div class="tab-bar">
        {modules.map((m) => (
          <div class={`tab ${activeModule === m.key ? 'active' : ''}`} onClick={() => setActiveModule(m.key)}>
            {m.label}
            {suppFieldsForModule(m.key).length > 0 && supplementing && (
              <span style={{ marginLeft: 4, fontSize: 11, color: '#fa8c16' }}>可补正</span>
            )}
          </div>
        ))}
      </div>

      {activeModule === 'complaint' && (
        <ComplaintModule ticket={ticket} supplementing={supplementing} suppData={suppData} setSuppData={setSuppData}
          canSupp={suppFieldsForModule('complaint')} canEdit={canEdit} />
      )}
      {activeModule === 'responsibility' && (
        <ResponsibilityModule ticket={ticket} supplementing={supplementing} suppData={suppData} setSuppData={setSuppData}
          canSupp={suppFieldsForModule('responsibility')} />
      )}
      {activeModule === 'reply' && (
        <ReplyModule ticket={ticket} supplementing={supplementing} suppData={suppData} setSuppData={setSuppData}
          canSupp={suppFieldsForModule('reply')} />
      )}

      <div class="card" style={{ marginTop: 20 }}>
        <div class="card-title">操作按钮</div>
        <div style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
          {canSubmit && <button class="btn btn-primary" onClick={handleSubmit}>提交审核</button>}
          {canReturn && <button class="btn btn-warning" onClick={() => setShowReturnModal(true)}>退回补正</button>}
          {canResubmit && <button class="btn btn-primary" onClick={handleResubmit}>重新提交</button>}
          {canAuditPass && <button class="btn btn-success" onClick={handleAuditPass}>审核通过</button>}
          {canSubmitArchive && <button class="btn btn-primary" onClick={handleSubmitArchive}>提交归档</button>}
          {canArchive && <button class="btn btn-success" onClick={() => setShowArchiveModal(true)}>归档</button>}
          {!canSubmit && !canReturn && !canResubmit && !canAuditPass && !canSubmitArchive && !canArchive && (
            <span style={{ color: '#999' }}>当前身份无可操作按钮</span>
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
                <div class={`audit-dot ${audit.action === 'supplement' ? '' : ''}`}
                  style={audit.action === 'supplement' ? { background: '#faad14' } : {}}></div>
                <div class="audit-content">
                  <div>
                    <strong>{audit.remark}</strong>
                    <span class="audit-operator">{audit.operator_role} - {audit.operator}</span>
                  </div>
                  {audit.old_status && audit.new_status && audit.old_status !== audit.new_status && (
                    <div style={{ color: '#666', fontSize: 13, marginTop: 4 }}>
                      状态变更：{audit.old_status_label || audit.old_status} → {audit.new_status_label || audit.new_status}
                    </div>
                  )}
                  {audit.old_status && audit.new_status && audit.old_status === audit.new_status && (
                    <div style={{ color: '#fa8c16', fontSize: 13, marginTop: 4 }}>
                      状态不变：{audit.new_status_label || audit.new_status}（停在原队列）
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
              <textarea value={returnReason} onInput={(e) => setReturnReason(e.target.value)} placeholder="请输入退回原因..." rows={4} />
            </div>
            <div class="modal-footer">
              <button class="btn" onClick={() => setShowReturnModal(false)}>取消</button>
              <button class="btn btn-warning" onClick={handleReturn}>确认退回</button>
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
              <textarea value={archiveRemark} onInput={(e) => setArchiveRemark(e.target.value)} placeholder="请输入归档意见..." rows={4} />
            </div>
            <div class="modal-footer">
              <button class="btn" onClick={() => setShowArchiveModal(false)}>取消</button>
              <button class="btn btn-success" onClick={handleArchive}>确认归档</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function ComplaintModule({ ticket, supplementing, suppData, setSuppData, canSupp, canEdit }) {
  const updateField = (field, value) => setSuppData({ ...suppData, [field]: value })

  const isEditable = (field) => {
    if (supplementing && canSupp.includes(field)) return true
    return false
  }

  return (
    <div class="module-section">
      <div class="module-header">
        <div class="module-title">乘客投诉信息</div>
        <span style={{ color: '#999', fontSize: 12 }}>创建时间：{ticket.created_at}</span>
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
            <div class="label">乘客姓名 {canSupp.includes('passenger_name') && supplementing && <span class="required">*</span>}</div>
            {isEditable('passenger_name') ? (
              <input value={suppData.passenger_name || ''} onInput={(e) => updateField('passenger_name', e.target.value)} />
            ) : <div class="value">{ticket.passenger_name}</div>}
          </div>
          <div class="info-item">
            <div class="label">乘客电话 {canSupp.includes('passenger_phone') && supplementing && <span class="required">*</span>}</div>
            {isEditable('passenger_phone') ? (
              <input value={suppData.passenger_phone || ''} onInput={(e) => updateField('passenger_phone', e.target.value)} />
            ) : <div class="value">{ticket.passenger_phone}</div>}
          </div>
          <div class="info-item">
            <div class="label">公交线路</div>
            {isEditable('bus_line') ? (
              <input value={suppData.bus_line || ''} onInput={(e) => updateField('bus_line', e.target.value)} />
            ) : <div class="value">{ticket.bus_line}</div>}
          </div>
          <div class="info-item">
            <div class="label">预警等级</div>
            {isEditable('warning_level') ? (
              <select value={suppData.warning_level || 'normal'} onChange={(e) => updateField('warning_level', e.target.value)}>
                <option value="normal">普通</option><option value="high">高</option><option value="urgent">紧急</option>
              </select>
            ) : <div class="value"><span class={`warning-${ticket.warning_level}`}>{ticket.warning_level_label}</span></div>}
          </div>
          <div class="info-item">
            <div class="label">责任人</div>
            {isEditable('responsible_person') ? (
              <input value={suppData.responsible_person || ''} onInput={(e) => updateField('responsible_person', e.target.value)} />
            ) : <div class="value">{ticket.responsible_person || '-'}</div>}
          </div>
          <div class="info-item">
            <div class="label">截止时间</div>
            {isEditable('deadline') ? (
              <input type="date" value={suppData.deadline || ''} onInput={(e) => updateField('deadline', e.target.value)} />
            ) : <div class="value">{ticket.deadline || '-'}</div>}
          </div>
        </div>
        <div style={{ marginTop: 16 }}>
          <div class="info-item">
            <div class="label">投诉内容</div>
            {isEditable('complaint_content') ? (
              <textarea value={suppData.complaint_content || ''} onInput={(e) => updateField('complaint_content', e.target.value)} rows={4} style={{ width: '100%' }} />
            ) : <div class="value" style={{ whiteSpace: 'pre-wrap' }}>{ticket.complaint_content}</div>}
          </div>
        </div>

        {ticket.is_returned && ticket.return_reason && (
          <div style={{ marginTop: 16, padding: 12, background: '#fff1f0', borderRadius: 6 }}>
            <div style={{ color: '#ff4d4f', fontWeight: 600, marginBottom: 6 }}>退回原因</div>
            <div style={{ color: '#666' }}>{ticket.return_reason}</div>
          </div>
        )}
        {ticket.resubmit_count > 0 && (
          <div style={{ marginTop: 12, color: '#fa8c16', fontSize: 13 }}>重新提交次数：{ticket.resubmit_count} 次</div>
        )}
      </div>
    </div>
  )
}

function ResponsibilityModule({ ticket, supplementing, suppData, setSuppData, canSupp }) {
  const updateField = (field, value) => setSuppData({ ...suppData, [field]: value })

  const isEditable = (field) => supplementing && canSupp.includes(field)

  return (
    <div class="module-section">
      <div class="module-header">
        <div class="module-title">责任认定</div>
        {!ticket.responsibility_determination || !ticket.responsibility_person ? (
          <span style={{ color: '#ff4d4f', fontSize: 12 }}>
            信息不齐，工单停在原队列
            {canSupp.length > 0 && <span style={{ color: '#1890ff', marginLeft: 8 }}>点击「补正」可补充</span>}
          </span>
        ) : null}
      </div>
      <div class="module-body">
        <div class="info-grid">
          <div class="info-item">
            <div class="label">责任认定 {canSupp.includes('responsibility_determination') && supplementing && <span class="required">*</span>}</div>
            {isEditable('responsibility_determination') ? (
              <textarea value={suppData.responsibility_determination || ''} onInput={(e) => updateField('responsibility_determination', e.target.value)}
                rows={3} style={{ width: '100%' }} placeholder="请填写责任认定结果..." />
            ) : (
              <div class="value" style={{ whiteSpace: 'pre-wrap' }}>{ticket.responsibility_determination || '暂无'}</div>
            )}
          </div>
          <div class="info-item">
            <div class="label">责任人 {canSupp.includes('responsibility_person') && supplementing && <span class="required">*</span>}</div>
            {isEditable('responsibility_person') ? (
              <input value={suppData.responsibility_person || ''} onInput={(e) => updateField('responsibility_person', e.target.value)} placeholder="请填写具体责任人" />
            ) : (
              <div class="value">{ticket.responsibility_person || '暂无'}</div>
            )}
          </div>
        </div>

        {(!ticket.responsibility_determination || !ticket.responsibility_person) && (
          <div style={{ marginTop: 12, padding: 12, background: '#fffbe6', borderRadius: 6, fontSize: 13, color: '#fa8c16' }}>
            ⚠ 提示：责任认定和责任人信息不齐时，投诉工单将停在原队列，无法进入下一环节
            {canSupp.length > 0 && <span style={{ display: 'block', marginTop: 4, color: '#1890ff' }}>💡 当前身份可补正此模块，请点击「补正」按钮</span>}
          </div>
        )}
      </div>
    </div>
  )
}

function ReplyModule({ ticket, supplementing, suppData, setSuppData, canSupp }) {
  const updateField = (field, value) => setSuppData({ ...suppData, [field]: value })

  const isEditable = (field) => supplementing && canSupp.includes(field)

  return (
    <div class="module-section">
      <div class="module-header">
        <div class="module-title">回复归档</div>
        {!ticket.reply_content ? (
          <span style={{ color: '#ff4d4f', fontSize: 12 }}>
            信息不齐，无法归档
            {canSupp.includes('reply_content') && <span style={{ color: '#1890ff', marginLeft: 8 }}>点击「补正/办理」可补充</span>}
          </span>
        ) : null}
      </div>
      <div class="module-body">
        <div class="info-item" style={{ marginBottom: 16 }}>
          <div class="label">回复内容 {canSupp.includes('reply_content') && supplementing && <span class="required">*</span>}</div>
          {isEditable('reply_content') ? (
            <textarea value={suppData.reply_content || ''} onInput={(e) => updateField('reply_content', e.target.value)}
              rows={5} style={{ width: '100%' }} placeholder="请填写回复内容..." />
          ) : (
            <div class="value" style={{ whiteSpace: 'pre-wrap' }}>{ticket.reply_content || '暂无'}</div>
          )}
        </div>

        {ticket.reply_time && (
          <div class="info-item" style={{ marginBottom: 16 }}>
            <div class="label">回复时间</div>
            <div class="value">{ticket.reply_time}</div>
          </div>
        )}

        <div class="info-item" style={{ marginBottom: 16 }}>
          <div class="label">归档意见 {canSupp.includes('archive_remark') && supplementing && <span class="required">*</span>}</div>
          {isEditable('archive_remark') ? (
            <textarea value={suppData.archive_remark || ''} onInput={(e) => updateField('archive_remark', e.target.value)}
              rows={3} style={{ width: '100%' }} placeholder="请填写归档意见..." />
          ) : (
            ticket.archive_remark ? (
              <div class="value" style={{ whiteSpace: 'pre-wrap' }}>{ticket.archive_remark}</div>
            ) : <div class="value" style={{ color: '#999' }}>暂无</div>
          )}
        </div>

        {ticket.archive_time && (
          <div class="info-item">
            <div class="label">归档时间</div>
            <div class="value">{ticket.archive_time}</div>
          </div>
        )}

        {!ticket.reply_content && (
          <div style={{ marginTop: 12, padding: 12, background: '#fffbe6', borderRadius: 6, fontSize: 13, color: '#fa8c16' }}>
            ⚠ 提示：回复内容不齐时，投诉工单无法进入归档环节
            {canSupp.includes('reply_content') && <span style={{ display: 'block', marginTop: 4, color: '#1890ff' }}>💡 当前身份可补正回复内容，请点击「补正」或「办理」按钮</span>}
          </div>
        )}
      </div>
    </div>
  )
}

export default TicketDetail
