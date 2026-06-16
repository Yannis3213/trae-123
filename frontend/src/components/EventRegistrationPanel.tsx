import React, { useState, useEffect, forwardRef, useImperativeHandle } from 'react';
import { apiRequest, createRegistration } from '../utils/api';
import type { Event, Registration, User, ActivityFormWithDiscrepancies } from '../types';
import { STATUS_LABELS, STATUS_COLORS } from '../types';

interface Props {
  user: User;
  onActivityFormCreated?: () => void;
}

export interface EventRegistrationPanelRef {
  refresh: () => void;
}

const EventRegistrationPanel = forwardRef<EventRegistrationPanelRef, Props>(({ user, onActivityFormCreated }, ref) => {
  const [events, setEvents] = useState<Event[]>([]);
  const [registrations, setRegistrations] = useState<(Registration & { activity_form?: ActivityFormWithDiscrepancies })[]>([]);
  const [expandedFormId, setExpandedFormId] = useState<number | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [formData, setFormData] = useState({
    reader_name: '',
    reader_card_no: '',
    reader_phone: '',
  });

  const canRegister = user.role === 'registrar';

  useImperativeHandle(ref, () => ({
    refresh: () => {
      loadEvents();
      if (selectedEvent) {
        loadRegistrations(selectedEvent);
      }
    },
  }));

  useEffect(() => {
    loadEvents();
  }, []);

  useEffect(() => {
    if (selectedEvent) {
      loadRegistrations(selectedEvent);
    } else {
      setRegistrations([]);
    }
  }, [selectedEvent]);

  const loadEvents = async () => {
    setLoading(true);
    try {
      const data = await apiRequest<Event[]>('/events');
      setEvents(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadRegistrations = async (eventId: number) => {
    setLoading(true);
    try {
      const data = await apiRequest<any[]>(`/registrations?event_id=${eventId}&include_form=true`);
      setRegistrations(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEvent) {
      setError('请先选择活动');
      return;
    }

    setError('');
    setLoading(true);

    try {
      const result = await createRegistration({
        event_id: selectedEvent,
        ...formData,
      });
      setSuccess('报名成功！读者活动单已自动创建');
      setFormData({ reader_name: '', reader_card_no: '', reader_phone: '' });
      setShowModal(false);
      loadRegistrations(selectedEvent);
      if (onActivityFormCreated) {
        onActivityFormCreated();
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

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <h2 style={{ fontSize: '20px', fontWeight: 600 }}>活动报名</h2>
        {canRegister && (
          <button
            className="btn btn-primary"
            onClick={() => setShowModal(true)}
            disabled={!selectedEvent}
          >
            + 新增报名
          </button>
        )}
      </div>

      {error && <div className="error-message">{error}</div>}
      {success && <div className="success-message">{success}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: '280px 1fr', gap: '20px' }}>
        <div className="card">
          <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '16px' }}>活动列表</h3>
          {loading && events.length === 0 ? (
            <div className="loading">加载中...</div>
          ) : events.length === 0 ? (
            <div className="empty-state">暂无活动</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {events.map((event) => (
                <div
                  key={event.id}
                  onClick={() => setSelectedEvent(event.id)}
                  style={{
                    padding: '12px',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    background: selectedEvent === event.id ? '#eff6ff' : 'white',
                    border: selectedEvent === event.id ? '1px solid #3b82f6' : '1px solid #e5e7eb',
                    transition: 'all 0.2s',
                  }}
                >
                  <div style={{ fontWeight: 500, marginBottom: '4px' }}>{event.title}</div>
                  <div style={{ fontSize: '12px', color: '#6b7280' }}>
                    {event.event_date} · {event.location || '待定'}
                  </div>
                  <div style={{ marginTop: '6px' }}>
                    <span
                      className="status-badge"
                      style={{ backgroundColor: STATUS_COLORS[event.status] || '#6b7280' }}
                    >
                      {STATUS_LABELS[event.status] || event.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '16px' }}>
            {selectedEvent ? '报名名单' : '请选择活动查看报名名单'}
          </h3>
          {loading ? (
            <div className="loading">加载中...</div>
          ) : registrations.length === 0 ? (
            <div className="empty-state">暂无报名记录</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>读者姓名</th>
                  <th>读者证号</th>
                  <th>联系电话</th>
                  <th>报名状态</th>
                  <th>活动单状态</th>
                  <th>报名时间</th>
                </tr>
              </thead>
              <tbody>
                {registrations.map((reg) => (
                  <tr key={reg.id}>
                    <td>{reg.reader_name}</td>
                    <td>{reg.reader_card_no}</td>
                    <td>{reg.reader_phone || '-'}</td>
                    <td>
                      <span
                        className="status-badge"
                        style={{ backgroundColor: STATUS_COLORS[reg.status] || '#6b7280' }}
                      >
                        {STATUS_LABELS[reg.status] || reg.status}
                      </span>
                    </td>
                    <td>
                      {reg.activity_form ? (
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                            <span
                              className="status-badge"
                              style={{ backgroundColor: STATUS_COLORS[reg.activity_form.form_status] || '#6b7280' }}
                            >
                              {STATUS_LABELS[reg.activity_form.form_status] || reg.activity_form.form_status}
                            </span>
                            {reg.activity_form.has_discrepancy && (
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
                              onClick={() => setExpandedFormId(expandedFormId === reg.activity_form!.id ? null : reg.activity_form!.id)}
                            >
                              {expandedFormId === reg.activity_form!.id ? '收起 ▲' : '详情 ▼'}
                            </button>
                          </div>
                          <div style={{ fontSize: '11px', color: '#9ca3af', marginTop: '4px', fontFamily: 'monospace' }}>
                            {reg.activity_form.form_no}
                          </div>

                          {expandedFormId === reg.activity_form!.id && (
                            <div style={{ marginTop: '8px', padding: '12px', background: '#f9fafb', borderRadius: '8px', border: '1px solid #e5e7eb' }}>
                              {reg.activity_form.discrepancies && reg.activity_form.discrepancies.length > 0 && (
                                <div style={{ marginBottom: '12px' }}>
                                  <h4 style={{ fontSize: '12px', fontWeight: 600, marginBottom: '8px', color: '#dc2626' }}>
                                    ⚠️ 数据差异 ({reg.activity_form.discrepancies.length}处)
                                  </h4>
                                  {reg.activity_form.discrepancies.map((d, idx) => (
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

                              {reg.activity_form.exception_reasons && reg.activity_form.exception_reasons.length > 0 && (
                                <div style={{ marginBottom: '12px' }}>
                                  <h4 style={{ fontSize: '12px', fontWeight: 600, marginBottom: '8px', color: '#ea580c' }}>
                                    ❗ 异常原因 ({reg.activity_form.exception_reasons.length}条)
                                  </h4>
                                  {reg.activity_form.exception_reasons.map((e, idx) => (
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

                              {reg.activity_form.processing_records && reg.activity_form.processing_records.length > 0 && (
                                <div style={{ marginBottom: '12px' }}>
                                  <h4 style={{ fontSize: '12px', fontWeight: 600, marginBottom: '8px', color: '#0369a1' }}>
                                    📋 处理记录 (最近{reg.activity_form.processing_records.length}条)
                                  </h4>
                                  {reg.activity_form.processing_records.map((r, idx) => (
                                    <div key={idx} style={{ fontSize: '11px', lineHeight: '1.6', marginBottom: '4px', color: '#374151' }}>
                                      • [{r.created_at.substring(5, 16)}] <strong>{r.operator_name}</strong>: {r.action}
                                      {r.remark && <span style={{ color: '#6b7280' }}> - {r.remark}</span>}
                                    </div>
                                  ))}
                                </div>
                              )}

                              {reg.activity_form.audit_notes && reg.activity_form.audit_notes.length > 0 && (
                                <div>
                                  <h4 style={{ fontSize: '12px', fontWeight: 600, marginBottom: '8px', color: '#7c3aed' }}>
                                    📝 审计备注 (最近{reg.activity_form.audit_notes.length}条)
                                  </h4>
                                  {reg.activity_form.audit_notes.map((n, idx) => (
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
                    <td style={{ fontSize: '12px', color: '#6b7280' }}>
                      {reg.registered_at ? formatDate(reg.registered_at) : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <span className="modal-title">新增活动报名</span>
              <button className="modal-close" onClick={() => setShowModal(false)}>&times;</button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label>读者姓名 *</label>
                <input
                  type="text"
                  value={formData.reader_name}
                  onChange={(e) => setFormData({ ...formData, reader_name: e.target.value })}
                  required
                />
              </div>

              <div className="form-group">
                <label>读者证号 *</label>
                <input
                  type="text"
                  value={formData.reader_card_no}
                  onChange={(e) => setFormData({ ...formData, reader_card_no: e.target.value })}
                  placeholder="例如：RD20240001"
                  required
                />
              </div>

              <div className="form-group">
                <label>联系电话</label>
                <input
                  type="tel"
                  value={formData.reader_phone}
                  onChange={(e) => setFormData({ ...formData, reader_phone: e.target.value })}
                />
              </div>

              <div style={{ padding: '12px', background: '#fef3c7', borderRadius: '6px', marginBottom: '16px', fontSize: '13px' }}>
                💡 报名成功后将自动创建读者活动单，进入「草稿」状态
              </div>

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowModal(false)}
                >
                  取消
                </button>
                <button type="submit" className="btn btn-primary" disabled={loading}>
                  {loading ? '提交中...' : '确认报名'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
});

EventRegistrationPanel.displayName = 'EventRegistrationPanel';

export default EventRegistrationPanel;
