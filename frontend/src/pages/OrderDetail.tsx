import { useState, useEffect } from 'preact/hooks'
import type {
  User, AfterSalesOrder, Attachment, ProcessRecord, AuditNote, ExceptionReason, OrderStatus
} from '../types'
import { StatusLabel, RoleLabel, ExceptionReasonLabel } from '../types'
import { orderApi } from '../api'
import dayjs from 'dayjs'

interface Props {
  user: User
  id: string
  refreshKey: number
}

export default function OrderDetail({ user, id, refreshKey }: Props) {
  const [loading, setLoading] = useState(true)
  const [order, setOrder] = useState<AfterSalesOrder | null>(null)
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [records, setRecords] = useState<ProcessRecord[]>([])
  const [auditNotes, setAuditNotes] = useState<AuditNote[]>([])
  const [exceptions, setExceptions] = useState<ExceptionReason[]>([])
  const [activeTab, setActiveTab] = useState<'detail' | 'process' | 'audit' | 'exception'>('detail')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [showProcess, setShowProcess] = useState(false)
  const [showCorrect, setShowCorrect] = useState(false)
  const [processAction, setProcessAction] = useState<'approve' | 'return' | 'reject'>('approve')
  const [reviewAction, setReviewAction] = useState<'pass' | 'return' | 'reject'>('pass')
  const [processRemark, setProcessRemark] = useState('')
  const [exceptionReason, setExceptionReason] = useState('')
  const [evidenceFiles, setEvidenceFiles] = useState<string[]>([])
  const [correctData, setCorrectData] = useState<Partial<AfterSalesOrder>>({})

  const allEvidenceOptions = [
    { key: 'refund_application', label: '退款申请书' },
    { key: 'proof_of_purchase', label: '购买凭证' },
    { key: 'product_photo', label: '商品照片' },
    { key: 'communication_record', label: '沟通记录截图' },
    { key: 'return_shipping', label: '退货物流凭证' },
    { key: 'live_replay', label: '直播回放片段' }
  ]

  const loadData = async () => {
    setLoading(true)
    try {
      const res = await orderApi.detail(id)
      if (res.code === 0) {
        setOrder(res.data.order)
        setAttachments(res.data.attachments)
        setRecords(res.data.records)
        setAuditNotes(res.data.audit_notes)
        setExceptions(res.data.exceptions)
      }
    } catch (err: any) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [id, refreshKey])

  const getStatusBadgeClass = (status: OrderStatus, overdue: boolean) => {
    if (overdue) return 'badge badge-overdue'
    const map: Record<OrderStatus, string> = {
      pending_accept: 'badge badge-pending',
      accepted: 'badge badge-accepted',
      processing: 'badge badge-processing',
      pending_review: 'badge badge-review',
      review_passed: 'badge badge-passed',
      archived: 'badge badge-archived',
      returned: 'badge badge-returned',
      rejected: 'badge badge-rejected',
      overdue: 'badge badge-overdue'
    }
    return `badge ${map[status]}`
  }

  const toggleEvidence = (key: string) => {
    setEvidenceFiles(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key])
  }

  const handleAccept = async () => {
    if (!order) return
    setError('')
    setSuccess('')
    try {
      const res = await orderApi.accept(order.id, order.version)
      if (res.code === 0) {
        setSuccess('接单成功')
        loadData()
        setTimeout(() => setSuccess(''), 3000)
      } else {
        setError(res.message)
        setTimeout(() => setError(''), 5000)
      }
    } catch (err: any) {
      setError(err.message || '操作失败')
      setTimeout(() => setError(''), 5000)
    }
  }

  const handleProcess = async () => {
    if (!order) return
    setError('')
    setSuccess('')

    if (processAction === 'approve' && evidenceFiles.length === 0) {
      setError('请至少选择一项证据材料')
      return
    }
    if (processAction === 'return' && !exceptionReason) {
      setError('退回补正请填写异常原因')
      return
    }
    try {
      const res = await orderApi.process(order.id, {
        version: order.version,
        action: processAction,
        evidence_files: evidenceFiles,
        remark: processRemark,
        exception_reason: processAction === 'return' ? exceptionReason : undefined
      })
      if (res.code === 0) {
        setSuccess('办理成功')
        setShowProcess(false)
        setProcessRemark('')
        setEvidenceFiles([])
        setExceptionReason('')
        loadData()
        setTimeout(() => setSuccess(''), 3000)
      } else {
        setError(res.message)
        setTimeout(() => setError(''), 5000)
      }
    } catch (err: any) {
      setError(err.message || '操作失败')
      setTimeout(() => setError(''), 5000)
    }
  }

  const handleReview = async () => {
    if (!order) return
    setError('')
    setSuccess('')
    if (reviewAction === 'pass' && evidenceFiles.length === 0) {
      setError('复核通过请确认已验证相关证据')
      return
    }
    try {
      const res = await orderApi.review(order.id, {
        version: order.version,
        action: reviewAction,
        evidence_files: evidenceFiles,
        remark: processRemark
      })
      if (res.code === 0) {
        setSuccess('复核完成')
        setShowProcess(false)
        setProcessRemark('')
        setEvidenceFiles([])
        loadData()
        setTimeout(() => setSuccess(''), 3000)
      } else {
        setError(res.message)
        setTimeout(() => setError(''), 5000)
      }
    } catch (err: any) {
      setError(err.message || '操作失败')
      setTimeout(() => setError(''), 5000)
    }
  }

  const handleCorrect = async () => {
    if (!order) return
    setError('')
    setSuccess('')
    try {
      const res = await orderApi.correct(order.id, {
        version: order.version,
        updates: correctData,
        remark: processRemark
      })
      if (res.code === 0) {
        setSuccess('补正成功')
        setShowCorrect(false)
        setCorrectData({})
        setProcessRemark('')
        loadData()
        setTimeout(() => setSuccess(''), 3000)
      } else {
        setError(res.message)
        setTimeout(() => setError(''), 5000)
      }
    } catch (err: any) {
      setError(err.message || '操作失败')
      setTimeout(() => setError(''), 5000)
    }
  }

  const canAccept = order && (
    (user.role === 'auditor' && order.status === 'pending_accept') ||
    (user.role === 'reviewer' && order.status === 'pending_review')
  ) && !order.is_overdue

  const canProcess = order && user.role === 'auditor' && (order.status === 'accepted' || order.status === 'processing' || order.status === 'returned')

  const canReview = order && (user.role === 'reviewer' || user.role === 'admin') && (order.status === 'pending_review' || order.status === 'processing')

  const canCorrect = order && user.role === 'registrar' && order.status === 'returned'

  if (loading) {
    return <div className="empty">加载中...</div>
  }

  if (!order) {
    return <div className="empty">售后处理单不存在</div>
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">
            <a href="#/orders" style={{ color: '#6b7280', marginRight: '8px' }}>← 返回列表</a>
            售后处理单详情
          </div>
          <div style={{ marginTop: '8px' }}>
            <span style={{ fontSize: '16px', fontWeight: '600' }}>{order.order_no}</span>
            <span className={getStatusBadgeClass(order.status, order.is_overdue)} style={{ marginLeft: '12px' }}>
              {order.is_overdue ? '已超期' : StatusLabel[order.status]}
            </span>
            {order.import_batch_id && <span className="badge badge-accepted" style={{ marginLeft: '8px' }}>批次导入</span>}
          </div>
        </div>
        <div className="page-actions">
          {canAccept && <button className="btn btn-primary" onClick={handleAccept}>接单</button>}
          {canProcess && (
            <button className="btn btn-primary" onClick={() => { setShowProcess(true); setProcessAction('approve'); }}>办理</button>
          )}
          {canReview && (
            <button className="btn btn-success" onClick={() => { setShowProcess(true); setReviewAction('pass'); }}>复核</button>
          )}
          {canCorrect && (
            <button className="btn btn-warning" onClick={() => setShowCorrect(true)}>补正</button>
          )}
          <button className="btn btn-secondary" onClick={loadData}>刷新</button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {order.is_overdue && (
        <div className="alert alert-error">
          ⚠️ 此单已超期！截止时间：{dayjs(order.deadline_at).format('YYYY-MM-DD HH:mm')}，
          超期时长：{dayjs().diff(dayjs(order.deadline_at), 'hour')} 小时
        </div>
      )}

      <div className="tabs">
        <div className={`tab ${activeTab === 'detail' ? 'active' : ''}`} onClick={() => setActiveTab('detail')}>基本信息</div>
        <div className={`tab ${activeTab === 'process' ? 'active' : ''}`} onClick={() => setActiveTab('process')}>处理记录 ({records.length})</div>
        <div className={`tab ${activeTab === 'audit' ? 'active' : ''}`} onClick={() => setActiveTab('audit')}>审计备注 ({auditNotes.length})</div>
        <div className={`tab ${activeTab === 'exception' ? 'active' : ''}`} onClick={() => setActiveTab('exception')}>异常记录 ({exceptions.length})</div>
      </div>

      {activeTab === 'detail' && (
        <div className="card">
          <div className="section-title">售后处理单信息</div>
          <div className="detail-grid">
            <div className="detail-item">
              <div className="label">售后处理单号</div>
              <div className="value">{order.order_no}</div>
            </div>
            <div className="detail-item">
              <div className="label">状态</div>
              <div className="value">
                <span className={getStatusBadgeClass(order.status, order.is_overdue)}>
                  {order.is_overdue ? '已超期' : StatusLabel[order.status]}
                </span>
              </div>
            </div>
            <div className="detail-item">
              <div className="label">直播场次ID</div>
              <div className="value">{order.live_stream_id || '-'}</div>
            </div>
            <div className="detail-item">
              <div className="label">商品信息</div>
              <div className="value">{order.product_name} ({order.product_id || '-'})</div>
            </div>
            <div className="detail-item">
              <div className="label">买家信息</div>
              <div className="value">{order.buyer_name} ({order.buyer_id || '-'})</div>
            </div>
            <div className="detail-item">
              <div className="label">退款金额</div>
              <div className="value" style={{ color: '#dc2626' }}>¥{order.refund_amount.toFixed(2)}</div>
            </div>
            <div className="detail-item">
              <div className="label">当前处理角色</div>
              <div className="value">
                {order.current_handler === 'registrar' && RoleLabel.registrar}
                {order.current_handler === 'auditor' && RoleLabel.auditor}
                {order.current_handler === 'reviewer' && RoleLabel.reviewer}
              </div>
            </div>
            <div className="detail-item">
              <div className="label">版本号</div>
              <div className="value">v{order.version}</div>
            </div>
            <div className="detail-item">
              <div className="label">创建人</div>
              <div className="value">{order.created_by}</div>
            </div>
            <div className="detail-item">
              <div className="label">截止时间</div>
              <div className="value" style={{ color: order.is_overdue ? '#dc2626' : '' }}>
                {dayjs(order.deadline_at).format('YYYY-MM-DD HH:mm')}
              </div>
            </div>
            <div className="detail-item" style={{ gridColumn: '1 / -1' }}>
              <div className="label">售后原因</div>
              <div className="value">{order.reason || '-'}</div>
            </div>
          </div>

          <div className="section-title" style={{ marginTop: '24px' }}>证据材料 ({attachments.length})</div>
          {attachments.length === 0 ? (
            <div className="empty">暂无证据材料</div>
          ) : (
            <div>
              {attachments.map(att => (
                <span key={att.id} className="attachment-item">
                  📎 {att.file_name}
                  <a href={att.file_url} target="_blank">查看</a>
                  <span style={{ color: '#6b7280', fontSize: '12px' }}>
                    ({att.uploaded_by} · {dayjs(att.uploaded_at).format('MM-DD HH:mm')})
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'process' && (
        <div className="card">
          <div className="section-title">处理记录</div>
          {records.length === 0 ? (
            <div className="empty">暂无处理记录</div>
          ) : (
            <div>
              {records.map(r => (
                <div className="record-item" key={r.id}>
                  <div className="record-header">
                    <span>
                      👤 {r.operator_name} ({RoleLabel[r.operator_role]}) ·
                      <span style={{ marginLeft: '6px' }}>v{r.version}</span>
                    </span>
                    <span>{dayjs(r.created_at).format('YYYY-MM-DD HH:mm:ss')}</span>
                  </div>
                  <div className="record-action">
                    {r.action}：
                    <span className={getStatusBadgeClass(r.from_status, false)} style={{ marginRight: '6px' }}>
                      {StatusLabel[r.from_status]}
                    </span>
                    →
                    <span className={getStatusBadgeClass(r.to_status, false)} style={{ marginLeft: '6px' }}>
                      {StatusLabel[r.to_status]}
                    </span>
                  </div>
                  {r.evidence_provided.length > 0 && (
                    <div style={{ fontSize: '12px', color: '#6b7280', marginTop: '4px' }}>
                      证据：{r.evidence_provided.map(e => allEvidenceOptions.find(o => o.key === e)?.label || e).join('、')}
                    </div>
                  )}
                  {r.remark && <div className="record-remark">备注：{r.remark}</div>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="card">
          <div className="section-title">审计备注</div>
          {auditNotes.length === 0 ? (
            <div className="empty">暂无审计备注</div>
          ) : (
            <div>
              {auditNotes.map(n => (
                <div className="record-item" key={n.id}>
                  <div className="record-header">
                    <span>👤 {n.operator_name}</span>
                    <span>{dayjs(n.created_at).format('YYYY-MM-DD HH:mm:ss')}</span>
                  </div>
                  <div className="record-action">
                    {n.note_type === 'exception' && <span className="badge badge-returned">异常</span>}
                    {n.note_type === 'comment' && <span className="badge badge-accepted">备注</span>}
                    {n.note_type === 'correction' && <span className="badge badge-warning">补正</span>}
                  </div>
                  <div className="record-remark">{n.content}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'exception' && (
        <div className="card">
          <div className="section-title">异常记录</div>
          {exceptions.length === 0 ? (
            <div className="empty">暂无异常记录</div>
          ) : (
            <div>
              {exceptions.map(e => (
                <div key={e.id} className={`exception-item ${e.resolved ? 'resolved' : ''}`}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <span style={{ fontWeight: '600' }}>
                      <span className={`badge ${e.resolved ? 'badge-passed' : 'badge-returned'}`} style={{ marginRight: '8px' }}>
                        {e.resolved ? '已解决' : '未解决'}
                      </span>
                      {ExceptionReasonLabel[e.reason_code] || e.reason_code}
                    </span>
                    <span style={{ fontSize: '12px', color: '#6b7280' }}>{dayjs(e.created_at).format('MM-DD HH:mm')}</span>
                  </div>
                  <div style={{ fontSize: '13px' }}>{e.description}</div>
                  <div style={{ fontSize: '12px', color: '#6b7280', marginTop: '4px' }}>详情：{e.detail}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {showProcess && (
        <div className="modal-mask" onClick={() => setShowProcess(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">
                {canProcess ? '办理售后处理单' : '复核售后处理单'}
              </div>
              <button className="modal-close" onClick={() => setShowProcess(false)}>×</button>
            </div>
            <div className="modal-body">
              {error && <div className="alert alert-error">{error}</div>}
              <div className="form-group">
                <label className="form-label">处理动作</label>
                {canProcess ? (
                  <select className="form-control" value={processAction} onChange={(e) => setProcessAction(e.currentTarget.value as any)}>
                    <option value="approve">核验通过 → 提交复核</option>
                    <option value="return">退回补正 → 登记员</option>
                    <option value="reject">驳回申请</option>
                  </select>
                ) : (
                  <select className="form-control" value={reviewAction} onChange={(e) => setReviewAction(e.currentTarget.value as any)}>
                    <option value="pass">验收通过 → 归档</option>
                    <option value="return">退回核验 → 审核主管</option>
                    <option value="reject">驳回申请</option>
                  </select>
                )}
              </div>

              {((canProcess && processAction === 'approve') || (canReview && reviewAction === 'pass')) && (
                <div className="form-group">
                  <label className="form-label">已核验证据材料 *</label>
                  <div className="evidence-checkboxes">
                    {allEvidenceOptions.map(opt => (
                      <label key={opt.key}>
                        <input
                          type="checkbox"
                          checked={evidenceFiles.includes(opt.key)}
                          onChange={() => toggleEvidence(opt.key)}
                        />
                        {opt.label}
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {canProcess && processAction === 'return' && (
                <div className="form-group">
                  <label className="form-label">异常/退回原因 *</label>
                  <select className="form-control" value={exceptionReason} onChange={(e) => setExceptionReason(e.currentTarget.value)}>
                    <option value="">请选择原因</option>
                    <option value="missing_evidence">缺少必要证据材料</option>
                    <option value="data_conflict">线上线下数据冲突</option>
                    <option value="incomplete_info">登记信息不完整</option>
                    <option value="amount_error">退款金额有误</option>
                    <option value="other">其他原因</option>
                  </select>
                </div>
              )}

              <div className="form-group">
                <label className="form-label">备注说明</label>
                <textarea
                  className="form-control"
                  placeholder="请填写处理备注"
                  value={processRemark}
                  onInput={(e) => setProcessRemark(e.currentTarget.value)}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowProcess(false)}>取消</button>
              <button className="btn btn-primary" onClick={canProcess ? handleProcess : handleReview}>
                确认提交
              </button>
            </div>
          </div>
        </div>
      )}

      {showCorrect && (
        <div className="modal-mask" onClick={() => setShowCorrect(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">补正售后处理单</div>
              <button className="modal-close" onClick={() => setShowCorrect(false)}>×</button>
            </div>
            <div className="modal-body">
              {error && <div className="alert alert-error">{error}</div>}
              <div className="alert alert-warning">
                当前单已被退回，请根据处理记录补正相关信息。
              </div>
              <div className="form-group">
                <label className="form-label">商品名称</label>
                <input
                  className="form-control"
                  value={correctData.product_name || order.product_name}
                  onInput={(e) => setCorrectData({ ...correctData, product_name: e.currentTarget.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">买家姓名</label>
                <input
                  className="form-control"
                  value={correctData.buyer_name || order.buyer_name}
                  onInput={(e) => setCorrectData({ ...correctData, buyer_name: e.currentTarget.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">退款金额</label>
                <input
                  type="number"
                  className="form-control"
                  value={correctData.refund_amount ?? order.refund_amount}
                  onInput={(e) => setCorrectData({ ...correctData, refund_amount: parseFloat(e.currentTarget.value) || 0 })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">售后原因</label>
                <textarea
                  className="form-control"
                  value={correctData.reason || order.reason}
                  onInput={(e) => setCorrectData({ ...correctData, reason: e.currentTarget.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">补正说明</label>
                <textarea
                  className="form-control"
                  placeholder="请说明补正内容"
                  value={processRemark}
                  onInput={(e) => setProcessRemark(e.currentTarget.value)}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowCorrect(false)}>取消</button>
              <button className="btn btn-primary" onClick={handleCorrect}>提交补正</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
