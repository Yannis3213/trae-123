import { useState, useEffect } from 'preact/hooks'
import { route } from 'preact-router'
import { useAuth } from '../context/auth.jsx'
import { orderApi } from '../api.js'
import {
  STATUS_NAMES, STATUS_COLORS, PRIORITY_NAMES, PRIORITY_COLORS,
  OVERDUE_STATUS_NAMES, OVERDUE_STATUS_COLORS, ROLE_NAMES,
  formatDateTime, formatCurrency, getOverdueStatus
} from '../utils.js'
import ActionModal from '../components/ActionModal.jsx'

export default function OrderDetail({ id }) {
  const { user } = useAuth()
  const [order, setOrder] = useState(null)
  const [availableActions, setAvailableActions] = useState([])
  const [loading, setLoading] = useState(true)
  const [activeAction, setActiveAction] = useState(null)
  const [auditNote, setAuditNote] = useState('')
  const [alert, setAlert] = useState(null)
  const [showAuditForm, setShowAuditForm] = useState(false)
  const [evidenceType, setEvidenceType] = useState('')
  const [notVisible, setNotVisible] = useState(null)

  const loadData = async () => {
    setLoading(true)
    setNotVisible(null)
    try {
      const [orderRes, actionsRes] = await Promise.all([
        orderApi.get(id),
        orderApi.getAvailableActions(id)
      ])
      setOrder(orderRes.data)
      setAvailableActions(actionsRes.data.available_actions)
    } catch (err) {
      console.error('Failed to load order:', err)
      const status = err.response?.status
      const data = err.response?.data
      if (status === 403 && data?.detail?.code === 'NOT_VISIBLE') {
        setNotVisible({
          detail: data.detail.detail,
          remedy: data.detail.remedy,
          code: data.detail.code
        })
      } else {
        setAlert({ type: 'error', message: '加载采购单失败：' + (data?.detail?.detail || data?.detail || err.message) })
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [id])

  const handleAction = (action) => {
    setActiveAction(action)
  }

  const handleActionComplete = (result) => {
    setActiveAction(null)
    if (result && result.success) {
      setAlert({ type: 'success', message: '操作成功' })
      loadData()
    } else {
      loadData()
    }
    setTimeout(() => setAlert(null), 5000)
  }

  const handleUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return

    try {
      await orderApi.uploadAttachment(order.id, file, evidenceType || undefined)
      setAlert({ type: 'success', message: '附件上传成功' })
      setEvidenceType('')
      e.target.value = ''
      loadData()
    } catch (err) {
      setAlert({ type: 'error', message: '附件上传失败: ' + (err.response?.data?.detail || err.message) })
    }
    setTimeout(() => setAlert(null), 5000)
  }

  const handleAddAuditNote = async () => {
    if (!auditNote.trim()) return
    try {
      await orderApi.addAuditNote(order.id, { content: auditNote })
      setAuditNote('')
      setShowAuditForm(false)
      loadData()
    } catch (err) {
      setAlert({ type: 'error', message: '添加备注失败' })
      setTimeout(() => setAlert(null), 5000)
    }
  }

  const overdueStatus = order?.deadline ? getOverdueStatus(order.deadline) : null

  const canEdit = user.role === 'registrar' &&
    order?.responsible_person_id === user.id &&
    (order?.status === 'draft' || order?.status === 'returned_for_correction')

  if (loading) return <div class="loading">加载中...</div>
  if (notVisible) return (
    <div style={{ maxWidth: '600px', margin: '60px auto', padding: '32px' }}>
      <div class="alert alert-error" style={{ marginBottom: '16px' }}>
        <div style={{ fontSize: '15px', fontWeight: '600', marginBottom: '8px' }}>
          🔒 无权访问此采购单
        </div>
        <div style={{ lineHeight: '1.7', color: '#374151' }}>{notVisible.detail}</div>
      </div>
      {notVisible.remedy && (
        <div class="alert alert-warning">
          <div style={{ fontSize: '13px', fontWeight: '600', marginBottom: '6px' }}>
            💡 补救措施
          </div>
          <div style={{ lineHeight: '1.6', color: '#92400e', fontSize: '13px' }}>
            {notVisible.remedy}
          </div>
        </div>
      )}
      <div style={{ marginTop: '24px' }}>
        <button class="btn btn-primary" onClick={() => route('/')}>← 返回我的列表</button>
      </div>
    </div>
  )
  if (!order) return <div class="loading">采购单不存在</div>

  return (
    <div>
      {alert && (
        <div class={`alert alert-${alert.type}`}>
          {alert.message}
        </div>
      )}

      <div style={{ marginBottom: '16px', display: 'flex', gap: '8px', alignItems: 'center' }}>
        <button class="btn btn-sm btn-outline" onClick={() => route('/')}>
          ← 返回列表
        </button>
        {canEdit && (
          <button class="btn btn-sm btn-primary" onClick={() => route(`/orders/${order.id}/edit`)}>
            ✏️ 编辑
          </button>
        )}
      </div>

      <div class="detail-layout">
        <div class="detail-main">
          <div class="detail-section">
            <div class="detail-header">
              <div>
                <div class="detail-title">{order.title}</div>
                <div class="detail-subtitle">
                  {order.order_no} · 版本 v{order.version} · 创建于 {formatDateTime(order.created_at)}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <span
                  class="badge badge-status"
                  style={{ background: STATUS_COLORS[order.status] }}
                >
                  {STATUS_NAMES[order.status]}
                </span>
                {' '}
                <span
                  class="badge badge-priority"
                  style={{ background: PRIORITY_COLORS[order.priority] }}
                >
                  {PRIORITY_NAMES[order.priority]}
                </span>
                {overdueStatus && (
                  <>
                    {' '}
                    <span
                      class="badge badge-overdue"
                      style={{ background: OVERDUE_STATUS_COLORS[overdueStatus] }}
                    >
                      {OVERDUE_STATUS_NAMES[overdueStatus]}
                    </span>
                  </>
                )}
                {order.exception_tag && (
                  <>
                    <br />
                    <span class="exception-tag" style={{ marginTop: '8px', display: 'inline-block' }}>
                      ⚠️ {order.exception_tag}
                    </span>
                  </>
                )}
              </div>
            </div>

            {order.return_reason && (
              <div class="return-reason-box">
                <div class="return-reason-label">退回/异常原因：</div>
                <div class="return-reason-text">{order.return_reason}</div>
              </div>
            )}

            {order.description && (
              <div style={{ marginBottom: '16px', padding: '12px', background: '#f9fafb', borderRadius: '6px' }}>
                <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>采购说明</div>
                <div style={{ fontSize: '14px' }}>{order.description}</div>
              </div>
            )}

            <div class="detail-info-grid">
              <div class="detail-info-item">
                <span class="detail-info-label">责任人</span>
                <span class="detail-info-value">
                  {order.responsible_person?.full_name || '-'}
                </span>
              </div>
              <div class="detail-info-item">
                <span class="detail-info-label">当前处理人</span>
                <span class="detail-info-value">
                  {order.current_handler?.full_name || '-'}
                </span>
              </div>
              <div class="detail-info-item">
                <span class="detail-info-label">截止时间</span>
                <span class="detail-info-value">{formatDateTime(order.deadline)}</span>
              </div>
              <div class="detail-info-item">
                <span class="detail-info-label">供应商</span>
                <span class="detail-info-value">{order.supplier || '-'}</span>
              </div>
              <div class="detail-info-item">
                <span class="detail-info-label">图书数量</span>
                <span class="detail-info-value">{order.book_count} 册</span>
              </div>
              <div class="detail-info-item">
                <span class="detail-info-label">采购金额</span>
                <span class="detail-info-value">{formatCurrency(order.total_amount)}</span>
              </div>
              <div class="detail-info-item">
                <span class="detail-info-label">附件</span>
                <span class="detail-info-value">
                  {order.has_attachment ? (
                    <span class="badge badge-attachment">📎 {order.attachments?.length || 0} 个</span>
                  ) : '-'}
                </span>
              </div>
              <div class="detail-info-item">
                <span class="detail-info-label">凭证</span>
                <span class="detail-info-value">
                  {order.has_evidence ? (
                    <span class="badge badge-evidence">✓ 已上传</span>
                  ) : '-'}
                </span>
              </div>
            </div>
          </div>

          {order.books && order.books.length > 0 && (
            <div class="detail-section">
              <h3 style={{ fontSize: '15px', fontWeight: '600', marginBottom: '12px' }}>📖 图书清单</h3>
              <table class="book-list">
                <thead>
                  <tr>
                    <th>书名</th>
                    <th>ISBN</th>
                    <th>作者</th>
                    <th>出版社</th>
                    <th>数量</th>
                    <th>单价</th>
                    <th>小计</th>
                  </tr>
                </thead>
                <tbody>
                  {order.books.map(book => (
                    <tr key={book.id}>
                      <td>{book.book_title}</td>
                      <td>{book.isbn || '-'}</td>
                      <td>{book.author || '-'}</td>
                      <td>{book.publisher || '-'}</td>
                      <td>{book.quantity}</td>
                      <td>{formatCurrency(book.unit_price)}</td>
                      <td>{formatCurrency(book.quantity * book.unit_price)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {order.inspection_result && (
            <div class="detail-section">
              <h3 style={{ fontSize: '15px', fontWeight: '600', marginBottom: '12px' }}>✅ 验收结果</h3>
              <div style={{ padding: '12px', background: '#f0fdf4', borderRadius: '6px', fontSize: '14px' }}>
                {order.inspection_result}
              </div>
            </div>
          )}

          {order.shelf_result && (
            <div class="detail-section">
              <h3 style={{ fontSize: '15px', fontWeight: '600', marginBottom: '12px' }}>📚 上架结果</h3>
              <div style={{ padding: '12px', background: '#eff6ff', borderRadius: '6px', fontSize: '14px' }}>
                {order.shelf_result}
              </div>
            </div>
          )}

          {order.handling_records && order.handling_records.length > 0 && (
            <div class="detail-section">
              <h3 style={{ fontSize: '15px', fontWeight: '600', marginBottom: '12px' }}>📋 处理记录</h3>
              <div>
                {[...order.handling_records].reverse().map(record => {
                  const isBlocked = record.result === 'blocked'
                  return (
                    <div class="timeline-item" key={record.id} style={{
                      borderLeftColor: isBlocked ? '#ef4444' : undefined,
                      opacity: isBlocked ? 0.75 : 1
                    }}>
                      <div class="timeline-action">
                        <span style={{
                          display: 'inline-block',
                          padding: '2px 8px',
                          borderRadius: '4px',
                          fontSize: '11px',
                          marginRight: '6px',
                          background: isBlocked ? '#fee2e2' : record.result === 'success' ? '#dcfce7' : '#f3f4f6',
                          color: isBlocked ? '#991b1b' : record.result === 'success' ? '#166534' : '#374151'
                        }}>
                          {isBlocked ? '⛔ 拦截' : record.result === 'success' ? '✓ 成功' : '● 操作'}
                        </span>
                        {record.action}
                        {record.from_status && record.to_status && record.from_status !== record.to_status && (
                          <span style={{ fontSize: '12px', color: '#6b7280', marginLeft: '8px' }}>
                            「{STATUS_NAMES[record.from_status]}」→「{STATUS_NAMES[record.to_status]}」
                          </span>
                        )}
                        {record.version_before && record.version_after && (
                          <span style={{ fontSize: '11px', color: '#9ca3af', marginLeft: '8px' }}>
                            v{record.version_before} → v{record.version_after}
                          </span>
                        )}
                      </div>
                      <div class="timeline-meta">
                        {record.handler?.full_name || '系统'} · {formatDateTime(record.created_at)}
                      </div>
                      {record.notes && (
                        <div class="timeline-notes">{record.notes}</div>
                      )}
                      {record.return_reason && (
                        <div style={{
                          marginTop: '6px',
                          padding: '8px 12px',
                          background: '#fffbeb',
                          borderRadius: '4px',
                          fontSize: '12px',
                          color: '#92400e',
                          border: '1px solid #fde68a'
                        }}>
                          <strong>退回原因：</strong>{record.return_reason}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {order.audit_notes && order.audit_notes.length > 0 && (
            <div class="detail-section">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <h3 style={{ fontSize: '15px', fontWeight: '600', margin: 0 }}>💬 审计备注</h3>
                <button
                  class="btn btn-sm btn-outline"
                  onClick={() => setShowAuditForm(!showAuditForm)}
                >
                  {showAuditForm ? '取消' : '➕ 添加备注'}
                </button>
              </div>

              {showAuditForm && (
                <div style={{ marginBottom: '16px' }}>
                  <textarea
                    class="form-input form-textarea"
                    value={auditNote}
                    onChange={(e) => setAuditNote(e.target.value)}
                    placeholder="输入备注内容..."
                    style={{ marginBottom: '8px' }}
                  />
                  <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                    <button class="btn btn-sm btn-secondary" onClick={() => setShowAuditForm(false)}>
                      取消
                    </button>
                    <button
                      class="btn btn-sm btn-primary"
                      onClick={handleAddAuditNote}
                      disabled={!auditNote.trim()}
                    >
                      提交
                    </button>
                  </div>
                </div>
              )}

              <div>
                {[...order.audit_notes].reverse().map(note => (
                  <div class="audit-note" key={note.id}>
                    <div>
                      <span class="audit-note-author">{note.author?.full_name || '未知'}</span>
                      <span class="audit-note-time">{formatDateTime(note.created_at)}</span>
                    </div>
                    <div class="audit-note-content">{note.content}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div class="detail-sidebar">
          <div class="sidebar-card">
            <h3>⚡ 可执行操作</h3>
            <div class="action-buttons">
              {availableActions.length === 0 ? (
                <div style={{ fontSize: '13px', color: '#6b7280', textAlign: 'center', padding: '20px 0' }}>
                  {order.not_actionable_reason || '当前状态无可用操作'}
                </div>
              ) : (
                availableActions.map(action => (
                  <button
                    key={action.action}
                    class={`btn btn-sm ${
                      action.action === 'return_for_correction' || action.action === 'fail_inspection' || action.action === 'reject'
                        ? 'btn-warning'
                        : action.action === 'archive' || action.action === 'pass_inspection' || action.action === 'confirm_shelved'
                        ? 'btn-success'
                        : 'btn-primary'
                    }`}
                    onClick={() => handleAction(action.action)}
                  >
                    {action.name}
                  </button>
                ))
              )}
            </div>
          </div>

          <div class="sidebar-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0 }}>📎 附件</h3>
              <label class="btn btn-sm btn-outline" style={{ cursor: 'pointer' }}>
                ➕ 上传
                <input
                  type="file"
                  style={{ display: 'none' }}
                  onChange={handleUpload}
                />
              </label>
            </div>

            <div style={{ marginBottom: '12px', display: 'flex', gap: '8px', alignItems: 'center' }}>
              <select
                class="form-input"
                style={{ fontSize: '12px', padding: '4px 8px' }}
                value={evidenceType}
                onChange={(e) => setEvidenceType(e.target.value)}
              >
                <option value="">普通附件</option>
                <option value="inspection">验收凭证</option>
                <option value="shelf">上架凭证</option>
                <option value="archive">归档凭证</option>
              </select>
              <span style={{ fontSize: '11px', color: '#6b7280' }}>上传时标记</span>
            </div>

            {order.attachments && order.attachments.length > 0 ? (
              <div class="attachment-list">
                {order.attachments.map(att => (
                  <div class="attachment-item" key={att.id}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      📄 {att.filename}
                      {att.evidence_type && (
                        <span class="evidence-tag">
                          {att.evidence_type === 'inspection' ? '验收' :
                           att.evidence_type === 'shelf' ? '上架' :
                           att.evidence_type === 'archive' ? '归档' : att.evidence_type}
                        </span>
                      )}
                    </div>
                    <a
                      href={orderApi.downloadAttachment(att.id)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      下载
                    </a>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ fontSize: '13px', color: '#6b7280', textAlign: 'center', padding: '20px 0' }}>
                暂无附件
              </div>
            )}
          </div>

          {order.exception_records && order.exception_records.length > 0 && (
            <div class="sidebar-card">
              <h3>⚠️ 异常记录</h3>
              {order.exception_records.map(ex => (
                <div
                  key={ex.id}
                  style={{
                    padding: '12px',
                    background: ex.resolved ? '#f0fdf4' : '#fef2f2',
                    borderRadius: '6px',
                    marginBottom: '8px',
                    fontSize: '13px',
                    borderLeft: `4px solid ${ex.resolved ? '#10b981' : '#ef4444'}`
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <strong style={{ fontSize: '12px' }}>{ex.exception_type}</strong>
                    <span
                      class="badge"
                      style={{
                        background: ex.resolved ? '#10b981' : '#ef4444',
                        color: 'white',
                        fontSize: '11px'
                      }}
                    >
                      {ex.resolved ? '已解决' : '未解决'}
                    </span>
                  </div>
                  <div style={{ color: '#4b5563' }}>{ex.reason}</div>
                  <div style={{ fontSize: '11px', color: '#6b7280', marginTop: '4px' }}>
                    {formatDateTime(ex.created_at)}
                    {ex.resolved_at && ` · 解决于 ${formatDateTime(ex.resolved_at)}`}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div class="sidebar-card">
            <h3>👤 相关人员</h3>
            <div style={{ fontSize: '13px', lineHeight: '2' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#6b7280' }}>创建人：</span>
                <span>{order.responsible_person?.full_name || '-'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#6b7280' }}>责任人：</span>
                <span>{order.responsible_person?.full_name || '-'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#6b7280' }}>责任角色：</span>
                <span>
                  {order.responsible_person?.role
                    ? ROLE_NAMES[order.responsible_person.role]
                    : '-'}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#6b7280' }}>当前处理人：</span>
                <span>{order.current_handler?.full_name || '-'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#6b7280' }}>处理角色：</span>
                <span>
                  {order.current_handler?.role
                    ? ROLE_NAMES[order.current_handler.role]
                    : '-'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {activeAction && (
        <ActionModal
          order={order}
          action={activeAction}
          onClose={() => setActiveAction(null)}
          onComplete={handleActionComplete}
        />
      )}
    </div>
  )
}
