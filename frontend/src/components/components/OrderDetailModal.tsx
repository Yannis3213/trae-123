import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '../AppContext';
import { decorationApi, type DecorationOrder, type ProcessRecord, type ExceptionReason, type Attachment, type ToastType } from '../api';
import AttachmentUploader from './AttachmentUploader';

interface OrderDetailModalProps {
  order: DecorationOrder;
  onClose: () => void;
  onUpdated: () => void;
  onAttachmentUploaded?: () => void;
  showToast: (type: ToastType, message: string) => void;
}

type ActiveTab = 'basic' | 'registration' | 'verification' | 'review' | 'audit' | 'exceptions';

const CATEGORY_OPTIONS = [
  { value: 'document', label: '资料类' },
  { value: 'qualification', label: '资质类' },
  { value: 'site', label: '现场类' },
  { value: 'safety', label: '安全类' },
  { value: 'procedure', label: '流程类' },
  { value: 'other', label: '其他' },
];

function StatusFlow({ order }: { order: DecorationOrder }) {
  const flow = [
    { key: 'registration', label: '施工单登记', status: 'pending_accept', statusName: '待接单' },
    { key: 'verification', label: '过程核验', status: 'accepted', statusName: '已接单' },
    { key: 'review', label: '复核通过', status: 'passed', statusName: '验收通过' },
    { key: 'archive', label: '归档', status: 'archived', statusName: '已归档' },
  ];

  const reached = new Set<string>();
  if (['accepted', 'passed', 'archived'].includes(order.status)) reached.add('registration');
  if (['passed', 'archived'].includes(order.status)) reached.add('verification');
  if (order.status === 'archived') reached.add('review');
  if (order.status === 'archived') reached.add('archive');

  return (
    <div className="status-flow">
      {flow.map((item, idx) => {
        const isCurrent = order.current_stage === item.key || (item.key === 'archive' && order.status === 'archived');
        const isReached = reached.has(item.key);
        return (
          <React.Fragment key={item.key}>
            <div className={`status-step ${isCurrent ? 'current' : isReached ? 'reached' : 'pending'}`}>
              {isReached || isCurrent ? '✓' : idx + 1} {item.label}
            </div>
            {idx < flow.length - 1 && <span className="status-arrow">→</span>}
          </React.Fragment>
        );
      })}
    </div>
  );
}

function BasicInfoSection({
  order, onUpdate, canEdit, showToast,
}: {
  order: DecorationOrder;
  onUpdate: () => void;
  canEdit: boolean;
  showToast: OrderDetailModalProps['showToast'];
}) {
  const [form, setForm] = useState(order);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => { setForm(order); setEditing(false); }, [order.id, order]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await decorationApi.updateOrder(order.id, form);
      if (res.code === 200) {
        showToast('success', res.message || '保存成功');
        setEditing(false);
        onUpdate();
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const field = (label: string, key: keyof DecorationOrder, type: 'text' | 'date' | 'number' | 'textarea' = 'text', placeholder = '') => (
    <div className="detail-item">
      <span className="detail-label">{label}</span>
      {editing ? (
        type === 'textarea' ? (
          <textarea
            className="form-control form-textarea"
            value={String(form[key] ?? '')}
            placeholder={placeholder}
            onChange={(e) => setForm({ ...form, [key]: e.target.value as any })}
          />
        ) : (
          <input
            type={type}
            className="form-control"
            value={String(form[key] ?? '')}
            placeholder={placeholder}
            onChange={(e) => setForm({ ...form, [key]: type === 'number' ? (parseFloat(e.target.value) as any) : e.target.value as any })}
          />
        )
      ) : (
        <span className="detail-value">{String(form[key] ?? '-')}</span>
      )}
    </div>
  );

  return (
    <div className="detail-section">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <div className="detail-section-title">📄 基础信息</div>
        <div style={{ display: 'flex', gap: 8 }}>
          {canEdit && !editing && (
            <button className="btn btn-sm btn-primary" onClick={() => setEditing(true)}>✏️ 编辑</button>
          )}
          {editing && (
            <>
              <button className="btn btn-sm" onClick={() => { setEditing(false); setForm(order); }} disabled={saving}>取消</button>
              <button className="btn btn-sm btn-success" onClick={handleSave} disabled={saving}>💾 {saving ? '保存中...' : '保存'}</button>
            </>
          )}
        </div>
      </div>
      <div className="detail-grid">
        {field('施工单号', 'order_no')}
        {field('企业名称', 'enterprise_name')}
        {field('园区名称', 'park_name')}
        {field('楼栋号', 'building_no')}
        {field('楼层号', 'floor_no')}
        {field('房间号', 'room_no')}
        {field('装修面积(㎡)', 'decoration_area', 'number')}
        {field('施工类型', 'construction_type')}
        {field('申请人', 'applicant_name')}
        {field('申请人电话', 'applicant_phone')}
        {field('计划开工日期', 'planned_start_date', 'date')}
        {field('计划竣工日期', 'planned_end_date', 'date')}
      </div>
      <div className="detail-grid" style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
        <div className="detail-item">
          <span className="detail-label">当前状态</span>
          <span className="badge badge-accepted" style={{ alignSelf: 'flex-start' }}>{order.status_name}</span>
        </div>
        <div className="detail-item">
          <span className="detail-label">当前环节</span>
          <span className="detail-value">{order.current_stage_name}</span>
        </div>
        <div className="detail-item">
          <span className="detail-label">当前处理岗位</span>
          <span className="detail-value">{order.current_handler_name || '-'}</span>
        </div>
        <div className="detail-item">
          <span className="detail-label">创建人</span>
          <span className="detail-value">{order.created_by_name || '-'}</span>
        </div>
        <div className="detail-item">
          <span className="detail-label">创建时间</span>
          <span className="detail-value">{order.created_at}</span>
        </div>
        <div className="detail-item">
          <span className="detail-label">更新时间</span>
          <span className="detail-value">{order.updated_at}</span>
        </div>
      </div>
    </div>
  );
}

function StageSection({
  title, icon, stageKey, records, attachments, orderId, canEdit,
  currentUserId, onAttachmentUploaded, showToast, children,
}: {
  title: string;
  icon: string;
  stageKey: 'registration' | 'verification' | 'review';
  records: ProcessRecord[];
  attachments: Attachment[];
  orderId: number;
  canEdit: boolean;
  currentUserId?: number;
  onAttachmentUploaded: () => void;
  showToast: OrderDetailModalProps['showToast'];
  children?: React.ReactNode;
}) {
  const stageRecords = records.filter(r => r.stage === stageKey);
  const stageAttachments = attachments.filter(a => a.stage === stageKey);

  return (
    <div className="detail-section">
      <div className="detail-section-title">{icon} {title}</div>
      {children}

      <div style={{ marginTop: 12 }}>
        <div style={{ fontWeight: 500, fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>
          📎 附件/证据材料（{stageAttachments.length}）
        </div>
        <AttachmentUploader
          orderId={orderId}
          stage={stageKey}
          attachments={stageAttachments}
          canUpload={canEdit}
          currentUserId={currentUserId}
          onUploaded={onAttachmentUploaded}
          showToast={showToast}
        />
      </div>

      <div style={{ marginTop: 16 }}>
        <div style={{ fontWeight: 500, fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>
          📝 处理记录（{stageRecords.length}）
        </div>
        {stageRecords.length === 0 ? (
          <div style={{ padding: '16px', textAlign: 'center', color: 'var(--text-muted)', background: '#f8fafc', borderRadius: 6 }}>
            暂无处理记录
          </div>
        ) : (
          <div className="timeline">
            {stageRecords.map(r => (
              <div key={r.id} className="timeline-item process">
                <div className="timeline-time">{r.created_at} · {r.operator_name} ({r.operator_role})</div>
                <div className="timeline-title">{r.action}</div>
                {r.content && <div className="timeline-desc">{r.content}</div>}
                {r.evidence_description && (
                  <div style={{ marginTop: 6, fontSize: 12, color: 'var(--success)', background: '#f0fdf4', padding: '6px 10px', borderRadius: 4 }}>
                    📎 证据：{r.evidence_description}
                  </div>
                )}
                {r.exception_reason && (
                  <div style={{ marginTop: 6, fontSize: 12, color: 'var(--danger)', background: '#fef2f2', padding: '6px 10px', borderRadius: 4 }}>
                    ⚠️ 异常：{r.exception_reason}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function RegistrationSection({ order, canEdit, onAttachmentUploaded, showToast, onUpdate, currentUserId }: any) {
  const records = order.process_records || [];
  const attachments = order.attachments || [];
  const { currentUser } = useApp();
  const [loading, setLoading] = useState(false);
  const [supplementNote, setSupplementNote] = useState('');

  const isSupplementNeeded = order.status === 'supplement_needed';
  const isCs = currentUser?.role === 'customer_service';
  const canCompleteSupplement = isCs && isSupplementNeeded;

  const handleCompleteSupplement = async () => {
    setLoading(true);
    try {
      const res: any = await decorationApi.completeSupplement(order.id, {
        supplement_note: supplementNote || undefined,
      });
      if (res.code === 200) {
        showToast('success', res.message || '补正完成');
        setSupplementNote('');
        onUpdate();
        onAttachmentUploaded();
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || '操作失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <StageSection
      title="装修施工新增（登记环节结果）"
      icon="📝"
      stageKey="registration"
      records={records}
      attachments={attachments}
      orderId={order.id}
      canEdit={canEdit}
      currentUserId={currentUserId}
      onAttachmentUploaded={onAttachmentUploaded}
      showToast={showToast}
    >
      {isSupplementNeeded && (
        <div className="alert alert-warning" style={{ marginBottom: 12 }}>
          ⚠️ 当前为<strong>待补正</strong>状态。企业客服需补充材料或信息，完成后点击「补正完成」交回工程主管重新核验。
        </div>
      )}
      {canEdit && (
        <div className="alert alert-info">
          💡 <strong>企业客服</strong>在此环节上传登记材料、编辑基础信息；如工程主管标注了异常，补正完成后点击下方按钮重新提交。
        </div>
      )}
      {canCompleteSupplement && (
        <div style={{ padding: 12, border: '1px solid var(--warning)', borderRadius: 8, background: '#fffbeb', marginTop: 12 }}>
          <div className="form-group">
            <label className="form-label">补正说明（可选）</label>
            <textarea
              className="form-control form-textarea"
              value={supplementNote}
              onChange={(e) => setSupplementNote(e.target.value)}
              placeholder="说明已补正哪些内容，上传了哪些材料等"
            />
          </div>
          <button className="btn btn-success" onClick={handleCompleteSupplement} disabled={loading}>
            {loading ? '提交中...' : '✅ 补正完成，提交工程主管核验'}
          </button>
        </div>
      )}
    </StageSection>
  );
}

function VerificationSection({ order, canEdit, showToast, onUpdate, onAttachmentUploaded, currentUserId }: any) {
  const records = order.process_records || [];
  const attachments = order.attachments || [];
  const { currentUser } = useApp();
  const [loading, setLoading] = useState(false);
  const [showSupplement, setShowSupplement] = useState(false);
  const [supplementForm, setSupplementForm] = useState({ reason_text: '', category: 'document', reason_code: '' });
  const [reviewContent, setReviewContent] = useState('');
  const [evidenceDesc, setEvidenceDesc] = useState('');

  const registrationRecords = records.filter((r: ProcessRecord) => r.stage === 'registration');
  const registrationAttachments = attachments.filter((a: Attachment) => a.stage === 'registration');

  const handleSubmitReview = async () => {
    setLoading(true);
    try {
      const res: any = await decorationApi.submitReview(order.id, {
        review_content: reviewContent || undefined,
        evidence_description: evidenceDesc || undefined,
      });
      if (res.code === 200) {
        showToast('success', res.message || '提交成功');
        setReviewContent('');
        setEvidenceDesc('');
        onUpdate();
        onAttachmentUploaded();
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || '提交失败');
    } finally {
      setLoading(false);
    }
  };

  const handleMarkSupplement = async () => {
    if (!supplementForm.reason_text.trim()) {
      showToast('error', '请填写补正原因');
      return;
    }
    setLoading(true);
    try {
      const res: any = await decorationApi.markSupplement(order.id, {
        ...supplementForm, supplement_stage: 'verification',
      });
      if (res.code === 200) {
        showToast('success', res.message || '已标注补正');
        setShowSupplement(false);
        setSupplementForm({ reason_text: '', category: 'document', reason_code: '' });
        onUpdate();
        onAttachmentUploaded();
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || '操作失败');
    } finally {
      setLoading(false);
    }
  };

  const canSubmitReview = canEdit && ['accepted', 'under_review', 'inspecting', 'supplement_needed'].includes(order.status);
  const canAccept = canEdit && order.status === 'pending_accept';

  const handleAccept = async () => {
    setLoading(true);
    try {
      const res: any = await decorationApi.acceptOrder(order.id);
      if (res.code === 200) {
        showToast('success', res.message || '接单成功');
        onUpdate();
        onAttachmentUploaded();
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || '操作失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <StageSection
      title="手续审核补正（过程核验结果）"
      icon="🔍"
      stageKey="verification"
      records={records}
      attachments={attachments}
      orderId={order.id}
      canEdit={canEdit}
      currentUserId={currentUserId}
      onAttachmentUploaded={onAttachmentUploaded}
      showToast={showToast}
    >
      <div style={{ marginBottom: 12, padding: 12, background: '#f8fafc', borderRadius: 8 }}>
        <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8, color: 'var(--text-secondary)' }}>
          📦 <strong>上一环节（登记）提交材料</strong> - 工程主管核验参考
        </div>
        {registrationRecords.length > 0 && (
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>
            登记记录：{registrationRecords.length} 条
          </div>
        )}
        {registrationAttachments.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {registrationAttachments.map((a: Attachment) => (
              <div key={a.id} style={{ padding: '6px 10px', background: 'white', border: '1px solid var(--border)', borderRadius: 4, fontSize: 12 }}>
                📄 {a.file_name} <span style={{ color: 'var(--text-muted)' }}>· {a.uploaded_by_name}</span>
                {a.evidence_type && <span className="badge badge-accepted" style={{ marginLeft: 6 }}>{a.evidence_type}</span>}
              </div>
            ))}
          </div>
        ) : (
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontStyle: 'italic' }}>
            上一环节未上传附件，请在核验时根据基础信息核验，必要时通知客服补正。
          </div>
        )}
      </div>

      {canEdit && (
        <>
          <div className="alert alert-info">
            💡 <strong>工程主管</strong>需核验登记材料、上传现场证据；核验通过可提交复核，发现问题标注异常通知企业客服补正。
          </div>
          {canAccept && (
            <div style={{ marginBottom: 12 }}>
              <button className="btn btn-primary" onClick={handleAccept} disabled={loading}>
                {loading ? '接单中...' : '📥 接单并开始核验'}
              </button>
            </div>
          )}
          <div className="form-row" style={{ marginTop: 12 }}>
            <div className="form-group" style={{ gridColumn: '1 / -1' }}>
              <label className="form-label">核验说明 / 现场证据描述</label>
              <textarea
                className="form-control form-textarea"
                value={evidenceDesc}
                onChange={(e) => setEvidenceDesc(e.target.value)}
                placeholder="核验过程中的现场证据、检查点、照片描述等"
              />
            </div>
            <div className="form-group" style={{ gridColumn: '1 / -1' }}>
              <label className="form-label">提交复核意见</label>
              <textarea
                className="form-control form-textarea"
                value={reviewContent}
                onChange={(e) => setReviewContent(e.target.value)}
                placeholder="提交给园区经理的复核意见"
              />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
            <button
              className="btn btn-warning"
              onClick={() => setShowSupplement(true)}
              disabled={loading}
            >
              ⚠️ 标注异常需补正
            </button>
            <button
              className="btn btn-success"
              onClick={handleSubmitReview}
              disabled={loading || !canSubmitReview}
              title={canSubmitReview ? '' : '当前状态不支持提交复核'}
            >
              {loading ? '提交中...' : '✅ 核验通过，提交复核'}
            </button>
          </div>

          {showSupplement && (
            <div className="modal-overlay" onClick={() => setShowSupplement(false)}>
              <div className="modal" style={{ maxWidth: 500 }} onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                  <div className="modal-title">⚠️ 标注异常 - 需要企业客服补正</div>
                  <button className="modal-close" onClick={() => setShowSupplement(false)}>×</button>
                </div>
                <div className="modal-body">
                  <div className="form-group">
                    <label className="form-label">异常分类 *</label>
                    <select
                      className="form-control"
                      value={supplementForm.category}
                      onChange={(e) => setSupplementForm({ ...supplementForm, category: e.target.value })}
                    >
                      {CATEGORY_OPTIONS.map(opt => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">异常编码</label>
                    <input
                      type="text" className="form-control"
                      value={supplementForm.reason_code}
                      onChange={(e) => setSupplementForm({ ...supplementForm, reason_code: e.target.value })}
                      placeholder="如：DOC-001"
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">补正原因 / 异常说明 *</label>
                    <textarea
                      className="form-control form-textarea"
                      value={supplementForm.reason_text}
                      onChange={(e) => setSupplementForm({ ...supplementForm, reason_text: e.target.value })}
                      placeholder="详细说明需要补正的材料或问题"
                    />
                  </div>
                </div>
                <div className="modal-footer">
                  <button className="btn" onClick={() => setShowSupplement(false)} disabled={loading}>取消</button>
                  <button className="btn btn-warning" onClick={handleMarkSupplement} disabled={loading || !supplementForm.reason_text.trim()}>
                    {loading ? '处理中...' : '确认标注'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </StageSection>
  );
}

function ReviewSection({ order, canEdit, showToast, onUpdate, onAttachmentUploaded, currentUserId }: any) {
  const records = order.process_records || [];
  const attachments = order.attachments || [];
  const [loading, setLoading] = useState(false);
  const [archiveNote, setArchiveNote] = useState('');

  const verificationRecords = records.filter((r: ProcessRecord) => r.stage === 'verification');
  const verificationAttachments = attachments.filter((a: Attachment) => a.stage === 'verification');

  const handleFinalPass = async () => {
    setLoading(true);
    try {
      const res: any = await decorationApi.finalPass(order.id, { archive_note: archiveNote || undefined });
      if (res.code === 200) {
        showToast('success', res.message || '复核归档成功');
        setArchiveNote('');
        onUpdate();
        onAttachmentUploaded();
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || '操作失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <StageSection
      title="现场巡检复核（复核归档结果）"
      icon="✅"
      stageKey="review"
      records={records}
      attachments={attachments}
      orderId={order.id}
      canEdit={canEdit}
      currentUserId={currentUserId}
      onAttachmentUploaded={onAttachmentUploaded}
      showToast={showToast}
    >
      <div style={{ marginBottom: 12, padding: 12, background: '#f8fafc', borderRadius: 8 }}>
        <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8, color: 'var(--text-secondary)' }}>
          📦 <strong>上一环节（核验）提交结果</strong> - 园区经理复核参考
        </div>
        {verificationAttachments.length > 0 && (
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>
            核验附件：{verificationAttachments.length} 份
          </div>
        )}
        {verificationRecords.length > 0 ? (
          <div className="timeline" style={{ fontSize: 12 }}>
            {verificationRecords.map((r: ProcessRecord) => (
              <div key={r.id} className="timeline-item process">
                <div className="timeline-time">{r.created_at} · {r.operator_name}</div>
                <div className="timeline-title">{r.action}</div>
                {r.content && <div className="timeline-desc">{r.content}</div>}
                {r.evidence_description && (
                  <div style={{ marginTop: 4, fontSize: 12, color: 'var(--success)' }}>📎 {r.evidence_description}</div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontStyle: 'italic' }}>暂无核验记录</div>
        )}
      </div>

      {canEdit && order.status === 'passed' && (
        <>
          <div className="alert alert-success">
            ✅ <strong>园区经理</strong>复核全部材料、核验记录与现场巡检结果后，通过即可归档。
          </div>
          <div className="form-group" style={{ marginTop: 12 }}>
            <label className="form-label">归档意见 / 复核说明</label>
            <textarea
              className="form-control form-textarea"
              value={archiveNote}
              onChange={(e) => setArchiveNote(e.target.value)}
              placeholder="最终复核结论、巡检确认意见"
            />
          </div>
          <div style={{ marginTop: 12 }}>
            <button className="btn btn-success" onClick={handleFinalPass} disabled={loading}>
              {loading ? '归档中...' : '📦 最终复核通过，完成归档'}
            </button>
          </div>
        </>
      )}
      {order.status === 'archived' && (
        <div className="alert alert-success">🎉 此装修施工单已完成全流程并归档。</div>
      )}
    </StageSection>
  );
}

function ExceptionsSection({ order }: { order: DecorationOrder }) {
  const exceptions = order.exceptions || [];
  return (
    <div className="detail-section">
      <div className="detail-section-title">⚠️ 异常原因记录（{exceptions.length}）</div>
      {exceptions.length === 0 ? (
        <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>暂无异常记录 ✅</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {exceptions.map(e => (
            <div
              key={e.id}
              style={{
                padding: 12,
                border: `1px solid ${e.resolved ? 'var(--success)' : 'var(--danger)'}30`,
                borderRadius: 8,
                background: e.resolved ? '#f0fdf4' : '#fef2f2',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {e.resolved ? <span className="badge badge-passed">已解决</span> : <span className="badge badge-failed">待处理</span>}
                  {e.category && <span className="badge badge-accepted">{CATEGORY_OPTIONS.find(c => c.value === e.category)?.label || e.category}</span>}
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{e.stage_name}</span>
                </div>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{e.created_at}</span>
              </div>
              {e.reason_code && <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--danger)', marginBottom: 4 }}>异常码：{e.reason_code}</div>}
              <div style={{ fontSize: 13, color: 'var(--text)' }}>{e.reason_text}</div>
              <div style={{ marginTop: 6, fontSize: 12, color: 'var(--text-muted)' }}>
                提出人：{e.raised_by_name || '-'}
                {e.resolved && ` · 解决人：${e.resolved_by_name || '-'} · ${e.resolved_at}`}
              </div>
              {e.resolved && e.resolution_note && (
                <div style={{ marginTop: 6, fontSize: 12, color: 'var(--success)', background: 'white', padding: 8, borderRadius: 4 }}>
                  💡 {e.resolution_note}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function AuditSection({ orderId, refreshKey }: { orderId: number; refreshKey?: number }) {
  const [timelineData, setTimelineData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const loadTimeline = useCallback(async () => {
    setLoading(true);
    try {
      const res: any = await decorationApi.getOrderTimeline(orderId);
      if (res.code === 200 && res.data) setTimelineData(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => { loadTimeline(); }, [loadTimeline, refreshKey]);

  return (
    <div className="detail-section">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <div className="detail-section-title">🕐 审计轨迹（状态流转可追溯）</div>
        <button className="btn btn-sm" onClick={loadTimeline} disabled={loading}>🔄 刷新</button>
      </div>
      {loading ? (
        <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>加载中...</div>
      ) : timelineData ? (
        <>
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontWeight: 500, fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>
              🔄 状态流转：{timelineData.order.order_no}（{timelineData.order.current_status}）
            </div>
            <div className="status-flow">
              {timelineData.status_flow.map((s: any, idx: number) => (
                <React.Fragment key={s.status}>
                  <div className={`status-step ${s.current ? 'current' : s.reached ? 'reached' : 'pending'}`}>
                    {s.reached || s.current ? '✓' : idx + 1} {s.name}
                    <span style={{ fontSize: 10, marginLeft: 4, opacity: 0.7 }}>· {s.stage_name}</span>
                  </div>
                  {idx < timelineData.status_flow.length - 1 && <span className="status-arrow">→</span>}
                </React.Fragment>
              ))}
            </div>
          </div>
          <div style={{ fontWeight: 500, fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>
            📋 完整时间线（{timelineData.timeline.length} 条记录）
          </div>
          <div className="timeline">
            {timelineData.timeline.map((t: any, idx: number) => (
              <div key={idx} className={`timeline-item ${t.type === 'exception' ? 'exception' : ''}`}>
                <div className="timeline-time">
                  {t.time}
                  {t.user && <span> · {t.user}{t.user_role ? ` (${t.user_role})` : ''}</span>}
                </div>
                <div className="timeline-title" style={{ color: t.type === 'exception' ? 'var(--danger)' : undefined }}>
                  {t.type === 'exception' && '⚠️ '}
                  {t.type === 'exception_resolved' && '✅ '}
                  {t.type === 'process' && '📝 '}
                  {t.title}
                </div>
                {t.description && <div className="timeline-desc">{t.description}</div>}
                {t.status_change && (
                  <div style={{ marginTop: 4, fontSize: 12, background: '#eff6ff', padding: '4px 8px', borderRadius: 4, color: '#1d4ed8', display: 'inline-block' }}>
                    🔄 状态：{t.status_change.from || '初始'} → <strong>{t.status_change.to}</strong>
                  </div>
                )}
                {t.stage_change && (
                  <div style={{ marginTop: 4, fontSize: 12, marginLeft: 8, background: '#f0fdf4', padding: '4px 8px', borderRadius: 4, color: '#166534', display: 'inline-block' }}>
                    ⏩ 环节：{t.stage_change.from || '初始'} → <strong>{t.stage_change.to}</strong>
                  </div>
                )}
                {t.field_change && (
                  <div style={{ marginTop: 4, fontSize: 12, background: '#f8fafc', padding: '4px 8px', borderRadius: 4 }}>
                    📝 {t.field_change.field}: "{t.field_change.from || ''}" → "{t.field_change.to}"
                  </div>
                )}
                {t.evidence && <div style={{ marginTop: 4, fontSize: 12, color: 'var(--success)' }}>📎 {t.evidence}</div>}
                {t.exception && <div style={{ marginTop: 4, fontSize: 12, color: 'var(--danger)' }}>⚠️ {t.exception}</div>}
              </div>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}

export default function OrderDetailModal({ order, onClose, onUpdated, onAttachmentUploaded, showToast }: OrderDetailModalProps) {
  const { currentUser } = useApp();
  const [activeTab, setActiveTab] = useState<ActiveTab>('basic');
  const [refreshedOrder, setRefreshedOrder] = useState(order);
  const [refreshAuditKey, setRefreshAuditKey] = useState(0);

  useEffect(() => { setRefreshedOrder(order); }, [order.id, order]);

  const handleRefresh = useCallback(async () => {
    try {
      const res: any = await decorationApi.getOrder(order.id);
      if (res.code === 200 && res.data) {
        setRefreshedOrder(res.data);
        setRefreshAuditKey(k => k + 1);
        onUpdated();
      }
    } catch (_) {
      showToast('error', '刷新失败');
    }
  }, [order.id, onUpdated, showToast]);

  const handleAttachmentUploaded = useCallback(() => {
    handleRefresh();
    onAttachmentUploaded?.();
  }, [handleRefresh, onAttachmentUploaded]);

  const canEditBasic = !!currentUser && (
    (currentUser.role === 'customer_service' && ['registration', 'verification'].includes(refreshedOrder.current_stage)) ||
    (currentUser.role === 'engineering_supervisor' && refreshedOrder.current_stage === 'verification') ||
    (currentUser.role === 'park_manager' && refreshedOrder.current_stage === 'review')
  );

  const tabs: { key: ActiveTab; label: string; count?: string }[] = [
    { key: 'basic', label: '📄 基础信息' },
    { key: 'registration', label: '📝 登记结果' },
    { key: 'verification', label: '🔍 核验结果' },
    { key: 'review', label: '✅ 复核结果' },
    { key: 'exceptions', label: `⚠️ 异常 (${refreshedOrder.exceptions?.length || 0})` },
    { key: 'audit', label: '🕐 审计轨迹' },
  ];

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div className="modal-title">
              🏗 装修施工单详情
              <span style={{ marginLeft: 12, fontWeight: 400, fontSize: 14, color: 'var(--primary)' }}>{refreshedOrder.order_no}</span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
              {refreshedOrder.enterprise_name} · {refreshedOrder.status_name} · 当前环节：{refreshedOrder.current_stage_name}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button className="btn btn-sm" onClick={handleRefresh}>🔄 刷新</button>
            <button className="modal-close" onClick={onClose}>×</button>
          </div>
        </div>
        <div className="modal-body">
          <StatusFlow order={refreshedOrder} />
          <div className="tabs" style={{ marginBottom: 20 }}>
            {tabs.map(tab => (
              <div
                key={tab.key}
                className={`tab ${activeTab === tab.key ? 'active' : ''}`}
                onClick={() => setActiveTab(tab.key)}
              >
                {tab.label}
              </div>
            ))}
          </div>

          {activeTab === 'basic' && (
            <BasicInfoSection order={refreshedOrder} onUpdate={handleRefresh} canEdit={canEditBasic} showToast={showToast} />
          )}
          {activeTab === 'registration' && (
            <RegistrationSection
              order={refreshedOrder}
              canEdit={currentUser?.role === 'customer_service'}
              showToast={showToast}
              onUpdate={handleRefresh}
              onAttachmentUploaded={handleAttachmentUploaded}
              currentUserId={currentUser?.id}
            />
          )}
          {activeTab === 'verification' && (
            <VerificationSection
              order={refreshedOrder}
              canEdit={currentUser?.role === 'engineering_supervisor'}
              showToast={showToast}
              onUpdate={handleRefresh}
              onAttachmentUploaded={handleAttachmentUploaded}
              currentUserId={currentUser?.id}
            />
          )}
          {activeTab === 'review' && (
            <ReviewSection
              order={refreshedOrder}
              canEdit={currentUser?.role === 'park_manager'}
              showToast={showToast}
              onUpdate={handleRefresh}
              onAttachmentUploaded={handleAttachmentUploaded}
              currentUserId={currentUser?.id}
            />
          )}
          {activeTab === 'exceptions' && (
            <ExceptionsSection order={refreshedOrder} />
          )}
          {activeTab === 'audit' && (
            <AuditSection orderId={refreshedOrder.id} refreshKey={refreshAuditKey} />
          )}
        </div>
        <div className="modal-footer">
          <button className="btn" onClick={onClose}>关闭</button>
        </div>
      </div>
    </div>
  );
}
