import React, { useState, useEffect } from 'react';
import { apiRequest, createActivityForm, type ActivityFormCreateData } from '../utils/api';
import type { Event, ActivityForm } from '../types';
import { STATUS_LABELS, STATUS_COLORS } from '../types';

interface CreateFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (form: ActivityForm) => void;
}

export default function CreateFormModal({ isOpen, onClose, onSuccess }: CreateFormModalProps) {
  const [formData, setFormData] = useState<ActivityFormCreateData>({
    reader_name: '',
    reader_card_no: '',
    reader_phone: '',
    activity_title: '',
    activity_date: '',
    registration_id: undefined,
    event_id: undefined,
    source: 'online',
  });
  const [events, setEvents] = useState<Event[]>([]);
  const [registrations, setRegistrations] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [linkToRegistration, setLinkToRegistration] = useState(false);

  useEffect(() => {
    if (isOpen) {
      loadEvents();
      resetForm();
    }
  }, [isOpen]);

  useEffect(() => {
    if (formData.event_id) {
      loadRegistrations(formData.event_id);
    } else {
      setRegistrations([]);
    }
  }, [formData.event_id]);

  const loadEvents = async () => {
    try {
      const data = await apiRequest('/events');
      setEvents(data as Event[]);
    } catch (e) {
      console.error('加载活动失败:', e);
    }
  };

  const loadRegistrations = async (eventId: number) => {
    try {
      const data = await apiRequest(`/registrations?event_id=${eventId}`);
      setRegistrations(data as any[]);
    } catch (e) {
      console.error('加载报名记录失败:', e);
    }
  };

  const resetForm = () => {
    setFormData({
      reader_name: '',
      reader_card_no: '',
      reader_phone: '',
      activity_title: '',
      activity_date: '',
      registration_id: undefined,
      event_id: undefined,
      source: 'online',
    });
    setLinkToRegistration(false);
    setError('');
  };

  const handleRegistrationChange = (regId: string) => {
    if (!regId) {
      setFormData(prev => ({
        ...prev,
        registration_id: undefined,
        reader_name: '',
        reader_card_no: '',
        reader_phone: '',
      }));
      return;
    }

    const reg = registrations.find(r => r.id === parseInt(regId));
    if (reg) {
      setFormData(prev => ({
        ...prev,
        registration_id: reg.id,
        reader_name: reg.reader_name,
        reader_card_no: reg.reader_card_no,
        reader_phone: reg.reader_phone || prev.reader_phone,
      }));
    }
  };

  const handleEventChange = (eventId: string) => {
    if (!eventId) {
      setFormData(prev => ({
        ...prev,
        event_id: undefined,
        activity_title: '',
        activity_date: '',
        registration_id: undefined,
      }));
      return;
    }

    const event = events.find(e => e.id === parseInt(eventId));
    if (event) {
      setFormData(prev => ({
        ...prev,
        event_id: event.id,
        activity_title: event.title,
        activity_date: event.event_date || prev.activity_date,
      }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const submitData: ActivityFormCreateData = {
        reader_name: formData.reader_name,
        reader_card_no: formData.reader_card_no,
        reader_phone: formData.reader_phone || undefined,
        activity_title: formData.activity_title,
        activity_date: formData.activity_date || undefined,
        registration_id: linkToRegistration ? formData.registration_id : undefined,
        event_id: formData.event_id || undefined,
        source: formData.source,
      };

      const result = await createActivityForm(submitData);
      onSuccess(result as ActivityForm);
      onClose();
    } catch (e: any) {
      setError(e.message || '创建失败');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content large" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h3>📝 新建读者活动单</h3>
          <button className="btn-close" onClick={onClose}>×</button>
        </div>

        <form onSubmit={handleSubmit} className="form">
          {error && <div className="alert alert-danger">{error}</div>}

          <div className="form-row">
            <div className="form-check">
              <label className="form-check-label">
                <input
                  type="checkbox"
                  checked={linkToRegistration}
                  onChange={e => setLinkToRegistration(e.target.checked)}
                />
                关联已有活动报名
              </label>
            </div>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label>选择活动 *</label>
              <select
                value={formData.event_id || ''}
                onChange={e => handleEventChange(e.target.value)}
                required
              >
                <option value="">-- 请选择活动 --</option>
                {events.map(e => (
                  <option key={e.id} value={e.id}>
                    {e.title} - {e.event_date || '日期待定'}
                  </option>
                ))}
              </select>
            </div>

            {linkToRegistration && (
              <div className="form-group">
                <label>选择报名记录 *</label>
                <select
                  value={formData.registration_id || ''}
                  onChange={e => handleRegistrationChange(e.target.value)}
                  required={linkToRegistration}
                >
                  <option value="">-- 请选择报名记录 --</option>
                  {registrations.map(r => (
                    <option key={r.id} value={r.id}>
                      {r.reader_name} ({r.reader_card_no}) - {r.status}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="form-group">
              <label>读者姓名 *</label>
              <input
                type="text"
                value={formData.reader_name}
                onChange={e => setFormData(prev => ({ ...prev, reader_name: e.target.value }))}
                placeholder="请输入读者姓名"
                required
              />
            </div>

            <div className="form-group">
              <label>读者证号 *</label>
              <input
                type="text"
                value={formData.reader_card_no}
                onChange={e => setFormData(prev => ({ ...prev, reader_card_no: e.target.value }))}
                placeholder="请输入读者证号"
                required
              />
            </div>

            <div className="form-group">
              <label>联系电话</label>
              <input
                type="tel"
                value={formData.reader_phone || ''}
                onChange={e => setFormData(prev => ({ ...prev, reader_phone: e.target.value }))}
                placeholder="请输入联系电话"
              />
            </div>

            <div className="form-group">
              <label>活动名称 *</label>
              <input
                type="text"
                value={formData.activity_title}
                onChange={e => setFormData(prev => ({ ...prev, activity_title: e.target.value }))}
                placeholder="请输入活动名称"
                required
              />
            </div>

            <div className="form-group">
              <label>活动日期</label>
              <input
                type="date"
                value={formData.activity_date || ''}
                onChange={e => setFormData(prev => ({ ...prev, activity_date: e.target.value }))}
              />
            </div>

            <div className="form-group">
              <label>来源 *</label>
              <select
                value={formData.source}
                onChange={e => setFormData(prev => ({ ...prev, source: e.target.value }))}
                required
              >
                <option value="online">线上登记</option>
                <option value="import">批量导入</option>
                <option value="offline">线下登记</option>
              </select>
            </div>
          </div>

          <div className="modal-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={loading}
            >
              取消
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading}
            >
              {loading ? '创建中...' : '创建活动单'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
