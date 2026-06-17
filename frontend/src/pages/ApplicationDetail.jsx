import { createSignal, onMount, Show, createMemo } from 'solid-js'
import { api, getStatusDisplay, evidenceTypeMap, formatDate } from '../api.js'

export default function ApplicationDetail({ id, user, onBack }) {
  const [application, setApplication] = createSignal(null)
  const [records, setRecords] = createSignal([])
  const [attachments, setAttachments] = createSignal([])
  const [auditNotes, setAuditNotes] = createSignal([])
  const [activeTab, setActiveTab] = createSignal('info')
  const [loading, setLoading] = createSignal(true)
  const [showActionModal, setShowActionModal] = createSignal(null)
  const [actionRemark, setActionRemark] = createSignal('')
  const [actionReason, setActionReason] = createSignal('')
  const [newAuditNote, setNewAuditNote] = createSignal('')
  const [uploadFileName, setUploadFileName] = createSignal('')
  const [uploadFileType, setUploadFileType] = createSignal('')
  const [uploadEvidenceType, setUploadEvidenceType] = createSignal('document')
  const [uploadDescription, setUploadDescription] = createSignal('')
  const [exceptionEditMode, setExceptionEditMode] = createSignal(false)
  const [exceptionText, setExceptionText] = createSignal('')
  const [editFormData, setEditFormData] = createSignal({
    title: '',
    borrower_library: '',
    lender_library: '',
    book_title: '',
    book_author: '',
    isbn: '',
    expected_return_date: ''
  })

  const loadData = async () => {
    setLoading(true)
    try {
      const [app, rec, att, audit] = await Promise.all([
        api.getApplication(id),
        api.listRecords(id),
        api.listAttachments(id),
        api.listAuditNotes(id)
      ])
      setApplication(app)
      setRecords(rec || [])
      setAttachments(att || [])
      setAuditNotes(audit || [])
      setEditFormData({
        title: app.title,
        borrower_library: app.borrower_library,
        lender_library: app.lender_library,
        book_title: app.book_title,
        book_author: app.book_author,
        isbn: app.isbn || '',
        expected_return_date: app.expected_return_date || ''
      })
      setExceptionText(app.exception_reason || '')
    } finally {
      setLoading(false)
    }
  }

  onMount(() => {
    loadData()
  })

  const app = () => application()
  const statusDisp = createMemo(() => getStatusDisplay(app()))
  const isOwner = createMemo(() => user.id === app()?.created_by)
  const isReadOnly = createMemo(() =>
    app()?.is_archived || app()?.flow_phase === 'archived' || app()?.flow_phase === 'reviewed'
  )

  const canEditDraft = createMemo(() =>
    !isReadOnly() && user.role === 'registrar' && isOwner() &&
    (app()?.flow_phase === 'draft' || app()?.flow_phase === 'correction')
  )
  const canSubmit = createMemo(() =>
    !isReadOnly() && user.role === 'registrar' && isOwner() &&
    (app()?.flow_phase === 'draft' || app()?.flow_phase === 'correction')
  )
  const canReturn = createMemo(() =>
    !isReadOnly() &&
    (user.role === 'supervisor' || user.role === 'reviewer') &&
    (app()?.status === 'pending_receive' || app()?.status === 'exception') &&
    app()?.flow_phase === 'submitted'
  )
  const canReceive = createMemo(() =>
    !isReadOnly() && user.role === 'supervisor' &&
    (app()?.status === 'pending_receive' || app()?.status === 'exception')
  )
  const canMarkException = createMemo(() =>
    !isReadOnly() &&
    (user.role === 'supervisor' || user.role === 'reviewer') &&
    (app()?.status === 'pending_receive' || app()?.status === 'received')
  )
  const canMaintainException = createMemo(() =>
    !isReadOnly() &&
    (user.role === 'supervisor' || user.role === 'reviewer') &&
    app()?.status === 'exception'
  )
  const canReview = createMemo(() =>
    user.role === 'reviewer' && app()?.status === 'received' && app()?.flow_phase === 'submitted'
  )
  const canArchive = createMemo(() =>
    user.role === 'reviewer' && app()?.flow_phase === 'reviewed'
  )

  const executeAction = async (action) => {
    try {
      let result
      switch (action) {
        case 'submit':
          result = await api.submitApplication(id, actionRemark())
          break
        case 'return':
          result = await api.returnForCorrection(id, actionReason())
          break
        case 'receive':
          result = await api.receiveApplication(id, actionRemark())
          break
        case 'exception':
          result = await api.markException(id, actionReason())
          break
        case 'review':
          result = await api.reviewApplication(id, actionRemark())
          break
        case 'archive':
          result = await api.archiveApplication(id, actionRemark())
          break
        default:
          return
      }
      if (result) {
        setShowActionModal(null)
        setActionRemark('')
        setActionReason('')
        loadData()
      }
    } catch (err) {
      alert(err.message)
    }
  }

  const addAuditNote = async () => {
    if (!newAuditNote().trim()) return
    try {
      await api.addAuditNote(id, 'manual', newAuditNote())
      setNewAuditNote('')
      loadData()
    } catch (err) {
      alert(err.message)
    }
  }

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      await api.uploadAttachment(id, file, {
        evidence_type: uploadEvidenceType(),
        description: uploadDescription()
      })
      setUploadDescription('')
      loadData()
    } catch (err) {
      alert(err.message)
    }
  }

  const simUpload = async () => {
    if (!uploadFileName()) {
      alert('请输入文件名')
      return
    }
    try {
      await api.uploadAttachmentJson(id, {
        file_name: uploadFileName(),
        file_type: uploadFileType() || 'application/octet-stream',
        evidence_type: uploadEvidenceType(),
        description: uploadDescription()
      })
      setUploadFileName('')
      setUploadFileType('')
      setUploadDescription('')
      loadData()
    } catch (err) {
      alert(err.message)
    }
  }

  const saveEditForm = async () => {
    try {
      await api.updateApplication(id, editFormData())
      loadData()
      alert('已保存修改')
    } catch (err) {
      alert(err.message)
    }
  }

  const saveExceptionReason = async () => {
    try {
      await api.updateException(id, exceptionText())
      setExceptionEditMode(false)
      loadData()
      alert('异常原因已更新')
    } catch (err) {
      alert(err.message)
    }
  }

  const actionLabel = {
    submit: '提交申请',
    return: '退回补正',
    receive: '签收完成',
    exception: '标记异常',
    review: '复核通过',
    archive: '归档'
  }

  const phaseLabel = {
    draft: '草稿',
    correction: '退回补正',
    submitted: '已提交',
    reviewed: '已复核',
    archived: '已归档'
  }

  if (loading()) {
    return <div class="card"><div style="text-align: center; padding: 40px;">加载中...</div></div>
  }

  if (!app()) {
    return <div class="card"><div style="text-align: center; padding: 40px; color: #ef4444;">申请不存在</div></div>
  }

  return (
    <div>
      <div style="margin-bottom: 16px;">
        <button class="btn btn-secondary btn-sm" onClick={onBack}>← 返回列表</button>
      </div>

      <div class="card">
        <div class="detail-header">
          <div>
            <h2>
              {app().title}
              {app().is_monthly_batch && <span class="monthly-tag" style="margin-left: 8px;">本月批次</span>}
            </h2>
            <div style="margin-top: 8px;">
              <span style="font-family: monospace; color: #6b7280; margin-right: 16px;">
                {app().application_no}
              </span>
              <span class="status-badge" style={{ background: statusDisp().color }}>
                {statusDisp().fullLabel}
              </span>
              <span style="margin-left: 12px; font-size: 12px; color: #6b7280;">
                流程阶段：{phaseLabel[app().flow_phase] || app().flow_phase}
                {app().is_archived && ' · 已归档'}
              </span>
              {app().is_overdue && <span class="overdue-tag">已逾期</span>}
            </div>
          </div>
          <div class="action-buttons">
            <Show when={isReadOnly()}>
              <span style="display: inline-flex; align-items: center; gap: 4px; padding: 4px 12px; background: #f3f4f6; border-radius: 6px; font-size: 12px; color: #6b7280; border: 1px solid #e5e7eb;">
                🔒 {app()?.flow_phase === 'archived' || app()?.is_archived ? '已归档·仅可追加审计备注' : '已复核·待归档，不可回退'}
              </span>
            </Show>
            {canSubmit() && (
              <button class="btn btn-primary btn-sm" onClick={() => setShowActionModal('submit')}>
                提交申请
              </button>
            )}
            {canReturn() && (
              <button class="btn btn-warning btn-sm" onClick={() => setShowActionModal('return')}>
                退回补正
              </button>
            )}
            {canReceive() && (
              <button class="btn btn-success btn-sm" onClick={() => setShowActionModal('receive')}>
                签收完成
              </button>
            )}
            {canMarkException() && (
              <button class="btn btn-danger btn-sm" onClick={() => setShowActionModal('exception')}>
                标记异常
              </button>
            )}
            {canReview() && (
              <button class="btn btn-primary btn-sm" onClick={() => setShowActionModal('review')}>
                复核通过
              </button>
            )}
            {canArchive() && (
              <button class="btn btn-success btn-sm" onClick={() => setShowActionModal('archive')}>
                归档
              </button>
            )}
          </div>
        </div>

        {app().correction_note && (
          <div class="correction-box">
            <div class="label">📝 补正要求（退回原因）</div>
            <div class="content">{app().correction_note}</div>
          </div>
        )}

        {app().status === 'exception' && (
          <div class="exception-box">
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <div class="label">⚠️ 异常原因</div>
              {canMaintainException() && (
                !exceptionEditMode() ? (
                  <button class="btn btn-primary btn-xs" onClick={() => setExceptionEditMode(true)}>
                    编辑异常原因
                  </button>
                ) : (
                  <div style="display: flex; gap: 6px;">
                    <button class="btn btn-secondary btn-xs" onClick={() => { setExceptionEditMode(false); setExceptionText(app().exception_reason || '') }}>
                      取消
                    </button>
                    <button class="btn btn-primary btn-xs" onClick={saveExceptionReason}>
                      保存
                    </button>
                  </div>
                )
              )}
            </div>
            {exceptionEditMode() ? (
              <textarea
                rows="3"
                value={exceptionText()}
                onInput={(e) => setExceptionText(e.target.value)}
                placeholder="请输入或更新异常原因..."
                style="margin-top: 8px;"
              />
            ) : (
              <div class="content">{app().exception_reason || '（未填写异常原因）'}</div>
            )}
          </div>
        )}

        <Show when={canEditDraft()}>
          <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 16px; margin: 16px 0;">
            <div style="font-weight: 600; color: #1e40af; margin-bottom: 12px;">
              {app().flow_phase === 'correction' ? '📝 退回补正 - 请编辑后重新提交' : '✏️ 草稿编辑'}
            </div>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px;">
              <div class="form-group" style="margin-bottom: 0;">
                <label>申请标题 *</label>
                <input
                  type="text"
                  value={editFormData().title}
                  onInput={(e) => setEditFormData({ ...editFormData(), title: e.target.value })}
                />
              </div>
              <div class="form-group" style="margin-bottom: 0;">
                <label>ISBN</label>
                <input
                  type="text"
                  value={editFormData().isbn}
                  onInput={(e) => setEditFormData({ ...editFormData(), isbn: e.target.value })}
                />
              </div>
              <div class="form-group" style="margin-bottom: 0;">
                <label>借入馆 *</label>
                <input
                  type="text"
                  value={editFormData().borrower_library}
                  onInput={(e) => setEditFormData({ ...editFormData(), borrower_library: e.target.value })}
                />
              </div>
              <div class="form-group" style="margin-bottom: 0;">
                <label>借出馆 *</label>
                <input
                  type="text"
                  value={editFormData().lender_library}
                  onInput={(e) => setEditFormData({ ...editFormData(), lender_library: e.target.value })}
                />
              </div>
              <div class="form-group" style="margin-bottom: 0;">
                <label>图书名称 *</label>
                <input
                  type="text"
                  value={editFormData().book_title}
                  onInput={(e) => setEditFormData({ ...editFormData(), book_title: e.target.value })}
                />
              </div>
              <div class="form-group" style="margin-bottom: 0;">
                <label>作者</label>
                <input
                  type="text"
                  value={editFormData().book_author}
                  onInput={(e) => setEditFormData({ ...editFormData(), book_author: e.target.value })}
                />
              </div>
              <div class="form-group" style="grid-column: span 2; margin-bottom: 0;">
                <label>预计归还日期</label>
                <input
                  type="date"
                  value={editFormData().expected_return_date}
                  onInput={(e) => setEditFormData({ ...editFormData(), expected_return_date: e.target.value })}
                />
              </div>
            </div>
            <div style="margin-top: 12px; text-align: right;">
              <button class="btn btn-primary btn-sm" onClick={saveEditForm}>💾 保存修改</button>
            </div>
          </div>
        </Show>

        <div class="tabs">
          <div class={'tab ' + (activeTab() === 'info' ? 'active' : '')} onClick={() => setActiveTab('info')}>
            基本信息
          </div>
          <div class={'tab ' + (activeTab() === 'process' ? 'active' : '')} onClick={() => setActiveTab('process')}>
            处理记录 ({records().length})
          </div>
          <div class={'tab ' + (activeTab() === 'files' ? 'active' : '')} onClick={() => setActiveTab('files')}>
            附件材料 ({attachments().length})
          </div>
          <div class={'tab ' + (activeTab() === 'audit' ? 'active' : '')} onClick={() => setActiveTab('audit')}>
            审计备注 ({auditNotes().length})
          </div>
        </div>

        <Show when={activeTab() === 'info'}>
          <div class="detail-info">
            <div class="detail-item">
              <span class="label">借入馆</span>
              <span class="value">{app().borrower_library}</span>
            </div>
            <div class="detail-item">
              <span class="label">借出馆</span>
              <span class="value">{app().lender_library}</span>
            </div>
            <div class="detail-item">
              <span class="label">图书名称</span>
              <span class="value">{app().book_title}</span>
            </div>
            <div class="detail-item">
              <span class="label">作者</span>
              <span class="value">{app().book_author}</span>
            </div>
            <div class="detail-item">
              <span class="label">ISBN</span>
              <span class="value">{app().isbn || '-'}</span>
            </div>
            <div class="detail-item">
              <span class="label">预计归还日期</span>
              <span class="value">{app().expected_return_date || '-'}</span>
            </div>
            <div class="detail-item">
              <span class="label">实际归还日期</span>
              <span class="value">{app().actual_return_date || '-'}</span>
            </div>
            <div class="detail-item">
              <span class="label">创建人</span>
              <span class="value">{app().created_by_name}</span>
            </div>
            <div class="detail-item">
              <span class="label">审核主管</span>
              <span class="value">{app().supervisor_name || '-'}</span>
            </div>
            <div class="detail-item">
              <span class="label">复核负责人</span>
              <span class="value">{app().reviewer_name || '-'}</span>
            </div>
            <div class="detail-item">
              <span class="label">创建时间</span>
              <span class="value">{formatDate(app().created_at)}</span>
            </div>
            <div class="detail-item">
              <span class="label">提交时间</span>
              <span class="value">{app().submitted_at ? formatDate(app().submitted_at) : '-'}</span>
            </div>
            <div class="detail-item">
              <span class="label">签收时间</span>
              <span class="value">{app().received_at ? formatDate(app().received_at) : '-'}</span>
            </div>
            <div class="detail-item">
              <span class="label">复核时间</span>
              <span class="value">{app().reviewed_at ? formatDate(app().reviewed_at) : '-'}</span>
            </div>
            {app().review_note && (
              <div class="detail-item" style="grid-column: span 2;">
                <span class="label">复核意见</span>
                <span class="value">{app().review_note}</span>
              </div>
            )}
          </div>
        </Show>

        <Show when={activeTab() === 'process'}>
          <div class="timeline">
            {records().length === 0 ? (
              <div class="empty-state">暂无处理记录</div>
            ) : (
              records().map(r => {
                const fromDisp = getStatusDisplay({ status: r.from_status, flow_phase: r.from_phase })
                const toDisp = getStatusDisplay({ status: r.to_status, flow_phase: r.to_phase })
                return (
                  <div class="timeline-item">
                    <div class="time">{formatDate(r.created_at)}</div>
                    <div class="content">
                      <strong>{r.remark || r.action}</strong>
                      <div style="font-size: 12px; color: #6b7280; margin-top: 4px;">
                        {(r.from_status !== r.to_status || r.from_phase !== r.to_phase) && (
                          <>
                            <span>
                              {fromDisp.fullLabel}
                              <Show when={r.from_phase && r.from_phase !== r.to_phase}>
                                （{phaseLabel[r.from_phase] || r.from_phase}）
                              </Show>
                            </span>
                            {' → '}
                            <span style={{ fontWeight: 600, color: toDisp.color }}>
                              {toDisp.fullLabel}
                              <Show when={r.to_phase && r.from_phase !== r.to_phase}>
                                （{phaseLabel[r.to_phase] || r.to_phase}）
                              </Show>
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    <div class="operator">操作人：{r.operator_name}</div>
                  </div>
                )
              })
            )}
          </div>
        </Show>

        <Show when={activeTab() === 'files'}>
          <Show when={!isReadOnly()}>
            <div style="margin-bottom: 16px; padding: 12px; background: #f9fafb; border-radius: 8px;">
              <div style="font-weight: 600; margin-bottom: 10px; color: #374151;">📎 添加附件证据</div>
              <div style="display: grid; grid-template-columns: 1fr 140px 1fr; gap: 10px; margin-bottom: 10px;">
                <input
                  type="text"
                  placeholder="文件名（模拟上传），如：借阅介绍信.pdf"
                  value={uploadFileName()}
                  onInput={(e) => setUploadFileName(e.target.value)}
                />
                <select
                  value={uploadFileType()}
                  onChange={(e) => setUploadFileType(e.target.value)}
                >
                  <option value="">文件格式</option>
                  <option value="application/pdf">PDF</option>
                  <option value="image/jpeg">图片</option>
                  <option value="application/msword">Word</option>
                  <option value="application/vnd.ms-excel">Excel</option>
                </select>
                <select
                  value={uploadEvidenceType()}
                  onChange={(e) => setUploadEvidenceType(e.target.value)}
                >
                  <option value="document">申请文档</option>
                  <option value="evidence">流转证据</option>
                  <option value="exception">异常凭证</option>
                  <option value="archive">归档材料</option>
                </select>
              </div>
              <div style="display: flex; gap: 10px; align-items: flex-end;">
                <input
                  type="text"
                  placeholder="附件说明（可选），如：对方馆签字回传"
                  value={uploadDescription()}
                  onInput={(e) => setUploadDescription(e.target.value)}
                  style="flex: 1;"
                />
                <button class="btn btn-primary btn-sm" onClick={simUpload}>➕ 模拟添加</button>
                <div style="position: relative;">
                  <input
                    type="file"
                    style="position: absolute; opacity: 0; width: 100%; height: 100%; cursor: pointer;"
                    onChange={handleFileUpload}
                  />
                  <button class="btn btn-secondary btn-sm">📎 真实上传</button>
                </div>
              </div>
            </div>
          </Show>
          <Show when={isReadOnly()}>
            <div style="margin-bottom: 16px; padding: 12px; background: #f3f4f6; border: 1px solid #e5e7eb; border-radius: 8px; font-size: 12px; color: #6b7280;">
              🔒 已{app()?.flow_phase === 'archived' || app()?.is_archived ? '归档' : '复核'}，仅可查看已有附件，如需补充请追加审计备注说明
            </div>
          </Show>

          <div class="attachment-list">
            {attachments().length === 0 ? (
              <div class="empty-state">暂无附件</div>
            ) : (
              attachments().map(a => {
                const et = evidenceTypeMap[a.evidence_type] || { label: a.evidence_type, color: '#6b7280' }
                return (
                  <div class="attachment-item">
                    <span class="icon">📄</span>
                    <div class="info">
                      <div style="display: flex; align-items: center; gap: 8px;">
                        <div class="name">{a.file_name}</div>
                        <span style={{ 'font-size': '11px', padding: '2px 6px', 'border-radius': '4px', color: '#fff', background: et.color }}>
                          {et.label}
                        </span>
                      </div>
                      <div class="meta">
                        {a.description && <span style="color: #374151;">{a.description} · </span>}
                        {a.file_type} · 上传人：{a.uploaded_by_name} · {formatDate(a.created_at)}
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </Show>

        <Show when={activeTab() === 'audit'}>
          <div style="margin-bottom: 16px; display: flex; gap: 8px;">
            <input
              type="text"
              placeholder="添加审计备注..."
              value={newAuditNote()}
              onInput={(e) => setNewAuditNote(e.target.value)}
              style="flex: 1; padding: 8px 12px; border: 1px solid #d1d5db; border-radius: 6px;"
            />
            <button class="btn btn-primary btn-sm" onClick={addAuditNote}>添加</button>
          </div>

          {auditNotes().length === 0 ? (
            <div class="empty-state">暂无审计备注</div>
          ) : (
            auditNotes().map(n => (
              <div class="audit-note">
                <div class="meta">
                  <span>
                    <span class="note-type-tag">{n.note_type}</span>
                    {' '}{n.operator_name}
                  </span>
                  <span>{formatDate(n.created_at)}</span>
                </div>
                <div class="content">{n.content}</div>
              </div>
            ))
          )}
        </Show>
      </div>

      {showActionModal() && (
        <div class="modal-overlay" onClick={() => setShowActionModal(null)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h3>{actionLabel[showActionModal()]}</h3>
              <button class="modal-close" onClick={() => setShowActionModal(null)}>×</button>
            </div>
            <div class="modal-body">
              {(showActionModal() === 'return' || showActionModal() === 'exception') ? (
                <div class="form-group">
                  <label>原因 *</label>
                  <textarea
                    placeholder="请输入原因..."
                    value={actionReason()}
                    onInput={(e) => setActionReason(e.target.value)}
                  />
                </div>
              ) : (
                <div class="form-group">
                  <label>备注</label>
                  <textarea
                    placeholder="请输入备注（可选）"
                    value={actionRemark()}
                    onInput={(e) => setActionRemark(e.target.value)}
                  />
                </div>
              )}
            </div>
            <div class="modal-footer">
              <button class="btn btn-secondary" onClick={() => setShowActionModal(null)}>取消</button>
              <button
                class="btn btn-primary"
                onClick={() => executeAction(showActionModal())}
              >
                确认
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
