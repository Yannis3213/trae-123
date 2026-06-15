import { useState, useEffect, useCallback } from 'react';
import {
  getInvoiceDetail,
  reviewInvoice,
  archiveInvoice,
  returnInvoice,
  resubmitInvoice,
  addAuditRemark,
  supplementMaterials,
  getStatusDisplayName,
  getRoleDisplayName,
  getPriorityDisplayName,
  getStatusColor,
  getPriorityColor,
  isOverdue,
  isApproaching,
  formatDate,
  formatDateTime,
  type Invoice,
  type Attachment,
  type ProcessingRecord,
  type AuditRemark,
  type ExceptionLog,
} from '../lib/api';

interface InvoiceDetailProps {
  invoiceId: number;
  highlightExceptionLogId?: number;
  onBack: () => void;
}

export default function InvoiceDetail({ invoiceId, highlightExceptionLogId, onBack }: InvoiceDetailProps) {
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [processingRecords, setProcessingRecords] = useState<ProcessingRecord[]>([]);
  const [auditRemarks, setAuditRemarks] = useState<AuditRemark[]>([]);
  const [exceptionLogs, setExceptionLogs] = useState<ExceptionLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [activeTab, setActiveTab] = useState<'info' | 'records' | 'audit' | 'exception'>('info');

  const [showReviewModal, setShowReviewModal] = useState(false);
  const [showArchiveModal, setShowArchiveModal] = useState(false);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [showResubmitModal, setShowResubmitModal] = useState(false);
  const [showAddRemarkModal, setShowAddRemarkModal] = useState(false);
  const [showSupplementModal, setShowSupplementModal] = useState(false);

  const [returnReason, setReturnReason] = useState('');
  const [auditRemarkText, setAuditRemarkText] = useState('');
  const [resubmitRemark, setResubmitRemark] = useState('');
  const [resubmitAttachments, setResubmitAttachments] = useState('');
  const [supplementAttachments, setSupplementAttachments] = useState('');
  const [supplementVerification, setSupplementVerification] = useState('');
  const [supplementEntry, setSupplementEntry] = useState('');
  const [supplementRemark, setSupplementRemark] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchDetail = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getInvoiceDetail(invoiceId);
      setInvoice(data.invoice);
      setAttachments(data.attachments);
      setProcessingRecords(data.processing_records);
      setAuditRemarks(data.audit_remarks);
      setExceptionLogs(data.exception_logs);
    } catch (err: any) {
      setError(err.message || '加载失败');
    } finally {
      setLoading(false);
    }
  }, [invoiceId]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  useEffect(() => {
    if (highlightExceptionLogId && exceptionLogs.length > 0) {
      setActiveTab('exception');
      const timer = setTimeout(() => {
        const el = document.getElementById(`exception-log-${highlightExceptionLogId}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [highlightExceptionLogId, exceptionLogs]);

  const currentUserStr = typeof window !== 'undefined' ? localStorage.getItem('currentUser') : null;
  const currentUser = currentUserStr ? JSON.parse(currentUserStr) : null;

  const isCurrentHandler = invoice && currentUser && invoice.current_handler === currentUser.username;

  const canReview = isCurrentHandler && currentUser?.role === 'expense_accountant' && invoice?.status === 'pending_review';
  const canArchive = isCurrentHandler && currentUser?.role === 'finance_manager' && invoice?.status === 'review_passed';
  const canReturn = isCurrentHandler && (
    (currentUser?.role === 'expense_accountant' && (invoice?.status === 'pending_review' || invoice?.status === 'materials_missing')) ||
    (currentUser?.role === 'finance_manager' && invoice?.status === 'review_passed')
  );
  const canResubmit = isCurrentHandler && currentUser?.role === 'reimbursement_specialist' &&
    (invoice?.status === 'returned' || invoice?.status === 'materials_missing');
  const canSupplement = isCurrentHandler && currentUser?.role === 'reimbursement_specialist' &&
    (invoice?.status === 'materials_missing' || invoice?.status === 'returned');

  const handleReview = async (pass: boolean) => {
    if (!invoice) return;
    setSubmitting(true);
    setError('');
    try {
      await reviewInvoice(invoice.id, {
        version: invoice.version,
        pass,
        reason: pass ? undefined : returnReason,
        audit_remark: auditRemarkText || undefined,
      });
      setShowReviewModal(false);
      setReturnReason('');
      setAuditRemarkText('');
      setSuccess(pass ? '审核通过成功' : '退回成功');
      setTimeout(() => setSuccess(''), 3000);
      fetchDetail();
    } catch (err: any) {
      setError(err.message || '操作失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleArchive = async () => {
    if (!invoice) return;
    setSubmitting(true);
    setError('');
    try {
      await archiveInvoice(invoice.id, {
        version: invoice.version,
        audit_remark: auditRemarkText || undefined,
      });
      setShowArchiveModal(false);
      setAuditRemarkText('');
      setSuccess('归档成功，来自财务共享中心-月底集中处理发票处理单系统');
      setTimeout(() => setSuccess(''), 3000);
      fetchDetail();
    } catch (err: any) {
      setError(err.message || '操作失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReturn = async () => {
    if (!invoice) return;
    if (!returnReason.trim()) {
      setError('请填写退回原因');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await returnInvoice(invoice.id, {
        version: invoice.version,
        reason: returnReason,
        audit_remark: auditRemarkText || undefined,
      });
      setShowReturnModal(false);
      setReturnReason('');
      setAuditRemarkText('');
      setSuccess('退回成功');
      setTimeout(() => setSuccess(''), 3000);
      fetchDetail();
    } catch (err: any) {
      setError(err.message || '操作失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResubmit = async () => {
    if (!invoice) return;
    setSubmitting(true);
    setError('');
    try {
      await resubmitInvoice(invoice.id, {
        version: invoice.version,
        remark: resubmitRemark || undefined,
      });
      setShowResubmitModal(false);
      setResubmitRemark('');
      setSuccess('重新提交成功');
      setTimeout(() => setSuccess(''), 3000);
      fetchDetail();
    } catch (err: any) {
      setError(err.message || '操作失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSupplement = async () => {
    if (!invoice) return;
    if (!supplementAttachments.trim()) {
      setError('请至少补充一个附件');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const attachments = supplementAttachments
        .split(/[,，\n]/)
        .map(s => s.trim())
        .filter(s => s.length > 0);

      await supplementMaterials(invoice.id, {
        version: invoice.version,
        attachments,
        verification_result: supplementVerification || undefined,
        entry_confirmation: supplementEntry || undefined,
        remark: supplementRemark || undefined,
      });

      setShowSupplementModal(false);
      setSupplementAttachments('');
      setSupplementVerification('');
      setSupplementEntry('');
      setSupplementRemark('');
      setSuccess('补录成功，来自财务共享中心-月底集中处理发票处理单系统');
      setTimeout(() => setSuccess(''), 3000);
      fetchDetail();
    } catch (err: any) {
      setError(err.message || '补录失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddAuditRemark = async () => {
    if (!invoice) return;
    if (!auditRemarkText.trim()) {
      setError('请填写备注内容');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await addAuditRemark(invoice.id, auditRemarkText);
      setShowAddRemarkModal(false);
      setAuditRemarkText('');
      setSuccess('添加备注成功');
      setTimeout(() => setSuccess(''), 3000);
      fetchDetail();
    } catch (err: any) {
      setError(err.message || '操作失败');
    } finally {
      setSubmitting(false);
    }
  };

  const getDueStatusClass = (dueDate: string) => {
    if (isOverdue(dueDate)) return 'overdue';
    if (isApproaching(dueDate)) return 'approaching';
    return 'normal';
  };

  const getDueStatusText = (dueDate: string) => {
    if (isOverdue(dueDate)) return '已逾期';
    if (isApproaching(dueDate)) return '临期';
    return '正常';
  };

  if (loading && !invoice) {
    return <div style={{ padding: '40px', textAlign: 'center' }}>加载中...</div>;
  }

  if (!invoice) {
    return <div style={{ padding: '40px', textAlign: 'center' }}>未找到发票处理单</div>;
  }

  return (
    <div>
      <div className="back-link" onClick={onBack}>
        ← 返回列表
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="card">
        <div className="card-header">
          <div>
            <h2 style={{ marginBottom: 8 }}>{invoice.invoice_no}</h2>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <span
                className="status-badge"
                style={{ backgroundColor: getStatusColor(invoice.status) }}
              >
                {getStatusDisplayName(invoice.status)}
              </span>
              <span
                className="priority-badge"
                style={{ backgroundColor: getPriorityColor(invoice.priority) }}
              >
                优先级：{getPriorityDisplayName(invoice.priority)}
              </span>
              <span className={`due-warning ${getDueStatusClass(invoice.due_date)}`}>
                {getDueStatusText(invoice.due_date)} · 截止 {formatDate(invoice.due_date)}
              </span>
              <span style={{ fontSize: 12, color: '#6b7280' }}>
                版本：v{invoice.version}
              </span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {canReview && (
              <>
                <button className="btn btn-success" onClick={() => setShowReviewModal(true)}>
                  审核通过
                </button>
                <button className="btn btn-danger" onClick={() => setShowReturnModal(true)}>
                  退回
                </button>
              </>
            )}
            {canArchive && (
              <button className="btn btn-primary" onClick={() => setShowArchiveModal(true)}>
                归档
              </button>
            )}
            {canReturn && !canReview && (
              <button className="btn btn-danger" onClick={() => setShowReturnModal(true)}>
                退回补正
              </button>
            )}
            {canResubmit && (
              <button className="btn btn-primary" onClick={() => setShowResubmitModal(true)}>
                重新提交
              </button>
            )}
            {canSupplement && (
              <button className="btn btn-warning" onClick={() => setShowSupplementModal(true)}>
                财务共享中心-月底集中处理发票处理单系统
              </button>
            )}
            <button className="btn btn-outline" onClick={() => setShowAddRemarkModal(true)}>
              添加审计备注
            </button>
          </div>
        </div>

        {invoice.exception_tags && invoice.exception_tags.length > 0 && (
          <div className="alert alert-warning">
            <strong>异常标签：</strong>
            {invoice.exception_tags.map((tag, idx) => (
              <span key={idx} style={{ marginRight: 8 }}>{tag}</span>
            ))}
          </div>
        )}

        <div className="tabs">
          <div
            className={`tab ${activeTab === 'info' ? 'active' : ''}`}
            onClick={() => setActiveTab('info')}
          >
            基本信息
          </div>
          <div
            className={`tab ${activeTab === 'records' ? 'active' : ''}`}
            onClick={() => setActiveTab('records')}
          >
            处理记录
          </div>
          <div
            className={`tab ${activeTab === 'audit' ? 'active' : ''}`}
            onClick={() => setActiveTab('audit')}
          >
            审计备注
          </div>
          <div
            className={`tab ${activeTab === 'exception' ? 'active' : ''}`}
            onClick={() => setActiveTab('exception')}
          >
            异常日志
          </div>
        </div>

        {activeTab === 'info' && (
          <div className="detail-grid">
            <div>
              <div className="detail-section">
                <h3>供应商发票</h3>
                <div className="detail-row">
                  <span className="detail-label">发票号</span>
                  <span className="detail-value">{invoice.invoice_no}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">供应商</span>
                  <span className="detail-value">{invoice.supplier_name}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">开票日期</span>
                  <span className="detail-value">{formatDate(invoice.invoice_date)}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">金额</span>
                  <span className="detail-value">¥{invoice.amount.toFixed(2)}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">税额</span>
                  <span className="detail-value">¥{invoice.tax_amount.toFixed(2)}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">价税合计</span>
                  <span className="detail-value" style={{ fontWeight: 600, fontSize: 16 }}>
                    ¥{invoice.total_amount.toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="detail-section">
                <h3>验真匹配</h3>
                <div className="detail-row">
                  <span className="detail-label">验真结果</span>
                  <span className="detail-value">
                    {invoice.verification_result || '待验真'}
                  </span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">匹配状态</span>
                  <span className="detail-value">
                    {invoice.status === 'pending_review' ? '待审核' :
                      invoice.status === 'review_passed' ? '已匹配' :
                      invoice.status === 'synced' ? '已匹配' : '未通过'}
                  </span>
                </div>
              </div>

              <div className="detail-section">
                <h3>入账确认</h3>
                <div className="detail-row">
                  <span className="detail-label">入账状态</span>
                  <span className="detail-value">
                    {invoice.entry_confirmation || '待入账'}
                  </span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">归档来源</span>
                  <span className="detail-value">
                    {invoice.status === 'synced' ? '财务共享中心-月底集中处理发票处理单系统' : '待归档'}
                  </span>
                </div>
              </div>
            </div>

            <div>
              <div className="detail-section">
                <h3>处理进度</h3>
                <div className="detail-row">
                  <span className="detail-label">责任人</span>
                  <span className="detail-value">{invoice.responsible_person}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">当前处理人</span>
                  <span className="detail-value" style={{ fontWeight: 500 }}>
                    {invoice.current_handler}
                    {currentUser?.username === invoice.current_handler && (
                      <span style={{ color: '#10b981', marginLeft: 6, fontSize: 12 }}>
                        （我）
                      </span>
                    )}
                  </span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">截止时间</span>
                  <span className={`detail-value due-warning ${getDueStatusClass(invoice.due_date)}`}>
                    {formatDate(invoice.due_date)} ({getDueStatusText(invoice.due_date)})
                  </span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">优先级</span>
                  <span className="detail-value">
                    <span
                      className="priority-badge"
                      style={{ backgroundColor: getPriorityColor(invoice.priority) }}
                    >
                      {getPriorityDisplayName(invoice.priority)}
                    </span>
                  </span>
                </div>
              </div>

              <div className="detail-section">
                <h3>附件 ({attachments.length})</h3>
                {attachments.length === 0 ? (
                  <div style={{ color: '#9ca3af', fontSize: 14 }}>暂无附件</div>
                ) : (
                  attachments.map((att) => (
                    <div key={att.id} className="attachment-item">
                      <span className="attachment-icon">📄</span>
                      <div className="attachment-info">
                        <div className="attachment-name">{att.file_name}</div>
                        <div className="attachment-meta">
                          {(att.file_size / 1024).toFixed(1)} KB · {att.uploaded_by} · {formatDateTime(att.uploaded_at)}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="detail-section">
                <h3>退回原因</h3>
                {processingRecords.filter(r => r.return_reason).length === 0 ? (
                  <div style={{ color: '#9ca3af', fontSize: 14 }}>暂无退回记录</div>
                ) : (
                  processingRecords
                    .filter(r => r.return_reason)
                    .slice(0, 3)
                    .map((record) => (
                      <div key={record.id} style={{
                        padding: '10px 12px',
                        background: '#fef2f2',
                        borderRadius: 6,
                        marginBottom: 8,
                        borderLeft: '3px solid #ef4444',
                      }}>
                        <div style={{ fontSize: 13, color: '#991b1b', fontWeight: 500 }}>
                          {record.action} - {record.operator}
                        </div>
                        <div style={{ fontSize: 13, color: '#1f2937', marginTop: 4 }}>
                          {record.return_reason}
                        </div>
                        <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 4 }}>
                          {formatDateTime(record.created_at)}
                        </div>
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'records' && (
          <div className="detail-section">
            <h3>处理记录</h3>
            <div className="timeline">
              {processingRecords.length === 0 ? (
                <div style={{ color: '#9ca3af' }}>暂无处理记录</div>
              ) : (
                processingRecords.map((record) => (
                  <div key={record.id} className="timeline-item">
                    <div>
                      <span className="timeline-action">{record.action}</span>
                      <span className="timeline-time">{formatDateTime(record.created_at)}</span>
                    </div>
                    <div className="timeline-operator">
                      {record.operator} ({getRoleDisplayName(record.operator_role)})
                    </div>
                    {record.from_status && (
                      <div style={{ fontSize: 12, color: '#6b7280', marginTop: 4 }}>
                        状态：{getStatusDisplayName(record.from_status)} → {getStatusDisplayName(record.to_status)}
                      </div>
                    )}
                    {record.result && (
                      <div className="timeline-detail">
                        <strong>处理结果：</strong>{record.result}
                      </div>
                    )}
                    {record.return_reason && (
                      <div className="timeline-detail" style={{ background: '#fef2f2' }}>
                        <strong>退回原因：</strong>{record.return_reason}
                      </div>
                    )}
                    {record.audit_remark && (
                      <div className="timeline-detail" style={{ background: '#eff6ff' }}>
                        <strong>审计备注：</strong>{record.audit_remark}
                      </div>
                    )}
                    <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 6 }}>
                      版本：v{record.version}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === 'audit' && (
          <div className="detail-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 style={{ marginBottom: 0 }}>审计备注</h3>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => setShowAddRemarkModal(true)}
              >
                添加备注
              </button>
            </div>
            {auditRemarks.length === 0 ? (
              <div style={{ color: '#9ca3af' }}>暂无审计备注</div>
            ) : (
              auditRemarks.map((remark) => (
                <div key={remark.id} className="audit-remark-item">
                  <div className="audit-remark-content">{remark.remark}</div>
                  <div className="audit-remark-meta">
                    {remark.operator} ({getRoleDisplayName(remark.operator_role)}) · {formatDateTime(remark.created_at)}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'exception' && (
          <div className="detail-section">
            <h3>异常日志</h3>
            <div className="alert alert-info" style={{ marginTop: 0 }}>
              异常日志仅作为证据参考，不能替代详情页的真实处理结果。真实状态以处理记录为准。
            </div>
            {exceptionLogs.length === 0 ? (
              <div style={{ color: '#9ca3af' }}>暂无异常日志</div>
            ) : (
              exceptionLogs.map((log) => {
                const isHighlighted = log.id === highlightExceptionLogId;
                return (
                  <div
                    key={log.id}
                    id={`exception-log-${log.id}`}
                    className="audit-remark-item"
                    style={{
                      borderLeft: isHighlighted ? '4px solid #ef4444' : '3px solid #f59e0b',
                      paddingLeft: 12,
                      background: isHighlighted ? '#fef2f2' : 'transparent',
                      transition: 'background 0.3s ease',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <strong style={{ color: isHighlighted ? '#dc2626' : '#92400e' }}>
                          {log.exception_type}
                        </strong>
                        {isHighlighted && (
                          <span style={{ fontSize: 11, color: '#ef4444', background: '#fee2e2', padding: '1px 6px', borderRadius: 4 }}>
                            定位中
                          </span>
                        )}
                      </div>
                      <span style={{
                        fontSize: 12,
                        padding: '2px 8px',
                        borderRadius: 4,
                        background: log.resolved ? '#d1fae5' : '#fef3c7',
                        color: log.resolved ? '#065f46' : '#92400e',
                      }}>
                        {log.resolved ? '已解决' : '未解决'}
                      </span>
                    </div>
                    <div className="audit-remark-content">{log.description}</div>
                    {log.evidence && (
                      <div style={{ fontSize: 12, color: '#6b7280', marginTop: 4 }}>
                        <strong>证据：</strong>{log.evidence}
                      </div>
                    )}
                    <div className="audit-remark-meta">
                      日志ID：<span style={{ fontFamily: 'monospace' }}>#{log.id}</span> · 上报人：{log.reported_by} · {formatDateTime(log.created_at)}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {showReviewModal && (
        <div className="modal-overlay" onClick={() => setShowReviewModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>审核通过</h3>
              <button className="modal-close" onClick={() => setShowReviewModal(false)}>×</button>
            </div>
            <p>确定要审核通过这张发票处理单吗？</p>
            <div className="form-group">
              <label>审计备注（选填）</label>
              <textarea
                value={auditRemarkText}
                onChange={(e) => setAuditRemarkText(e.target.value)}
                placeholder="请输入审计备注"
              />
            </div>
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setShowReviewModal(false)} disabled={submitting}>
                取消
              </button>
              <button className="btn btn-success" onClick={() => handleReview(true)} disabled={submitting}>
                {submitting ? '处理中...' : '确认通过'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showArchiveModal && (
        <div className="modal-overlay" onClick={() => setShowArchiveModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>归档确认</h3>
              <button className="modal-close" onClick={() => setShowArchiveModal(false)}>×</button>
            </div>
            <p>确定要归档这张发票处理单吗？归档来源将标记为"财务共享中心-月底集中处理发票处理单系统"。</p>
            <div className="form-group">
              <label>审计备注（选填）</label>
              <textarea
                value={auditRemarkText}
                onChange={(e) => setAuditRemarkText(e.target.value)}
                placeholder="请输入审计备注"
              />
            </div>
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setShowArchiveModal(false)} disabled={submitting}>
                取消
              </button>
              <button className="btn btn-primary" onClick={handleArchive} disabled={submitting}>
                {submitting ? '处理中...' : '确认归档'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showReturnModal && (
        <div className="modal-overlay" onClick={() => setShowReturnModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>退回</h3>
              <button className="modal-close" onClick={() => setShowReturnModal(false)}>×</button>
            </div>
            <div className="form-group">
              <label>退回原因 *</label>
              <textarea
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                placeholder="请输入退回原因"
              />
            </div>
            <div className="form-group">
              <label>审计备注（选填）</label>
              <textarea
                value={auditRemarkText}
                onChange={(e) => setAuditRemarkText(e.target.value)}
                placeholder="请输入审计备注"
              />
            </div>
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setShowReturnModal(false)} disabled={submitting}>
                取消
              </button>
              <button className="btn btn-danger" onClick={handleReturn} disabled={submitting}>
                {submitting ? '处理中...' : '确认退回'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showResubmitModal && (
        <div className="modal-overlay" onClick={() => setShowResubmitModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>重新提交</h3>
              <button className="modal-close" onClick={() => setShowResubmitModal(false)}>×</button>
            </div>
            <p>补录完成后，确定要重新提交审核吗？</p>
            <div className="form-group">
              <label>补录说明（选填）</label>
              <textarea
                value={resubmitRemark}
                onChange={(e) => setResubmitRemark(e.target.value)}
                placeholder="请输入补录说明"
              />
            </div>
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setShowResubmitModal(false)} disabled={submitting}>
                取消
              </button>
              <button className="btn btn-primary" onClick={handleResubmit} disabled={submitting}>
                {submitting ? '提交中...' : '确认提交'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showAddRemarkModal && (
        <div className="modal-overlay" onClick={() => setShowAddRemarkModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>添加审计备注</h3>
              <button className="modal-close" onClick={() => setShowAddRemarkModal(false)}>×</button>
            </div>
            <div className="form-group">
              <label>备注内容 *</label>
              <textarea
                value={auditRemarkText}
                onChange={(e) => setAuditRemarkText(e.target.value)}
                placeholder="请输入备注内容"
              />
            </div>
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setShowAddRemarkModal(false)} disabled={submitting}>
                取消
              </button>
              <button className="btn btn-primary" onClick={handleAddAuditRemark} disabled={submitting}>
                {submitting ? '提交中...' : '确认添加'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showSupplementModal && invoice && (
        <div className="modal-overlay" onClick={() => setShowSupplementModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>财务共享中心-月底集中处理发票处理单系统 - 缺材料补录</h3>
              <button className="modal-close" onClick={() => setShowSupplementModal(false)}>×</button>
            </div>

            <div style={{ marginBottom: 12, padding: '12px', backgroundColor: '#fef3c7', borderRadius: '6px' }}>
              <div><strong>发票号：</strong>{invoice.invoice_no}</div>
              <div><strong>供应商：</strong>{invoice.supplier_name}</div>
              <div><strong>当前状态：</strong>{getStatusDisplayName(invoice.status)}</div>
              <div><strong>截止日期：</strong>{formatDate(invoice.due_date)}</div>
              <div><strong>当前版本：</strong>v{invoice.version}</div>
            </div>

            <div className="form-group">
              <label>补录附件（必填，多个用逗号分隔）*</label>
              <textarea
                value={supplementAttachments}
                onChange={(e) => setSupplementAttachments(e.target.value)}
                placeholder="请输入补录附件名称，多个用逗号分隔，如：补充材料1.pdf,补充说明.docx"
                rows={3}
              />
            </div>

            <div className="form-group">
              <label>验真匹配结果</label>
              <input
                type="text"
                value={supplementVerification}
                onChange={(e) => setSupplementVerification(e.target.value)}
                placeholder="请输入验真匹配结果（如：已通过发票验真系统核验）"
              />
            </div>

            <div className="form-group">
              <label>入账确认</label>
              <input
                type="text"
                value={supplementEntry}
                onChange={(e) => setSupplementEntry(e.target.value)}
                placeholder="请输入入账确认信息（如：已核对应付账款科目）"
              />
            </div>

            <div className="form-group">
              <label>补录备注</label>
              <textarea
                value={supplementRemark}
                onChange={(e) => setSupplementRemark(e.target.value)}
                placeholder="请输入补录备注说明"
                rows={2}
              />
            </div>

            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setShowSupplementModal(false)} disabled={submitting}>
                取消
              </button>
              <button className="btn btn-warning" onClick={handleSupplement} disabled={submitting}>
                {submitting ? '提交中...' : '确认补录'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
