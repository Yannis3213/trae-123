import React, { useState, useEffect, forwardRef, useImperativeHandle } from 'react';
import { apiRequest, createCheckin, getRegistrations } from '../utils/api';
import type { User, ActivityFormWithDiscrepancies } from '../types';
import { STATUS_LABELS, STATUS_COLORS } from '../types';

interface CheckinRecord {
  id: number;
  registration_id: number;
  event_id: number;
  checkin_time: string;
  checkin_method: string;
  operator_id?: number;
  reader_name: string;
  reader_card_no: string;
  event_title: string;
  reg_id: number;
  reg_status: string;
  activity_form?: ActivityFormWithDiscrepancies;
}

interface Props {
  user: User;
  onCheckinComplete?: () => void;
}

export interface CheckinPanelRef {
  refresh: () => void;
}

const CheckinPanel = forwardRef<CheckinPanelRef, Props>(({ user, onCheckinComplete }, ref) => {
  const [checkins, setCheckins] = useState<CheckinRecord[]>([]);
  const [registrations, setRegistrations] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [selectedRegId, setSelectedRegId] = useState('');
  const [expandedFormId, setExpandedFormId] = useState<number | null>(null);

  const canCheckin = user.role === 'registrar';

  useImperativeHandle(ref, () => ({
    refresh: () => {
      loadCheckins();
    },
  }));

  useEffect(() => {
    loadCheckins();
    loadAllRegistrations();
  }, []);

  const loadCheckins = async () => {
    setLoading(true);
    try {
      const data = await apiRequest<CheckinRecord[]>('/checkins?include_form=true');
      setCheckins(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadAllRegistrations = async () => {
    try {
      const data = await getRegistrations(undefined, false);
      setRegistrations(data as any[]);
    } catch (err: any) {
      console.error('加载报名记录失败:', err);
    }
  };

  const handleCheckin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRegId) {
      setError('请选择报名记录');
      return;
    }

    setError('');
    setLoading(true);

    try {
      const result = await createCheckin(parseInt(selectedRegId), 'manual');
      setSuccess('签到成功！读者活动单状态已同步更新');
      setSelectedRegId('');
      setShowModal(false);
      loadCheckins();
      if (onCheckinComplete) {
        onCheckinComplete();
      }
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    } catch {
      return dateStr;
    }
  };

  const availableRegistrations = registrations.filter(r => r.status === 'registered' && !checkins.some(c => c.registration_id === r.id));

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <h2 style={{ fontSize: '20px', fontWeight: 600 }}>签到核销</h2>
        {canCheckin && (
          <button className="btn btn-success" onClick={() => setShowModal(true)}>
            + 手动签到
          </button>
        )}
      </div>

      {error && <div className="error-message">{error}</div>}
      {success && <div className="success-message">{success}</div>}

      <div className="card">
        {loading && checkins.length === 0 ? (
          <div className="loading">加载中...</div>
        ) : checkins.length === 0 ? (
          <div className="empty-state">暂无签到记录</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>签到时间</th>
                <th>读者姓名</th>
                <th>读者证号</th>
                <th>活动名称</th>
                <th>签到方式</th>
                <th>活动单状态</th>
              </tr>
            </thead>
            <tbody>
              {checkins.map((checkin) => (
                <tr key={checkin.id}>
                  <td style={{ fontSize: '13px' }}>{formatDate(checkin.checkin_time)}</td>
                  <td>{checkin.reader_name}</td>
                  <td>{checkin.reader_card_no}</td>
                  <td>{checkin.event_title}</td>
                  <td>
                    <span className="tag">
                      {checkin.checkin_method === 'manual' ? '手动签到' : checkin.checkin_method}
                    </span>
                  </td>
                  <td>
                    {checkin.activity_form ? (
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                          <span
                            className="status-badge"
                            style={{ backgroundColor: STATUS_COLORS[checkin.activity_form.form_status] || '#6b7280' }}
                          >
                            {STATUS_LABELS[checkin.activity_form.form_status] || checkin.activity_form.form_status}
                          </span>
                          {checkin.activity_form.has_discrepancy && (
                            <span className="tag tag-danger">有差异</span>
                          )}
                          <button
                            style={{
                              background: 'none',
                              border: '1px solid #d1d5db',
                              borderRadius: '4px',
                              padding: '2px 6px',
                              fontSize: '10px',
                              cursor: 'pointer',
                              marginLeft: 'auto'
                            }}
                            onClick={() => setExpandedFormId(expandedFormId === checkin.activity_form!.id ? null : checkin.activity_form!.id)}
                          >
                            {expandedFormId === checkin.activity_form!.id ? '收起 ▲' : '详情 ▼'}
                          </button>
                        </div>
                        <div style={{ fontSize: '11px', color: '#9ca3af', marginTop: '4px', fontFamily: 'monospace' }}>
                          {checkin.activity_form.form_no}
                        </div>

                        {expandedFormId === checkin.activity_form!.id && (
                          <div style={{ marginTop: '8px', padding: '12px', background: '#f9fafb', borderRadius: '8px', border: '1px solid #e5e7eb' }}>
                            {checkin.activity_form.discrepancies && checkin.activity_form.discrepancies.length > 0 && (
                              <div style={{ marginBottom: '12px' }}>
                                <h4 style={{ fontSize: '12px', fontWeight: 600, marginBottom: '8px', color: '#dc2626' }}>
                                  ⚠️ 数据差异 ({checkin.activity_form.discrepancies.length}处)
                                </h4>
                                {checkin.activity_form.discrepancies.map((d, idx) => (
                                  <div key={idx} style={{ fontSize: '11px', color: '#374151', lineHeight: '1.6', marginBottom: '4px' }}>
                                    • <strong>{d.field_label || d.field_name}</strong>
                                    <span style={{ fontSize: '10px', color: '#6b7280', marginLeft: '4px' }}>
                                      ({d.data_source === 'events' ? 'events表' : d.data_source === 'registrations' ? 'registrations表' : d.data_source})
                                    </span>
                                    <div style={{ marginLeft: '16px', marginTop: '2px' }}>
                                      线上: <span style={{ color: '#059669', fontFamily: 'monospace' }}>{d.online_value}</span>
                                      {' | '}
                                      导入: <span style={{ color: '#dc2626', fontFamily: 'monospace' }}>{d.import_value}</span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}

                            {checkin.activity_form.exception_reasons && checkin.activity_form.exception_reasons.length > 0 && (
                              <div style={{ marginBottom: '12px' }}>
                                <h4 style={{ fontSize: '12px', fontWeight: 600, marginBottom: '8px', color: '#ea580c' }}>
                                  ❗ 异常原因 ({checkin.activity_form.exception_reasons.length}条)
                                </h4>
                                {checkin.activity_form.exception_reasons.map((e, idx) => (
                                  <div key={idx} style={{ fontSize: '11px', lineHeight: '1.6', marginBottom: '6px' }}>
                                    <span className={`tag ${e.resolved ? 'tag-success' : 'tag-danger'}`} style={{ marginRight: '6px' }}>
                                      {e.resolved ? '已解决' : '未解决'}
                                    </span>
                                    <strong>{e.description}</strong>
                                    {e.detail && <div style={{ color: '#6b7280', marginLeft: '24px', marginTop: '2px' }}>{e.detail}</div>}
                                  </div>
                                ))}
                              </div>
                            )}

                            {checkin.activity_form.processing_records && checkin.activity_form.processing_records.length > 0 && (
                              <div style={{ marginBottom: '12px' }}>
                                <h4 style={{ fontSize: '12px', fontWeight: 600, marginBottom: '8px', color: '#0369a1' }}>
                                  📋 处理记录 (最近{checkin.activity_form.processing_records.length}条)
                                </h4>
                                {checkin.activity_form.processing_records.map((r, idx) => (
                                  <div key={idx} style={{ fontSize: '11px', lineHeight: '1.6', marginBottom: '4px', color: '#374151' }}>
                                    • [{r.created_at.substring(5, 16)}] <strong>{r.operator_name}</strong>: {r.action}
                                    {r.remark && <span style={{ color: '#6b7280' }}> - {r.remark}</span>}
                                  </div>
                                ))}
                              </div>
                            )}

                            {checkin.activity_form.audit_notes && checkin.activity_form.audit_notes.length > 0 && (
                              <div>
                                <h4 style={{ fontSize: '12px', fontWeight: 600, marginBottom: '8px', color: '#7c3aed' }}>
                                  📝 审计备注 (最近{checkin.activity_form.audit_notes.length}条)
                                </h4>
                                {checkin.activity_form.audit_notes.map((n, idx) => (
                                  <div key={idx} style={{ fontSize: '11px', lineHeight: '1.6', marginBottom: '6px' }}>
                                    <span className={`tag ${n.note_type === 'correction' ? 'tag-warning' : n.note_type === 'review' ? 'tag-info' : 'tag'}`} style={{ marginRight: '6px' }}>
                                      {n.note_type === 'correction' ? '补正' : n.note_type === 'review' ? '审核' : n.note_type}
                                    </span>
                                    <strong>{n.operator_name}</strong>
                                    <span style={{ color: '#6b7280', fontSize: '10px', marginLeft: '4px' }}>[{n.created_at.substring(5, 16)}]</span>
                                    <div style={{ marginLeft: '24px', marginTop: '2px', color: '#374151' }}>{n.content}</div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="tag tag-warning">待生成</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <span className="modal-title">手动签到</span>
              <button className="modal-close" onClick={() => setShowModal(false)}>&times;</button>
            </div>

            <form onSubmit={handleCheckin}>
              <div className="form-group">
                <label>选择报名记录 *</label>
                <select
                  value={selectedRegId}
                  onChange={(e) => setSelectedRegId(e.target.value)}
                  required
                >
                  <option value="">-- 请选择报名记录 --</option>
                  {availableRegistrations.map((reg) => (
                    <option key={reg.id} value={reg.id}>
                      {reg.reader_name} ({reg.reader_card_no})
                    </option>
                  ))}
                </select>
                {availableRegistrations.length === 0 && (
                  <div style={{ fontSize: '12px', color: '#ef4444', marginTop: '8px' }}>
                    暂无可签到的报名记录
                  </div>
                )}
              </div>

              <div style={{ padding: '12px', background: '#d1fae5', borderRadius: '6px', marginBottom: '16px', fontSize: '13px' }}>
                ✅ 签到完成后将自动更新关联的读者活动单，记录签到证据
              </div>

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowModal(false)}
                >
                  取消
                </button>
                <button type="submit" className="btn btn-success" disabled={loading || availableRegistrations.length === 0}>
                  {loading ? '处理中...' : '确认签到'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
});

CheckinPanel.displayName = 'CheckinPanel';

export default CheckinPanel;
