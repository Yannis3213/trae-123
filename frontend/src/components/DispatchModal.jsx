import { useState } from 'react';
import { dispatchOrder } from '../api';

export default function DispatchModal({ order, onClose, onDone }) {
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit() {
    setLoading(true);
    setError('');
    try {
      await dispatchOrder(order.id, note, order.version || 1);
      onDone();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>抢险派工 - {order.order_no}</h2>
        {error && <div className="error-banner">{error}</div>}
        <div className="detail-grid" style={{ marginBottom: 16 }}>
          <div className="detail-item">
            <div className="label">报修人</div>
            <div className="value">{order.reporter_name}</div>
          </div>
          <div className="detail-item">
            <div className="label">报修地址</div>
            <div className="value">{order.reporter_address}</div>
          </div>
          <div className="detail-item" style={{ gridColumn: '1 / -1' }}>
            <div className="label">问题描述</div>
            <div className="value">{order.description}</div>
          </div>
        </div>
        <div className="form-group">
          <label>派工备注</label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="请输入派工备注信息..."
          />
        </div>
        <div className="modal-actions">
          <button className="btn btn-outline" onClick={onClose} disabled={loading}>取消</button>
          <button className="btn btn-secondary" onClick={handleSubmit} disabled={loading}>
            {loading ? '派工中...' : '确认派工'}
          </button>
        </div>
      </div>
    </div>
  );
}
