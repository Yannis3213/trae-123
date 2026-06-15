'use client';

import React, { useState, useEffect } from 'react';
import AppLayout from '../../AppLayout';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { MerchantFiling, ApiResponse, ProcessingRecord, Attachment, AuditNote, ExceptionReason } from '@/types';

export default function FilingDetailPage({ params }: { params: { id: string } }) {
  const filingId = parseInt(params.id);
  const router = useRouter();
  const { user } = useAuth();
  const [filing, setFiling] = useState<MerchantFiling | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('info');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [dialogType, setDialogType] = useState<string | null>(null);
  const [formData, setFormData] = useState<any>({});
  const [newAttachment, setNewAttachment] = useState({ file_name: '', category: 'material' });
  const [newNote, setNewNote] = useState('');

  useEffect(() => {
    loadDetail();
  }, [filingId]);

  const loadDetail = async () => {
    setLoading(true);
    try {
      const res = (await api.filing.get(filingId)) as ApiResponse<MerchantFiling>;
      if (res.success && res.data) {
        setFiling(res.data);
      }
    } finally {
      setLoading(false);
    }
  };

  const showMsg = (type: 'success' | 'error', text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 3000);
  };

  const handleAction = async (action: string) => {
    try {
      let res: any;
      const baseData: any = { version: filing?.version, remark: formData.remark };

      if (action === 'submit' || action === 'resubmit') {
        res = await api.filing.submit(filingId, baseData);
      } else if (action === 'review') {
        res = await api.filing.review(filingId, {
          ...baseData,
          approve: formData.approve !== false,
          return_reason: formData.return_reason,
        });
      } else if (action === 'site_check') {
        res = await api.filing.siteCheck(filingId, {
          ...baseData,
          approve: formData.approve !== false,
          return_reason: formData.return_reason,
        });
      } else if (action === 'confirm') {
        res = await api.filing.confirm(filingId, {
          ...baseData,
          audit_note: formData.audit_note,
        });
      }

      if (res.success) {
        showMsg('success', res.message || '操作成功');
        setDialogType(null);
        setFormData({});
        loadDetail();
      } else {
        showMsg('error', res.error || '操作失败');
      }
    } catch (e: any) {
      showMsg('error', '操作异常');
    }
  };

  const handleAddAttachment = async () => {
    if (!newAttachment.file_name) {
      showMsg('error', '请填写文件名');
      return;
    }
    const res = (await api.filing.addAttachment(filingId, newAttachment)) as ApiResponse<Attachment>;
    if (res.success) {
      showMsg('success', '附件添加成功');
      setNewAttachment({ file_name: '', category: 'material' });
      loadDetail();
    } else {
      showMsg('error', res.error || '添加失败');
    }
  };

  const handleAddNote = async () => {
    if (!newNote.trim()) return;
    const res = (await api.filing.addAuditNote(filingId, { note_content: newNote })) as ApiResponse<AuditNote>;
    if (res.success) {
      showMsg('success', '备注添加成功');
      setNewNote('');
      loadDetail();
    } else {
      showMsg('error', res.error || '添加失败');
    }
  };

  if (loading) return <AppLayout><div style={{ padding: 40, textAlign: 'center' }}>加载中...</div></AppLayout>;
  if (!filing) return <AppLayout><div className="empty-state">备案单不存在</div></AppLayout>;

  const isCommunity = user?.role === 'community_worker';
  const isStreet = user?.role === 'street_clerk';
  const isLeader = user?.role === 'leader';
  const isMyTask = !filing.current_handler_id || filing.current_handler_id === user?.id;

  const canSubmit = isCommunity && ['draft', 'exception_return'].includes(filing.status);
  const canReview = isStreet && isMyTask && ['pending_sign', 'reviewing'].includes(filing.status);
  const canSiteCheck = isStreet && isMyTask && ['reviewing', 'site_checking', 'pending_sign'].includes(filing.status);
  const canConfirm = isLeader && filing.status === 'pending_sign';
  const canReturn = (isStreet || isLeader) && isMyTask && !['draft', 'sign_complete', 'exception_return'].includes(filing.status);

  const workflowSteps = [
    { key: 'filing', label: '商户备案' },
    { key: 'review', label: '材料审核' },
    { key: 'site_check', label: '现场核查' },
    { key: 'confirm', label: '确认签收' },
  ];
  const currentStepIndex = workflowSteps.findIndex(s => s.key === filing.workflow_stage);

  const tabs = [
    { key: 'info', label: '详细信息' },
    { key: 'attachments', label: `附件 (${filing.attachments?.length || 0})` },
    { key: 'records', label: `处理记录 (${filing.processing_records?.length || 0})` },
    { key: 'audit', label: `审计备注 (${filing.audit_notes?.length || 0})` },
  ];

  return (
    <AppLayout>
      <div className="breadcrumb">
        <Link href="/">商户备案列表</Link>
        <span>/</span>
        <span>{filing.filing_no}</span>
      </div>

      <h1 className="page-title">
        {filing.merchant_name}
        <span style={{ marginLeft: 12, fontSize: 14 }}>
          <span className={`status-badge status-${filing.status}`}>{filing.status_name}</span>
        </span>
      </h1>
      <p className="page-subtitle">备案单号：{filing.filing_no}</p>

      <div className="card">
        <div className="workflow-steps">
          {workflowSteps.map((step, idx) => {
            const isCompleted = idx < currentStepIndex;
            const isActive = idx === currentStepIndex;
            return (
              <div
                key={step.key}
                className={`workflow-step ${isCompleted ? 'completed' : ''} ${isActive ? 'active' : ''}`}
              >
                <div className="workflow-step-icon">
                  {isCompleted ? '✓' : idx + 1}
                </div>
                <div className="workflow-step-label">{step.label}</div>
              </div>
            );
          })}
        </div>
      </div>

      {message && <div className={`alert alert-${message.type}`}>{message.text}</div>}

      {filing.return_reason && (
        <div className="alert alert-warning">
          <strong>退回原因：</strong>{filing.return_reason}
        </div>
      )}

      <div className="card">
        <div className="toolbar">
          <div className="tabs" style={{ marginBottom: 0 }}>
            {tabs.map(t => (
              <button
                key={t.key}
                className={`tab ${activeTab === t.key ? 'active' : ''}`}
                onClick={() => setActiveTab(t.key)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="toolbar-right">
            {canSubmit && (
              <button className="btn btn-primary btn-sm" onClick={() => setDialogType('submit')}>
                {filing.status === 'exception_return' ? '重新提交' : '提交备案'}
              </button>
            )}
            {canReview && (
              <button className="btn btn-success btn-sm" onClick={() => setDialogType('review')}>
                材料审核
              </button>
            )}
            {canSiteCheck && (
              <button className="btn btn-success btn-sm" onClick={() => setDialogType('site_check')}>
                现场核查
              </button>
            )}
            {canConfirm && (
              <button className="btn btn-success btn-sm" onClick={() => setDialogType('confirm')}>
                确认签收
              </button>
            )}
            {canReturn && (
              <button className="btn btn-danger btn-sm" onClick={() => setDialogType('return')}>
                退回
              </button>
            )}
          </div>
        </div>
      </div>

      {activeTab === 'info' && (
        <div className="card">
          <h3 className="section-title">基本信息</h3>
          <div className="detail-grid">
            <div className="detail-item"><span className="detail-label">备案单号</span><span className="detail-value">{filing.filing_no}</span></div>
            <div className="detail-item"><span className="detail-label">商户名称</span><span className="detail-value">{filing.merchant_name}</span></div>
            <div className="detail-item"><span className="detail-label">商户类型</span><span className="detail-value">{filing.merchant_type || '-'}</span></div>
            <div className="detail-item"><span className="detail-label">统一社会信用代码</span><span className="detail-value">{filing.business_license || '-'}</span></div>
            <div className="detail-item"><span className="detail-label">法人代表</span><span className="detail-value">{filing.legal_person || '-'}</span></div>
            <div className="detail-item"><span className="detail-label">联系电话</span><span className="detail-value">{filing.contact_phone || '-'}</span></div>
            <div className="detail-item"><span className="detail-label">经营地址</span><span className="detail-value">{filing.address || '-'}</span></div>
            <div className="detail-item"><span className="detail-label">经营范围</span><span className="detail-value">{filing.business_scope || '-'}</span></div>
          </div>

          <h3 className="section-title" style={{ marginTop: 24 }}>流程信息</h3>
          <div className="detail-grid">
            <div className="detail-item"><span className="detail-label">责任人</span><span className="detail-value">{filing.responsible_person || '-'}</span></div>
            <div className="detail-item"><span className="detail-label">优先级</span><span className="detail-value"><span className={`tag tag-priority-${filing.priority}`}>{filing.priority_name}</span></span></div>
            <div className="detail-item"><span className="detail-label">截止时间</span><span className="detail-value">{filing.deadline || '-'}</span></div>
            <div className="detail-item"><span className="detail-label">当前处理人</span><span className="detail-value">{filing.current_handler || '-'}</span></div>
            <div className="detail-item"><span className="detail-label">工作区</span><span className="detail-value">{filing.workflow_stage_name}</span></div>
            <div className="detail-item"><span className="detail-label">当前状态</span><span className="detail-value"><span className={`status-badge status-${filing.status}`}>{filing.status_name}</span></span></div>
            <div className="detail-item"><span className="detail-label">材料审核时限</span><span className="detail-value">{filing.review_deadline || '-'}</span></div>
            <div className="detail-item"><span className="detail-label">现场核查时限</span><span className="detail-value">{filing.site_check_deadline || '-'}</span></div>
            <div className="detail-item"><span className="detail-label">版本号</span><span className="detail-value">v{filing.version}</span></div>
            <div className="detail-item"><span className="detail-label">所属批次</span><span className="detail-value">{filing.batch_id ? `#${filing.batch_id}` : '-'}</span></div>
          </div>

          {filing.exception_tags.length > 0 && (
            <>
              <h3 className="section-title" style={{ marginTop: 24 }}>异常标签</h3>
              <div>
                {filing.exception_tags.map(t => (
                  <span key={t} className="tag tag-exception" style={{ fontSize: 13, padding: '4px 10px }}>{t}</span>
                ))}
              </div>
            </>
          )}

          <h3 className="section-title" style={{ marginTop: 24 }}>材料/证据状态</h3>
          <div className="detail-grid">
            <div className="detail-item">
              <span className="detail-label">备案材料</span>
              <span className="detail-value">
                {filing.has_materials ? (
                  <span style={{ color: 'var(--success)' }}>✓ 已齐备</span>
                ) : (
                  <span style={{ color: 'var(--danger)' }}>✗ 待上传</span>
                )}
              </span>
            </div>
            <div className="detail-item">
              <span className="detail-label">核查证据</span>
              <span className="detail-value">
                {filing.has_evidence ? (
                  <span style={{ color: 'var(--success)' }}>✓ 已齐备</span>
                ) : (
                  <span style={{ color: 'var(--danger)' }}>✗ 待上传</span>
                )}
              </span>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'attachments' && (
        <div className="card">
          <h3 className="section-title">附件管理</h3>
          <div className="toolbar">
            <div></div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="form-input"
                style={{ width: 200 }}
                placeholder="模拟文件名"
                value={newAttachment.file_name}
                onChange={(e) => setNewAttachment(a => ({ ...a, file_name: e.target.value }))}
              />
              <select
                className="form-input"
                style={{ width: 140 }}
                value={newAttachment.category}
                onChange={(e) => setNewAttachment(a => ({ ...a, category: e.target.value }))}
              >
                <option value="material">备案材料</option>
                <option value="evidence">核查证据</option>
                <option value="other">其他</option>
              </select>
              <button className="btn btn-primary btn-sm" onClick={handleAddAttachment}>添加附件</button>
            </div>
          </div>
          {filing.attachments && filing.attachments.length === 0 ? (
            <div className="empty-state">暂无附件</div>
          ) : (
            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                  <th>文件名</th>
                  <th>类型</th>
                  <th>分类</th>
                  <th>上传时间</th>
                </tr>
                </thead>
                <tbody>
                  {filing.attachments?.map(a => (
                    <tr key={a.id}>
                      <td>📄 {a.file_name}</td>
                      <td>{a.file_type || '-'}</td>
                      <td><span className={`tag ${a.category === 'material' ? 'tag-priority-normal' : a.category === 'evidence' ? 'tag-priority-high' : ''}`}>{a.category_name}</span></td>
                      <td>{a.uploaded_at}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'records' && (
        <div className="card">
          <h3 className="section-title">处理记录</h3>
          {filing.processing_records && filing.processing_records.length === 0 ? (
            <div className="empty-state">暂无处理记录</div>
          ) : (
              <div className="timeline">
                {filing.processing_records?.map(r => (
                  <div key={r.id} className="timeline-item">
                    <div className="timeline-time">{r.created_at}</div>
                    <div className="timeline-content">
                      <strong>{r.action_name}</strong>
                      {r.from_status_name && r.to_status_name && (
                        <span style={{ margin: '0 8px', color: 'var(--gray-400)' }}>
                          {r.from_status_name} → {r.to_status_name}
                        </span>
                      )}
                      {r.result === 'fail' && <span style={{ color: 'var(--danger)', marginLeft: 8 }}>（失败）</span>}
                    </div>
                    {r.remark && (
                      <div style={{ fontSize: 13, color: 'var(--gray-600)', marginTop: 4 }}>{r.remark}</div>
                    )}
                    <div className="timeline-operator">操作人：{r.operator_name}（{r.operator_role_name}）</div>
                  </div>
                ))}
              </div>
            )}
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="card">
          <h3 className="section-title">审计备注</h3>
          <div className="form-group" style={{ marginBottom: 20 }}>
            <label className="form-label">添加审计备注</label>
            <textarea
              className="form-textarea"
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              placeholder="请输入备注内容"
            />
            <div style={{ marginTop: 8 }}>
              <button className="btn btn-primary btn-sm" onClick={handleAddNote}>添加备注</button>
            </div>
          </div>
          {filing.audit_notes && filing.audit_notes.length === 0 ? (
            <div className="empty-state">暂无审计备注</div>
          ) : (
            <div className="timeline">
              {filing.audit_notes?.map(n => (
                <div key={n.id} className="timeline-item">
                  <div className="timeline-time">{n.created_at}</div>
                  <div className="timeline-content">{n.note_content}</div>
                  <div className="timeline-operator">操作人：{n.operator_name}（{n.operator_role_name}）</div>
                </div>
              ))}
            </div>
          )}

          <h3 className="section-title" style={{ marginTop: 24 }}>异常原因记录</h3>
          {filing.exception_reasons && filing.exception_reasons.length === 0 ? (
            <div className="empty-state">暂无异常记录</div>
          ) : (
              <div className="table-wrapper">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>类型</th>
                      <th>详情</th>
                      <th>操作人</th>
                      <th>状态</th>
                      <th>创建时间</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filing.exception_reasons?.map(e => (
                      <tr key={e.id}>
                        <td><span className="tag tag-exception">{e.reason_type_name}</span></td>
                        <td>{e.reason_detail}</td>
                        <td>{e.operator_name}</td>
                        <td>{e.resolved ? '已解决' : '未解决'}</td>
                        <td>{e.created_at}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
        </div>
      )}

      {dialogType && (
        <div className="modal-backdrop" onClick={() => { setDialogType(null); setFormData({}); }}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">
              {dialogType === 'submit' && (filing.status === 'exception_return' ? '重新提交备案' : '提交备案')}
              {dialogType === 'review' && '材料审核'}
              {dialogType === 'site_check' && '现场核查'}
              {dialogType === 'confirm' && '确认签收'}
              {dialogType === 'return' && '退回备案单'}
            </h3>
            <button className="modal-close" onClick={() => { setDialogType(null); setFormData({}); }}>×</button>
            </div>

            {['review', 'site_check', 'return'].includes(dialogType) && (
              <div className="form-group">
                <label className="form-label">处理方式</label>
                <div style={{ display: 'flex', gap: 16 }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <input
                      type="radio"
                      checked={formData.approve !== false}
                      onChange={() => setFormData({ ...formData, approve: true })}
                    />
                    通过
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <input
                      type="radio"
                      checked={formData.approve === false}
                      onChange={() => setFormData({ ...formData, approve: false })}
                    />
                    退回
                  </label>
                </div>
              </div>
            )}

            {(dialogType === 'return' || formData.approve === false) && (
              <div className="form-group">
                <label className="form-label required">退回原因</label>
                <textarea
                  className="form-textarea"
                  value={formData.return_reason || ''}
                  onChange={(e) => setFormData({ ...formData, return_reason: e.target.value })}
                  placeholder="请填写退回原因（必填）"
                />
              </div>
            )}

            {dialogType === 'confirm' && (
              <div className="form-group">
                <label className="form-label">审计备注</label>
                <textarea
                  className="form-textarea"
                  value={formData.audit_note || ''}
                  onChange={(e) => setFormData({ ...formData, audit_note: e.target.value })}
                  placeholder="可填写审计备注"
                />
              </div>
            )}

            <div className="form-group">
              <label className="form-label">备注</label>
              <textarea
                className="form-textarea"
                value={formData.remark || ''}
                onChange={(e) => setFormData({ ...formData, remark: e.target.value })}
                placeholder="可填写操作备注"
              />
            </div>

            {dialogType === 'submit' && filing.status === 'exception_return' && !filing.has_materials && (
              <div className="alert alert-error">
                备案材料不完整，无法重新提交，请先在附件页面上传备案材料。
              </div>
            )}

            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => { setDialogType(null); setFormData({}); }}>取消</button>
              <button
                className="btn btn-primary"
                onClick={() => handleAction(dialogType)}
                disabled={dialogType === 'submit' && filing.status === 'exception_return' && !filing.has_materials}
              >
                确认
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
