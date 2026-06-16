import React, { useState } from 'react';
import { apiRequest } from '../utils/api';
import type { FormDetail, User } from '../types';
import { STATUS_LABELS, STATUS_COLORS, ERROR_TYPE_LABELS } from '../types';
import AuditTrail from './AuditTrail';

interface Props {
  form: FormDetail;
  user: User;
  onBack: () => void;
  onRefresh: () => void;
}

export default function FormDetailView({ form, user, onBack, onRefresh }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showCorrection, setShowCorrection] = useState(false);
  const [correctionData, setCorrectionData] = useState({
    reader_name: form.reader_name,
    reader_phone: form.reader_phone || '',
    activity_title: form.activity_title || '',
    activity_date: form.activity_date || '',
    remark: '',
  });

  const canEdit = user.role === 'registrar' && ['draft', 'correction_needed'].includes(form.form_status);
  const canSubmit = user.role === 'registrar' && ['draft', 'correction_needed'].includes(form.form_status);
  const canApprove = user.role === 'supervisor' && form.form_status === 'pending_review';
  const canRequestCorrection = (user.role === 'supervisor' && form.form_status === 'pending_review') ||
                                (user.role === 'reviewer' && form.form_status === 'reviewing');
  const canArchive = user.role === 'reviewer' && form.form_status === 'reviewing';
  const canReject = user.role === 'reviewer' && form.form_status === 'reviewing';

  const handleStatusChange = async (targetStatus: string, remark: string = '') => {
    setError('');
    setLoading(true);
    try {
      await apiRequest(`/activity-forms/${form.id}/status`, {
        method: 'POST',
        body: JSON.stringify({
          target_status: targetStatus,
          remark,
        }),
      });
      setSuccess('操作成功');
      onRefresh();
      setTimeout(() => setSuccess(''), 2000);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCorrectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await apiRequest(`/activity-forms/${form.id}`, {
        method: 'PUT',
        body: JSON.stringify(correctionData),
      });
      setSuccess('补正成功');
      setShowCorrection(false);
      onRefresh();
      setTimeout(() => setSuccess(''), 2000);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const getExceptionItemStyle = (resolved: boolean): React.CSSProperties => ({
    padding: '10px',
    background: resolved ? '#f0fdf4' : '#fef2f2',
    borderRadius: '6px',
    border: `1px solid ${resolved ? '#bbf7d0' : '#fecaca'}`,
  });

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
        <button className="btn btn-secondary btn-sm" onClick={onBack}>
          ← 返回列表
        </button>
        <h2 style={{ fontSize: '20px', fontWeight: 600 }}>读者活动单详情</h2>
      </div>

      {error && <div className="error-message">{error}</div>}
      {success && <div className="success-message">{success}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '20px' }}>
        <div className="card" style={{ marginBottom: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px' }}>
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '8px' }}>
                活动单编号：
                <span style={{ fontFamily: 'monospace', color: '#1e40af' }}>{form.form_no}</span>
              </h3>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                <span
                  className="status-badge"
                  style={{ backgroundColor: STATUS_COLORS[form.form_status] || '#6b7280' }}
                >
                  {STATUS_LABELS[form.form_status] || form.form_status}
                </span>
                <span className={form.source === 'import' ? 'tag tag-warning' : 'tag'}>
                  {form.source === 'import' ? '批量导入' : '线上登记'}
                </span>
                {form.has_discrepancy && <span className="tag tag-danger">存在差异</span>}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '12px', color: '#6b7280' }}>版本 v{form.version}</div>
              {form.deadline && (
                <div style={{ fontSize: '12px', color: '#ef4444', marginTop: '4px' }}>
                  办理时限：{new Date(form.deadline).toLocaleString('zh-CN')}
                </div>
              )}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px 24px', paddingTop: '16px', borderTop: '1px solid #e5e7eb' }}>
            <div>
              <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>读者姓名</div>
              <div style={{ fontWeight: 500 }}>{form.reader_name}</div>
            </div>
            <div>
              <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>读者证号</div>
              <div style={{ fontWeight: 500 }}>{form.reader_card_no}</div>
            </div>
            <div>
              <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>联系电话</div>
              <div style={{ fontWeight: 500 }}>{form.reader_phone || '-'}</div>
            </div>
            <div>
              <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>活动名称</div>
              <div style={{ fontWeight: 500 }}>{form.activity_title || '-'}</div>
            </div>
            <div>
              <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>活动日期</div>
              <div style={{ fontWeight: 500 }}>{form.activity_date || '-'}</div>
            </div>
            <div>
              <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>创建时间</div>
              <div style={{ fontWeight: 500 }}>{form.created_at}</div>
            </div>
          </div>
        </div>

        <div>
          <div className="card" style={{ marginBottom: '20px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '16px' }}>操作</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {canEdit && (
                <button
                  className="btn btn-secondary"
                  onClick={() => setShowCorrection(true)}
                >
                  ✏️ 编辑/补正
                </button>
              )}
              {canSubmit && (
                <button
                  className="btn btn-primary"
                  onClick={() => handleStatusChange('pending_review')}
                  disabled={loading}
                >
                  📤 提交审核
                </button>
              )}
              {canApprove && (
                <button
                  className="btn btn-success"
                  onClick={() => handleStatusChange('reviewing')}
                  disabled={loading}
                >
                  ✅ 审核通过（送复核）
                </button>
              )}
              {canRequestCorrection && (
                <button
                  className="btn btn-warning"
                  onClick={() => handleStatusChange('correction_needed')}
                  disabled={loading}
                >
                  ⚠️ 退回补正
                </button>
              )}
              {canArchive && (
                <button
                  className="btn btn-success"
                  onClick={() => handleStatusChange('archived')}
                  disabled={loading}
                >
                  📦 复核归档
                </button>
              )}
              {canReject && (
                <button
                  className="btn btn-danger"
                  onClick={() => handleStatusChange('rejected')}
                  disabled={loading}
                >
                  ❌ 驳回
                </button>
              )}
              {!canEdit && !canSubmit && !canApprove && !canRequestCorrection && !canArchive && !canReject && (
                <div style={{ fontSize: '13px', color: '#9ca3af', textAlign: 'center', padding: '12px' }}>
                  您当前角色无操作权限
                </div>
              )}
            </div>
          </div>

          {form.exception_reasons.length > 0 && (
            <div className="card">
              <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '12px' }}>
                <span style={{ color: '#ef4444' }}>异常原因</span>
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {form.exception_reasons.map((ex) => (
                  <div key={ex.id} style={getExceptionItemStyle(ex.resolved)}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span className={ex.resolved ? 'tag tag-success' : 'tag tag-danger'}>
                        {ERROR_TYPE_LABELS[ex.reason_type] || ex.reason_type}
                      </span>
                      {ex.resolved && <span style={{ fontSize: '11px', color: '#10b981' }}>已解决</span>}
                    </div>
                    <div style={{ fontSize: '13px', marginTop: '6px' }}>{ex.description}</div>
                    {ex.detail && (
                      <div style={{ fontSize: '12px', color: '#6b7280', marginTop: '4px' }}>
                        {ex.detail}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {form.has_discrepancy && form.discrepancies.length > 0 && (
        <div className="card" style={{ marginBottom: '20px' }}>
          <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '16px', color: '#dc2626' }}>
            ⚠️ 数据差异对比（共 {form.discrepancies.length} 处）
          </h3>
          <p style={{ fontSize: '13px', color: '#6b7280', marginBottom: '12px' }}>
            线上记录（来自 events/registrations 表）与输入/导入数据不一致的字段：
          </p>
          <table>
            <thead>
              <tr>
                <th>字段名称</th>
                <th>数据来源</th>
                <th>线上记录值（真实）</th>
                <th>输入/导入值</th>
                <th>状态</th>
              </tr>
            </thead>
            <tbody>
              {form.discrepancies.map((d) => (
                <tr key={d.field_name}>
                  <td style={{ fontWeight: 500 }}>{d.field_label || d.field_name}</td>
                  <td>
                    <span className="tag" style={{ fontSize: '11px' }}>
                      {d.data_source === 'events' ? 'events 表' : d.data_source === 'registrations' ? 'registrations 表' : d.data_source || '未知'}
                    </span>
                  </td>
                  <td style={{ color: '#059669', fontFamily: 'monospace', fontSize: '12px' }}>
                    {d.online_value || '-'}
                  </td>
                  <td style={{ color: '#dc2626', fontFamily: 'monospace', fontSize: '12px' }}>
                    {d.import_value || '-'}
                  </td>
                  <td>
                    <span className="tag tag-danger">不一致</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ marginTop: '12px', padding: '10px', background: '#fef3c7', borderRadius: '6px', fontSize: '12px', color: '#92400e' }}>
            💡 请根据线上真实值核实数据，如需修改请点击「✏️ 编辑/补正」按钮
          </div>
        </div>
      )}

      {form.attachments.length > 0 && (
        <div className="card" style={{ marginBottom: '20px' }}>
          <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '16px' }}>附件/证据</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
            {form.attachments.map((att) => (
              <div
                key={att.id}
                style={{
                  padding: '12px',
                  border: '1px solid #e5e7eb',
                  borderRadius: '6px',
                  minWidth: '200px',
                  background: '#f9fafb',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span>📎</span>
                  <span style={{ fontSize: '13px', fontWeight: 500 }}>{att.file_name}</span>
                </div>
                <div style={{ fontSize: '11px', color: '#9ca3af', marginTop: '4px' }}>
                  {att.evidence_type && <span className="tag">{att.evidence_type}</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <AuditTrail
        formId={form.id}
        records={form.processing_records}
        notes={form.audit_notes}
        exceptions={form.exception_reasons}
      />

      {showCorrection && (
        <div className="modal-overlay" onClick={() => setShowCorrection(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <span className="modal-title">补正读者活动单</span>
              <button className="modal-close" onClick={() => setShowCorrection(false)}>&times;</button>
            </div>

            <form onSubmit={handleCorrectionSubmit}>
              <div className="form-group">
                <label>读者姓名</label>
                <input
                  type="text"
                  value={correctionData.reader_name}
                  onChange={(e) => setCorrectionData({ ...correctionData, reader_name: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>联系电话</label>
                <input
                  type="tel"
                  value={correctionData.reader_phone}
                  onChange={(e) => setCorrectionData({ ...correctionData, reader_phone: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>活动名称</label>
                <input
                  type="text"
                  value={correctionData.activity_title}
                  onChange={(e) => setCorrectionData({ ...correctionData, activity_title: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>活动日期</label>
                <input
                  type="text"
                  value={correctionData.activity_date}
                  onChange={(e) => setCorrectionData({ ...correctionData, activity_date: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>补正说明</label>
                <textarea
                  rows={3}
                  value={correctionData.remark}
                  onChange={(e) => setCorrectionData({ ...correctionData, remark: e.target.value })}
                  placeholder="请说明补正原因..."
                />
              </div>

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowCorrection(false)}
                >
                  取消
                </button>
                <button type="submit" className="btn btn-primary" disabled={loading}>
                  {loading ? '保存中...' : '保存补正'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
