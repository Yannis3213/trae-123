import { useState } from 'react'
import { api } from '../api.js'

const STATUS_BADGE = {
  '待审核': 'badge-pending',
  '审核通过': 'badge-approved',
  '已同步': 'badge-synced',
}

const EXCEPTION_BADGE = {
  '正常': 'badge-normal',
  '缺材料': 'badge-missing',
  '逾期': 'badge-overdue',
  '退回补正': 'badge-returned',
  '状态冲突': 'badge-conflict',
}

const ROLE_NAMES = {
  customer_service: '客服专员',
  dispatcher: '调度主管',
  operations: '运营经理',
}

function formatDateTime(dateStr) {
  if (!dateStr) return '-'
  const d = new Date(dateStr)
  return d.toLocaleString('zh-CN', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
  })
}

function formatDate(dateStr) {
  if (!dateStr) return '-'
  const d = new Date(dateStr)
  return d.toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' })
}

export default function ReviewDetail({ review, onClose, user, onUpdate }) {
  const [action, setAction] = useState(null)
  const [formData, setFormData] = useState({
    remark: '',
    licenseStatus: review.license_status,
    dispatchLimit: review.dispatch_limit,
    exception: review.exception,
    exceptionReason: review.exception_reason || '',
    nextHandler: review.current_handler,
  })
  const [correctionContent, setCorrectionContent] = useState('')
  const [correctionExceptionType, setCorrectionExceptionType] = useState('退回补正')
  const [correctionRemark, setCorrectionRemark] = useState('')
  const [evidenceType, setEvidenceType] = useState('驾驶证')
  const [evidenceFileName, setEvidenceFileName] = useState('')
  const [evidenceRemark, setEvidenceRemark] = useState('')
  const [resubmitRemark, setResubmitRemark] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const isCustomerService = user.role === 'customer_service'
  const isDispatcher = user.role === 'dispatcher'
  const isOperations = user.role === 'operations'

  const isCurrentRoleDispatcher = review.current_role === 'dispatcher'
  const isCurrentRoleCustomerService = review.current_role === 'customer_service'
  const isCurrentRoleOperations = review.current_role === 'operations'
  const isCurrentHandler = review.current_role === user.role

  const allCorrections = review.corrections || []
  const pendingCorrections = allCorrections.filter(c => !c.is_resolved)
  const hasUnresolvedCorrections = pendingCorrections.length > 0

  const canVerify = isDispatcher && review.status === '待审核' && isCurrentRoleDispatcher && !hasUnresolvedCorrections
  const canReturnDispatcher = isDispatcher && review.status === '待审核' && isCurrentRoleDispatcher
  const canReturnOperations = isOperations && review.status === '审核通过' && isCurrentRoleOperations
  const canArchive = isOperations && review.status === '审核通过' && isCurrentRoleOperations
  const canResolveCorrection = isCustomerService && (review.exception === '退回补正' || review.exception === '缺材料' || review.exception === '状态冲突') && isCurrentRoleCustomerService
  const canResubmit = isCustomerService && (review.exception === '退回补正' || review.exception === '缺材料' || review.exception === '状态冲突') && isCurrentRoleCustomerService && !hasUnresolvedCorrections
  const canAddEvidence = review.status !== '已同步'

  const verifyDisabledReason = () => {
    if (!isDispatcher) return '非调度主管'
    if (review.status !== '待审核') return '非待审核状态'
    if (!isCurrentRoleDispatcher) return '当前处理岗位不是调度主管'
    if (hasUnresolvedCorrections) return '存在未完成的补正项'
    return ''
  }

  const returnDispatcherDisabledReason = () => {
    if (!isDispatcher) return '非调度主管'
    if (review.status !== '待审核') return '调度仅能对「待审核」状态退回'
    if (!isCurrentRoleDispatcher) return '当前处理岗位不是调度主管'
    return ''
  }

  const returnOperationsDisabledReason = () => {
    if (!isOperations) return '非运营经理'
    if (review.status !== '审核通过') return '运营仅能对「审核通过」状态退回'
    if (!isCurrentRoleOperations) return '当前处理岗位不是运营经理'
    return ''
  }

  const archiveDisabledReason = () => {
    if (!isOperations) return '非运营经理'
    if (review.status !== '审核通过') return '非审核通过状态'
    if (!isCurrentRoleOperations) return '当前处理岗位不是运营经理'
    return ''
  }

  const resubmitDisabledReason = () => {
    if (!isCustomerService) return '非客服专员'
    if (!isCurrentRoleCustomerService) return '当前处理岗位不是客服专员'
    if (!['退回补正', '缺材料', '状态冲突'].includes(review.exception)) return '非补正异常状态'
    if (hasUnresolvedCorrections) return '存在未完成的补正项'
    return ''
  }

  const submitApprove = async () => {
    if (!canVerify) return
    if (formData.licenseStatus === '未核验' && !confirm('证照状态还是未核验，确认通过吗？')) return
    setSubmitting(true)
    try {
      await api.updateReviewStatus(review.id, {
        status: '审核通过',
        operator: user.name,
        operator_role: user.role,
        remark: formData.remark || '核验通过',
        license_status: formData.licenseStatus,
        dispatch_limit: formData.dispatchLimit,
        next_handler: '运营经理-王五',
        next_handler_role: 'operations',
      })
      setAction(null)
      onUpdate()
    } catch (err) {
      alert(err.response?.data?.error || '操作失败')
    }
    setSubmitting(false)
  }

  const submitReturn = async () => {
    if (!correctionContent) {
      alert('请输入补正内容')
      return
    }
    setSubmitting(true)
    try {
      await api.addCorrection(review.id, {
        content: correctionContent,
        exception_type: correctionExceptionType,
        initiated_by: user.name,
        initiated_role: user.role,
        return_to: '客服专员-张三',
        return_role: 'customer_service',
        remark: correctionRemark,
        exception_reason: formData.exceptionReason || correctionContent,
      })
      setAction(null)
      setCorrectionContent('')
      setCorrectionRemark('')
      onUpdate()
    } catch (err) {
      alert(err.response?.data?.error || '操作失败')
    }
    setSubmitting(false)
  }

  const submitResolveCorrection = async (correctionId) => {
    if (!canResolveCorrection) return
    const remark = prompt('请输入补正说明：')
    if (remark === null || !remark.trim()) return
    setSubmitting(true)
    try {
      await api.resolveCorrection(correctionId, {
        remark,
        resolved_by: user.name,
        resolved_role: user.role,
      })
      onUpdate()
    } catch (err) {
      alert(err.response?.data?.error || '操作失败')
    }
    setSubmitting(false)
  }

  const submitResubmit = async () => {
    if (!canResubmit) return
    setSubmitting(true)
    try {
      await api.resubmitReview(review.id, {
        operator: user.name,
        operator_role: user.role,
        next_handler: '调度主管-李四',
        next_handler_role: 'dispatcher',
        remark: resubmitRemark,
      })
      setAction(null)
      setResubmitRemark('')
      onUpdate()
    } catch (err) {
      alert(err.response?.data?.error || '操作失败')
    }
    setSubmitting(false)
  }

  const submitArchive = async () => {
    if (!canArchive) return
    setSubmitting(true)
    try {
      await api.updateReviewStatus(review.id, {
        status: '已同步',
        operator: user.name,
        operator_role: user.role,
        remark: formData.remark || '复核完成，已同步派车系统',
      })
      setAction(null)
      onUpdate()
    } catch (err) {
      alert(err.response?.data?.error || '操作失败')
    }
    setSubmitting(false)
  }

  const submitEvidence = async () => {
    if (!evidenceFileName) {
      alert('请输入文件名')
      return
    }
    setSubmitting(true)
    try {
      await api.addEvidence(review.id, {
        evidence_type: evidenceType,
        file_name: evidenceFileName,
        uploaded_by: user.name,
        uploaded_role: user.role,
        remark: evidenceRemark,
      })
      setAction(null)
      setEvidenceFileName('')
      setEvidenceRemark('')
      onUpdate()
    } catch (err) {
      alert(err.response?.data?.error || '操作失败')
    }
    setSubmitting(false)
  }

  const auditLogs = review.audit_logs || []

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" style={{ maxWidth: '900px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span>司机审核单详情</span>
            <span style={{ fontFamily: 'monospace', fontSize: '14px', color: '#6b7280' }}>{review.review_no}</span>
            <span className={`badge ${STATUS_BADGE[review.status]}`}>{review.status}</span>
            <span className={`badge ${EXCEPTION_BADGE[review.exception]}`}>{review.exception}</span>
            {!isCurrentHandler && review.status !== '已同步' && (
              <span className="badge" style={{ background: '#f1f5f9', color: '#64748b' }}>
                非当前处理人（{ROLE_NAMES[review.current_role] || review.current_role}）
              </span>
            )}
          </h2>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>

        <div className="modal-body">
          <div className="detail-section">
            <h3>📋 基本信息</h3>
            <div className="detail-grid">
              <div className="detail-item"><span className="label">司机姓名：</span><span className="value">{review.driver_name}</span></div>
              <div className="detail-item"><span className="label">档案编号：</span><span className="value" style={{ fontFamily: 'monospace' }}>{review.driver_id}</span></div>
              <div className="detail-item"><span className="label">身份证号：</span><span className="value">{review.id_card_no || '-'}</span></div>
              <div className="detail-item"><span className="label">联系电话：</span><span className="value">{review.phone || '-'}</span></div>
              <div className="detail-item"><span className="label">车牌号：</span><span className="value">{review.vehicle_plate || '-'}</span></div>
              <div className="detail-item"><span className="label">创建人：</span><span className="value">{review.created_by}</span></div>
              <div className="detail-item"><span className="label">当前处理人：</span><span className="value" style={{ color: '#3b82f6', fontWeight: 600 }}>{review.current_handler}</span></div>
              <div className="detail-item"><span className="label">当前岗位：</span><span className="value">{ROLE_NAMES[review.current_role] || '-'}</span></div>
              <div className="detail-item"><span className="label">截止日期：</span>
                <span className="value" style={{
                  color: review.is_overdue ? '#ef4444' : review.is_near_due ? '#f59e0b' : '#10b981',
                  fontWeight: 600
                }}>
                  {formatDate(review.due_date)}
                  {review.is_overdue && '（已逾期）'}
                  {review.is_near_due && !review.is_overdue && '（临期）'}
                </span>
              </div>
              <div className="detail-item"><span className="label">最后操作：</span><span className="value">{review.last_action || '-'}</span></div>
              <div className="detail-item"><span className="label">最后操作人：</span><span className="value">{review.last_operator || '-'}</span></div>
              <div className="detail-item"><span className="label">最后操作时间：</span><span className="value">{formatDateTime(review.last_action_at)}</span></div>
            </div>
          </div>

          <div className="detail-section">
            <h3>🔍 核验状态</h3>
            <div className="detail-grid">
              <div className="detail-item"><span className="label">证照审核：</span>
                <span className="value" style={{
                  color: review.license_status === '已通过' ? '#10b981' :
                    review.license_status === '未核验' ? '#9ca3af' :
                      review.license_status === '状态异常' ? '#ef4444' : '#f59e0b',
                  fontWeight: 500,
                }}>{review.license_status}</span>
              </div>
              <div className="detail-item"><span className="label">派车限制：</span>
                <span className="value" style={{
                  color: review.dispatch_limit === '无限制' ? '#10b981' :
                    review.dispatch_limit === '未核验' ? '#9ca3af' :
                      review.dispatch_limit === '已限制派车' ? '#ef4444' : '#f59e0b',
                  fontWeight: 500,
                }}>{review.dispatch_limit}</span>
              </div>
              {review.exception_reason && (
                <div className="detail-item" style={{ gridColumn: '1 / -1' }}>
                  <span className="label">异常说明：</span>
                  <span className="value" style={{ color: '#dc2626', background: '#fef2f2', padding: '4px 10px', borderRadius: '4px' }}>
                    ⚠️ {review.exception_reason}
                  </span>
                </div>
              )}
              {hasUnresolvedCorrections && (
                <div className="detail-item" style={{ gridColumn: '1 / -1' }}>
                  <span className="label">补正提醒：</span>
                  <span className="value" style={{ color: '#b45309', background: '#fefce8', padding: '4px 10px', borderRadius: '4px' }}>
                    ⚠️ 存在 {pendingCorrections.length} 项未完成的补正，请先处理后再重新提交或核验通过
                  </span>
                </div>
              )}
            </div>
          </div>

          {allCorrections.length > 0 && (
            <div className="detail-section">
              <h3>
                📝 补正记录 ({allCorrections.length})
                {hasUnresolvedCorrections && (
                  <span className="badge badge-returned" style={{ marginLeft: '10px' }}>
                    {pendingCorrections.length} 项待补正
                  </span>
                )}
              </h3>
              {allCorrections.slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).map((c) => (
                <div key={c.id} className="correction-item" style={{
                  borderLeft: `4px solid ${c.is_resolved ? '#10b981' : '#f59e0b'}`,
                  background: c.is_resolved ? '#f0fdf4' : '#fffbeb',
                }}>
                  <div className="content">
                    <strong>[{c.exception_type || '退回补正'}]</strong> {c.content}
                  </div>
                  {c.remark && <div className="content" style={{ color: '#6b7280', fontSize: '12px' }}>发起人备注：{c.remark}</div>}
                  {c.resolve_remark && <div className="content" style={{ color: '#047857', fontSize: '12px' }}>补正说明：{c.resolve_remark}</div>}
                  <div className="meta">
                    <span>
                      发起人：{c.initiated_by}（{ROLE_NAMES[c.initiated_role] || ''}）
                      · {formatDateTime(c.created_at)}
                    </span>
                    <span>
                      {c.is_resolved ? (
                        <span className="badge badge-normal">
                          已解决 · {c.resolved_by} · {formatDateTime(c.resolved_at)}
                        </span>
                      ) : (
                        <>
                          <span className="badge badge-returned">待补正</span>
                          {canResolveCorrection && (
                            <button
                              className="btn btn-success btn-sm"
                              style={{ marginLeft: '8px' }}
                              onClick={() => submitResolveCorrection(c.id)}
                              disabled={submitting}
                            >
                              标记补正完成
                            </button>
                          )}
                        </>
                      )}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {review.evidence && review.evidence.length > 0 && (
            <div className="detail-section">
              <h3>📎 证据材料 ({review.evidence.length})</h3>
              {review.evidence.map((e) => (
                <div key={e.id} className="evidence-item">
                  <div className="content">
                    <span className="badge" style={{ background: '#dbeafe', color: '#1d4ed8' }}>[{e.evidence_type}]</span>
                    <strong style={{ marginLeft: '6px' }}>{e.file_name}</strong>
                    {e.remark && <span style={{ color: '#6b7280', marginLeft: '10px', fontSize: '12px' }}>（{e.remark}）</span>}
                  </div>
                  <div className="meta">
                    <span>上传人：{e.uploaded_by}（{ROLE_NAMES[e.uploaded_role] || ''}）</span>
                    <span>{formatDateTime(e.created_at)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {auditLogs.length > 0 && (
            <div className="detail-section">
              <h3>📜 审计记录（全流程，共 {auditLogs.length} 条）</h3>
              <ul className="timeline">
                {auditLogs.slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).map((log) => (
                  <li key={log.id}>
                    <div className="time">{formatDateTime(log.created_at)}</div>
                    <div className="content">
                      <strong style={{ color: '#1e40af' }}>{log.action}</strong>
                      <span style={{ margin: '0 8px', color: '#94a3b8' }}>|</span>
                      <span>{log.operator}（{ROLE_NAMES[log.operator_role] || ''}）</span>
                      {log.action_detail && <div style={{ marginTop: '4px', color: '#6b7280', fontSize: '12px' }}>{log.action_detail}</div>}
                      {log.remark && <div style={{ marginTop: '4px', color: '#6b7280', fontSize: '12px' }}>备注：{log.remark}</div>}
                      {(log.from_status || log.to_status) && log.from_status !== log.to_status && (
                        <div style={{ marginTop: '4px', color: '#6b7280', fontSize: '12px' }}>
                          状态：{log.from_status || '-'} → <span style={{ color: '#10b981' }}>{log.to_status}</span>
                        </div>
                      )}
                      {(log.from_handler || log.to_handler) && log.from_handler !== log.to_handler && (
                        <div style={{ marginTop: '4px', color: '#6b7280', fontSize: '12px' }}>
                          处理人：{log.from_handler || '-'} → <span style={{ color: '#3b82f6' }}>{log.to_handler}</span>
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {action === 'verify' && (
            <div className="detail-section" style={{ background: '#f0fdf4', border: '1px solid #86efac', borderRadius: '8px', padding: '16px' }}>
              <h3 style={{ color: '#047857' }}>✓ 核验通过（流转运营经理）</h3>
              <div className="detail-grid">
                <div className="form-group">
                  <label>证照审核状态</label>
                  <select value={formData.licenseStatus} onChange={(e) => setFormData({ ...formData, licenseStatus: e.target.value })}>
                    <option>未核验</option><option>已通过</option><option>待补证</option>
                    <option>核验退回</option><option>状态异常</option><option>临期提醒</option>
                    <option>待复核</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>派车限制</label>
                  <select value={formData.dispatchLimit} onChange={(e) => setFormData({ ...formData, dispatchLimit: e.target.value })}>
                    <option>未核验</option><option>无限制</option><option>已限制派车</option>
                    <option>临时限制</option><option>待确认</option>
                  </select>
                </div>
              </div>
              <div className="form-group">
                <label>核验说明</label>
                <textarea rows="2" value={formData.remark} onChange={(e) => setFormData({ ...formData, remark: e.target.value })} placeholder="请输入核验说明" />
              </div>
              <div style={{ display: 'flex', gap: '10px', marginTop: '12px' }}>
                <button className="btn btn-success" onClick={submitApprove} disabled={submitting || !canVerify}>
                  {submitting ? '提交中...' : '确认核验通过'}
                </button>
                <button className="btn btn-secondary" onClick={() => setAction(null)}>取消</button>
              </div>
            </div>
          )}

          {action === 'return' && (
            <div className="detail-section" style={{ background: '#fef2f2', border: '1px solid #fca5a5', borderRadius: '8px', padding: '16px' }}>
              <h3 style={{ color: '#b91c1c' }}>
                ↩️ {isOperations ? '复核退回补正' : '退回补正'}（流转客服专员）
              </h3>
              {isOperations && (
                <div style={{ background: '#fefce8', padding: '8px 12px', borderRadius: '6px', marginBottom: '12px', fontSize: '13px', color: '#92400e' }}>
                  ⚠️ 复核阶段退回补正将使状态从「审核通过」回退为「待审核」，补正完成后需重新走完整核验流程
                </div>
              )}
              <div className="detail-grid">
                <div className="form-group">
                  <label>异常类型</label>
                  <select value={correctionExceptionType} onChange={(e) => setCorrectionExceptionType(e.target.value)}>
                    <option>退回补正</option>
                    <option>缺材料</option>
                    <option>状态冲突</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>流转至</label>
                  <input type="text" value="客服专员-张三" disabled />
                </div>
              </div>
              <div className="form-group">
                <label>补正内容 *</label>
                <textarea rows="3" value={correctionContent} onChange={(e) => setCorrectionContent(e.target.value)} placeholder="请输入具体的补正要求" />
              </div>
              <div className="form-group">
                <label>异常说明（同步更新到单据上）</label>
                <textarea rows="2" value={formData.exceptionReason} onChange={(e) => setFormData({ ...formData, exceptionReason: e.target.value })} placeholder="请输入异常原因说明" />
              </div>
              <div className="form-group">
                <label>备注</label>
                <textarea rows="2" value={correctionRemark} onChange={(e) => setCorrectionRemark(e.target.value)} placeholder="可选备注" />
              </div>
              <div style={{ display: 'flex', gap: '10px', marginTop: '12px' }}>
                <button className="btn btn-warning" onClick={submitReturn} disabled={submitting}>
                  {submitting ? '提交中...' : `确认${isOperations ? '复核退回' : '退回'}补正`}
                </button>
                <button className="btn btn-secondary" onClick={() => setAction(null)}>取消</button>
              </div>
            </div>
          )}

          {action === 'archive' && (
            <div className="detail-section" style={{ background: '#eff6ff', border: '1px solid #93c5fd', borderRadius: '8px', padding: '16px' }}>
              <h3 style={{ color: '#1d4ed8' }}>📦 复核归档（同步至派车系统）</h3>
              <div className="form-group">
                <label>归档说明</label>
                <textarea rows="2" value={formData.remark} onChange={(e) => setFormData({ ...formData, remark: e.target.value })} placeholder="请输入归档说明" />
              </div>
              <div style={{ display: 'flex', gap: '10px', marginTop: '12px' }}>
                <button className="btn btn-primary" style={{ background: '#10b981' }} onClick={submitArchive} disabled={submitting || !canArchive}>
                  {submitting ? '提交中...' : '确认归档同步'}
                </button>
                <button className="btn btn-secondary" onClick={() => setAction(null)}>取消</button>
              </div>
            </div>
          )}

          {action === 'evidence' && (
            <div className="detail-section" style={{ background: '#faf5ff', border: '1px solid #c4b5fd', borderRadius: '8px', padding: '16px' }}>
              <h3 style={{ color: '#6d28d9' }}>📎 补充证据材料</h3>
              <div className="detail-grid">
                <div className="form-group">
                  <label>材料类型</label>
                  <select value={evidenceType} onChange={(e) => setEvidenceType(e.target.value)}>
                    <option>驾驶证</option>
                    <option>道路运输证</option>
                    <option>从业资格证</option>
                    <option>身份证</option>
                    <option>车辆行驶证</option>
                    <option>其他材料</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>文件名</label>
                  <input type="text" value={evidenceFileName} onChange={(e) => setEvidenceFileName(e.target.value)} placeholder="如：驾驶证_刘建国.jpg" />
                </div>
              </div>
              <div className="form-group">
                <label>备注</label>
                <textarea rows="2" value={evidenceRemark} onChange={(e) => setEvidenceRemark(e.target.value)} placeholder="可选备注" />
              </div>
              <div style={{ display: 'flex', gap: '10px', marginTop: '12px' }}>
                <button className="btn btn-primary" style={{ width: 'auto', background: '#8b5cf6' }} onClick={submitEvidence} disabled={submitting}>
                  {submitting ? '提交中...' : '确认添加'}
                </button>
                <button className="btn btn-secondary" onClick={() => setAction(null)}>取消</button>
              </div>
            </div>
          )}

          {action === 'resubmit' && (
            <div className="detail-section" style={{ background: '#ecfeff', border: '1px solid #67e8f9', borderRadius: '8px', padding: '16px' }}>
              <h3 style={{ color: '#0891b2' }}>🔄 重新提交审核（补正完成）</h3>
              <p style={{ fontSize: '13px', color: '#6b7280', marginBottom: '12px' }}>
                补正完成后重新提交给调度主管进行核验
              </p>
              <div className="detail-grid">
                <div className="form-group">
                  <label>流转至</label>
                  <input type="text" value="调度主管-李四" disabled />
                </div>
                <div className="form-group">
                  <label>待补正项</label>
                  <input type="text" value={hasUnresolvedCorrections ? `${pendingCorrections.length} 项未完成（请先处理）` : '全部补正已完成'} disabled
                    style={{ color: hasUnresolvedCorrections ? '#dc2626' : '#059669' }} />
                </div>
              </div>
              <div className="form-group">
                <label>补正说明</label>
                <textarea rows="2" value={resubmitRemark} onChange={(e) => setResubmitRemark(e.target.value)} placeholder="请简述补正情况" />
              </div>
              <div style={{ display: 'flex', gap: '10px', marginTop: '12px' }}>
                <button className="btn btn-primary" style={{ width: 'auto', background: '#06b6d4' }} onClick={submitResubmit} disabled={submitting || !canResubmit}>
                  {submitting ? '提交中...' : '确认重新提交'}
                </button>
                <button className="btn btn-secondary" onClick={() => setAction(null)}>取消</button>
              </div>
              {!canResubmit && resubmitDisabledReason() && (
                <div style={{ marginTop: '8px', fontSize: '12px', color: '#dc2626' }}>
                  ⚠️ {resubmitDisabledReason()}
                </div>
              )}
            </div>
          )}

          <div className="action-bar">
            {isDispatcher && (
              <>
                <button
                  className="btn btn-success"
                  onClick={() => { setAction('verify'); setFormData({ ...formData, remark: '' }) }}
                  disabled={!canVerify}
                  title={verifyDisabledReason() || '核验通过并流转至运营经理'}
                >
                  ✓ 核验通过
                  {!canVerify && verifyDisabledReason() && <span style={{ fontSize: '10px', marginLeft: '4px', opacity: 0.7 }}>（{verifyDisabledReason()}）</span>}
                </button>
                <button
                  className="btn btn-warning"
                  onClick={() => { setAction('return'); setCorrectionContent(''); setCorrectionRemark('') }}
                  disabled={!canReturnDispatcher}
                  title={returnDispatcherDisabledReason() || '退回给客服补正'}
                >
                  ↩️ 退回补正
                  {!canReturnDispatcher && returnDispatcherDisabledReason() && <span style={{ fontSize: '10px', marginLeft: '4px', opacity: 0.7 }}>（{returnDispatcherDisabledReason()}）</span>}
                </button>
              </>
            )}
            {isOperations && (
              <>
                <button
                  className="btn btn-primary"
                  style={{ background: canArchive ? '#10b981' : '#94a3b8' }}
                  onClick={() => { setAction('archive'); setFormData({ ...formData, remark: '' }) }}
                  disabled={!canArchive}
                  title={archiveDisabledReason() || '复核归档，同步至派车系统'}
                >
                  📦 复核归档
                  {!canArchive && archiveDisabledReason() && <span style={{ fontSize: '10px', marginLeft: '4px', opacity: 0.7 }}>（{archiveDisabledReason()}）</span>}
                </button>
                <button
                  className="btn btn-warning"
                  onClick={() => { setAction('return'); setCorrectionContent(''); setCorrectionRemark('') }}
                  disabled={!canReturnOperations}
                  title={returnOperationsDisabledReason() || '复核阶段退回给客服补正，状态将回退为待审核'}
                >
                  ↩️ 复核退回补正
                  {!canReturnOperations && returnOperationsDisabledReason() && <span style={{ fontSize: '10px', marginLeft: '4px', opacity: 0.7 }}>（{returnOperationsDisabledReason()}）</span>}
                </button>
              </>
            )}
            {isCustomerService && (
              <>
                <button
                  className="btn btn-primary"
                  style={{ background: canResubmit ? '#06b6d4' : '#94a3b8' }}
                  onClick={() => { setAction('resubmit'); setResubmitRemark('') }}
                  disabled={!canResubmit}
                  title={resubmitDisabledReason() || '补正完成后重新提交给调度核验'}
                >
                  🔄 重新提交
                  {!canResubmit && resubmitDisabledReason() && <span style={{ fontSize: '10px', marginLeft: '4px', opacity: 0.8 }}>（{resubmitDisabledReason()}）</span>}
                </button>
                {canResolveCorrection && allCorrections.some(c => !c.is_resolved) && (
                  <span className="badge badge-returned" style={{ padding: '6px 10px', fontSize: '12px' }}>
                    {pendingCorrections.length} 项待补正
                  </span>
                )}
              </>
            )}
            <button
              className="btn btn-secondary"
              onClick={() => { setAction('evidence'); setEvidenceFileName(''); setEvidenceRemark('') }}
              disabled={!canAddEvidence}
              title={!canAddEvidence ? '已同步的单据无法补充证据' : '补充证据材料'}
            >
              📎 补充证据
              {!canAddEvidence && <span style={{ fontSize: '10px', marginLeft: '4px', opacity: 0.7 }}>（已归档）</span>}
            </button>
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose}>关闭</button>
        </div>
      </div>
    </div>
  )
}
