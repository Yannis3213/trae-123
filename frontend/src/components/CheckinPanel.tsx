import React, { useState, useEffect } from 'react';
import { apiRequest } from '../utils/api';
import type { User } from '../types';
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
}

interface Props {
  user: User;
}

export default function CheckinPanel({ user }: Props) {
  const [checkins, setCheckins] = useState<CheckinRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [regId, setRegId] = useState('');

  const canCheckin = user.role === 'registrar';

  useEffect(() => {
    loadCheckins();
  }, []);

  const loadCheckins = async () => {
    setLoading(true);
    try {
      const data = await apiRequest<CheckinRecord[]>('/checkins');
      setCheckins(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCheckin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await apiRequest('/checkins', {
        method: 'POST',
        body: JSON.stringify({
          registration_id: parseInt(regId),
          checkin_method: 'manual',
        }),
      });
      setSuccess('签到成功！');
      setRegId('');
      setShowModal(false);
      loadCheckins();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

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
              </tr>
            </thead>
            <tbody>
              {checkins.map((checkin) => (
                <tr key={checkin.id}>
                  <td style={{ fontSize: '13px' }}>{checkin.checkin_time}</td>
                  <td>{checkin.reader_name}</td>
                  <td>{checkin.reader_card_no}</td>
                  <td>{checkin.event_title}</td>
                  <td>
                    <span className="tag">
                      {checkin.checkin_method === 'manual' ? '手动签到' : checkin.checkin_method}
                    </span>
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
                <label>报名记录ID *</label>
                <input
                  type="number"
                  value={regId}
                  onChange={(e) => setRegId(e.target.value)}
                  placeholder="请输入报名记录ID"
                  required
                />
              </div>

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowModal(false)}
                >
                  取消
                </button>
                <button type="submit" className="btn btn-success" disabled={loading}>
                  {loading ? '处理中...' : '确认签到'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
