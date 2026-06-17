import { createSignal, onMount, Show } from 'solid-js'
import { api, statusMap, formatDate } from '../api.js'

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
    } finally {
      setLoading(false)
    }
  }

  onMount(() => {
    loadData()
  })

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
      await api.uploadAttachment(id, file)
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
      const token = localStorage.getItem('token')
      await fetch(`/api/applications/${id}/attachments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          file_name: uploadFileName(),
          file_type: uploadFileType() || 'application/octet-stream'
        })
      })
      setUploadFileName('')
      setUploadFileType('')
      loadData()
    } catch (err) {
      alert(err.message)
    }
  }

  const app = () => application()

  const canSubmit = user.role === 'registrar' && (app()?.status === 'draft' || app()?.status === 'correction')
  const canEdit = user.role === 'registrar' && (app()?.status === 'draft' || app()?.status === 'correction')
  const canReturn = user.role === 'supervisor' && (app()?.status === 'pending_receive' || app()?.status === 'exception')
  const canReceive = user.role === 'supervisor' && (app()?.status === 'pending_receive' || app()?.status === 'exception')
  const canMarkException = user.role === 'supervisor' && (app()?.status === 'pending_receive' || app()?.status === 'received')
  const canReview = user.role === 'reviewer' && app()?.status === 'received'
  const canArchive = user.role === 'reviewer' && app()?.status === 'reviewed'

  const actionLabel = {
    submit: '提交申请',
    return: '退回补正',
    receive: '签收完成',
    exception: '标记异常',
    review: '复核通过',
    archive: '归档'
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
              <span
                class="status-badge"
                style={{ background: statusMap[app().status]?.color || '#9ca3af' }}
              >
                {statusMap[app().status]?.label || app().status}
              </span>
              {app().is_overdue && <span class="overdue-tag">已逾期</span>}
            </div>
          </div>
          <div class="action-buttons">
            {canSubmit && (
              <button class="btn btn-primary btn-sm" onClick={() => setShowActionModal('submit')}>
                提交申请
              </button>
            )}
            {canReturn && (
              <button class="btn btn-warning btn-sm" onClick={() => setShowActionModal('return')}>
                退回补正
              </button>
            )}
            {canReceive && (
              <button class="btn btn-success btn-sm" onClick={() => setShowActionModal('receive')}>
                签收完成
              </button>
            )}
            {canMarkException && (
              <button class="btn btn-danger btn-sm" onClick={() => setShowActionModal('exception')}>
                标记异常
              </button>
            )}
            {canReview && (
              <button class="btn btn-primary btn-sm" onClick={() => setShowActionModal('review')}>
                复核通过
              </button>
            )}
            {canArchive && (
              <button class="btn btn-success btn-sm" onClick={() => setShowActionModal('archive')}>
                归档
              </button>
            )}
          </div>
        </div>

        {app().exception_reason && (
          <div class="exception-box">
            <div class="label">⚠️ 异常原因</div>
            <div class="content">{app().exception_reason}</div>
          </div>
        )}

        {app().correction_note && (
          <div class="correction-box">
            <div class="label">📝 补正要求</div>
            <div class="content">{app().correction_note}</div>
          </div>
        )}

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
              records().map(r => (
                <div class="timeline-item">
                  <div class="time">{formatDate(r.created_at)}</div>
                  <div class="content">
                    <strong>{r.remark || r.action}</strong>
                    <div style="font-size: 12px; color: #6b7280; margin-top: 4px;">
                      {r.from_status && r.to_status && r.from_status !== r.to_status && (
                        <>
                          <span style={{ color: statusMap[r.from_status]?.color }}>
                            {statusMap[r.from_status]?.label || r.from_status}
                          </span>
                          {' → '}
                          <span style={{ color: statusMap[r.to_status]?.color, fontWeight: 600 }}>
                            {statusMap[r.to_status]?.label || r.to_status}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <div class="operator">操作人：{r.operator_name}</div>
                </div>
              ))
            )}
          </div>
        </Show>

        <Show when={activeTab() === 'files'}>
          <div style="margin-bottom: 16px; display: flex; gap: 8px; align-items: flex-end;">
            <div class="form-group" style="flex: 1; margin-bottom: 0;">
              <label>快速添加附件（模拟）</label>
              <div style="display: flex; gap: 8px;">
                <input
                  type="text"
                  placeholder="输入文件名，如：借阅介绍信.pdf"
                  value={uploadFileName()}
                  onInput={(e) => setUploadFileName(e.target.value)}
                  style="flex: 1;"
                />
                <select
                  value={uploadFileType()}
                  onChange={(e) => setUploadFileType(e.target.value)}
                  style="width: 120px;"
                >
                  <option value="">类型</option>
                  <option value="application/pdf">PDF</option>
                  <option value="image/jpeg">图片</option>
                  <option value="application/msword">Word</option>
                </select>
                <button class="btn btn-primary btn-sm" onClick={simUpload}>添加</button>
              </div>
            </div>
            <div style="position: relative;">
              <input
                type="file"
                style="position: absolute; opacity: 0; width: 100%; height: 100%; cursor: pointer;"
                onChange={handleFileUpload}
              />
              <button class="btn btn-secondary btn-sm">📎 上传文件</button>
            </div>
          </div>

          <div class="attachment-list">
            {attachments().length === 0 ? (
              <div class="empty-state">暂无附件</div>
            ) : (
              attachments().map(a => (
                <div class="attachment-item">
                  <span class="icon">📄</span>
                  <div class="info">
                    <div class="name">{a.file_name}</div>
                    <div class="meta">
                      {a.file_type} · 上传人：{a.uploaded_by_name} · {formatDate(a.created_at)}
                    </div>
                  </div>
                </div>
              ))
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
