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

function formatDateTime(dateStr) {
  if (!dateStr) return '-'
  const d = new Date(dateStr)
  return d.toLocaleString('zh-CN', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
  })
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
  const [correctionRemark, setCorrectionRemark] = useState('')
  const [evidenceType, setEvidenceType] = useState('驾驶证')
  const [evidenceFileName, setEvidenceFileName] = useState('')
  const [evidenceRemark, setEvidenceRemark] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const isCustomerService = user.role === 'customer_service'
  const isDispatcher = user.role === 'dispatcher'
  const isOperations = user.role === 'operations'

  const canVerify = isDispatcher && review.status === '待审核'
  const canReturn = isDispatcher && review.status === '待审核'
  const canApprove = isDispatcher && review.status === '待审核'
  const canArchive = isOperations && review.status === '审核通过'
  const canResolveCorrection = isCustomerService && review.exception === '退回补正'
  const canAddEvidence = review.status !== '已同步'

  const submitStatusChange = async (newStatus) => {
    setSubmitting(true)
    try {
      await api.updateReviewStatus(review.id, {
        status: newStatus,
        operator: user.name,
        remark: formData.remark,
        license_status: formData.licenseStatus,
        dispatch_limit: formData.dispatchLimit,
        exception: formData.exception,
        exception_reason: formData.exceptionReason,
        next_handler: formData.nextHandler,
      })
      setAction(null)
      onUpdate()
    } catch (err) {
      alert(err.response?.data?.error || '操作失败')
    }
    setSubmitting(false)
  }

  const submitCorrection = async () => {
    if (!correctionContent) {
      alert('请输入补正内容')
      return
    }
    setSubmitting(true)
    try {
      await api.addCorrection(review.id, {
        content: correctionContent,
        corrected_by: '客服专员-张三',
        remark: correctionRemark,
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
    const remark = prompt('请输入补正说明：')
    if (remark === null) return
    setSubmitting(true)
    try {
      await api.resolveCorrection(correctionId, { remark })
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

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>
            司机审核单详情 - {review.review_no}
            <span className={`badge ${STATUS_BADGE[review.status]}`} style={{ marginLeft: '10px' }}>
              {review.status}
            </span>
            <span className={`badge ${EXCEPTION_BADGE[review.exception]}`} style={{ marginLeft: '8px' }}>
              {review.exception}
            </span>
          </h2>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>

        <div className="modal-body">
          <div className="detail-section">
            <h3>📋 基本信息</h3>
            <div className="detail-grid">
              <div className="detail-item"><span className="label">司机姓名：</span><span className="value">{review.driver_name}</span></div>
              <div className="detail-item"><span className="label">档案编号：</span><span className="value">{review.driver_id}</span></div>
              <div className="detail-item"><span className="label">身份证号：</span><span className="value">{review.id_card_no || '-'}</span></div>
              <div className="detail-item"><span className="label">联系电话：</span><span className="value">{review.phone || '-'}</span></div>
              <div className="detail-item"><span className="label">车牌号：</span><span className="value">{review.vehicle_plate || '-'}</span></div>
              <div className="detail-item"><span className="label">截止日期：</span><span className="value" style={{ color: review.is_overdue ? '#ef4444' : review.is_near_due ? '#f59e0b' : '#10b981', fontWeight: 600 }}>{formatDateTime(review.due_date).split(' ')[0]}</span></div>
              <div className="detail-item"><span className="label">创建人：</span><span className="value">{review.created_by}</span></div>
              <div className="detail-item"><span className="label">当前处理人：</span><span className="value">{review.current_handler}</span></div>
            </div>
          </div>

          <div className="detail-section">
            <h3>🔍 核验状态</h3>
            <div className="detail-grid">
              <div className="detail-item"><span className="label">证照审核：</span><span className="value">{review.license_status}</span></div>
              <div className="detail-item"><span className="label">派车限制：</span><span className="value">{review.dispatch_limit}</span></div>
              {review.exception_reason && (
                <div className="detail-item" style={{ gridColumn: '1 / -1' }}>
                  <span className="label">异常说明：</span>
                  <span className="value" style={{ color: '#dc2626' }}>{review.exception_reason}</span>
                </div>
              )}
            </div>
          </div>

          {review.corrections && review.corrections.length > 0 && (
            <div className="detail-section">
              <h3>📝 补正记录</h3>
              {review.corrections.map((c) => (
                <div key={c.id} className="correction-item">
                  <div className="content"><strong>补正要求：</strong>{c.content}</div>
                  {c.remark && <div className="content" style={{ color: '#6b7280' }}>备注：{c.remark}</div>}
                  <div className="meta">
                    <span>发起人：{c.corrected_by} · {formatDateTime(c.created_at)}</span>
                    <span>
                      {c.is_resolved ? (
                        <span className="badge badge-normal">已解决 · {formatDateTime(c.resolved_at)}</span>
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
              <h3>📎 证据材料</h3>
              {review.evidence.map((e) => (
                <div key={e.id} className="evidence-item">
                  <div className="content">
                    <strong>[{e.evidence_type}]</strong> {e.file_name}
                    {e.remark && <span style={{ color: '#6b7280', marginLeft: '10px' }}>（{e.remark}）</span>}
                  </div>
                  <div className="meta">
                    <span>上传人：{e.uploaded_by} · {formatDateTime(e.created_at)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="detail-section">
            <h3>📜 流转记录</h3>
            <ul className="timeline">
              {review.status_history && review.status_history.slice().reverse().map((h) => (
                <li key={h.id}>
                  <div className="time">{formatDateTime(h.created_at)}</div>
                  <div className="content">
                    <strong>{h.operator}</strong>
                    {h.from_status && ` ${h.from_status} → `}
                    <span className={`badge ${STATUS_BADGE[h.to_status]}`} style={{ margin: '0 4px' }}>{h.to_status}</span>
                    {h.remark && <span style={{ marginLeft: '8px', color: '#6b7280' }}>- {h.remark}</span>}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {action === 'verify' && (
            <div className="detail-section">
              <h3>✓ 核验通过（流转运营经理）</h3>
              <div className="detail-grid">
                <div className="form-group">
                  <label>证照审核状态</label>
                  <select value={formData.licenseStatus} onChange={(e) => setFormData({ ...formData, licenseStatus: e.target.value })}>
                    <option>未核验</option><option>已通过</option><option>待补证</option>
                    <option>核验退回</option><option>状态异常</option><option>临期提醒</option>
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
                <button className="btn btn-success" onClick={() => submitStatusChange('审核通过')} disabled={submitting}>
                  {submitting ? '提交中...' : '确认核验通过'}
                </button>
                <button className="btn btn-secondary" onClick={() => setAction(null)}>取消</button>
              </div>
            </div>
          )}

          {action === 'return' && (
            <div className="detail-section">
              <h3>↩️ 退回补正（流转客服专员）</h3>
              <div className="form-group">
                <label>异常类型</label>
                <select value={formData.exception} onChange={(e) => setFormData({ ...formData, exception: e.target.value })}>
                  <option>缺材料</option>
                  <option>退回补正</option>
                  <option>状态冲突</option>
                </select>
              </div>
              <div className="form-group">
                <label>补正内容</label>
                <textarea rows="3" value={correctionContent} onChange={(e) => setCorrectionContent(e.target.value)} placeholder="请输入具体的补正要求" />
              </div>
              <div className="form-group">
                <label>异常说明</label>
                <textarea rows="2" value={formData.exceptionReason} onChange={(e) => setFormData({ ...formData, exceptionReason: e.target.value })} placeholder="请输入异常原因说明" />
              </div>
              <div style={{ display: 'flex', gap: '10px', marginTop: '12px' }}>
                <button className="btn btn-warning" onClick={submitCorrection} disabled={submitting}>
                  {submitting ? '提交中...' : '确认退回补正'}
                </button>
                <button className="btn btn-secondary" onClick={() => setAction(null)}>取消</button>
              </div>
            </div>
          )}

          {action === 'archive' && (
            <div className="detail-section">
              <h3>📦 复核归档（同步至派车系统）</h3>
              <div className="form-group">
                <label>归档说明</label>
                <textarea rows="2" value={formData.remark} onChange={(e) => setFormData({ ...formData, remark: e.target.value })} placeholder="请输入归档说明" />
              </div>
              <div style={{ display: 'flex', gap: '10px', marginTop: '12px' }}>
                <button className="btn btn-success" onClick={() => submitStatusChange('已同步')} disabled={submitting}>
                  {submitting ? '提交中...' : '确认归档同步'}
                </button>
                <button className="btn btn-secondary" onClick={() => setAction(null)}>取消</button>
              </div>
            </div>
          )}

          {action === 'evidence' && (
            <div className="detail-section">
              <h3>📎 补充证据材料</h3>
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
                <button className="btn btn-primary" style={{ width: 'auto' }} onClick={submitEvidence} disabled={submitting}>
                  {submitting ? '提交中...' : '确认添加'}
                </button>
                <button className="btn btn-secondary" onClick={() => setAction(null)}>取消</button>
              </div>
            </div>
          )}

          <div className="action-bar">
            {canVerify && (
              <button className="btn btn-success" onClick={() => setAction('verify')}>
                ✓ 核验通过
              </button>
            )}
            {canReturn && (
              <button className="btn btn-warning" onClick={() => setAction('return')}>
                ↩️ 退回补正
              </button>
            )}
            {canArchive && (
              <button className="btn btn-primary" style={{ background: '#10b981' }} onClick={() => setAction('archive')}>
                📦 复核归档
              </button>
            )}
            {canAddEvidence && (
              <button className="btn btn-secondary" onClick={() => setAction('evidence')}>
                📎 补充证据
              </button>
            )}
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose}>关闭</button>
        </div>
      </div>
    </div>
  )
}
