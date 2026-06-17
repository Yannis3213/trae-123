import { useState } from 'react';
import { reviewOrder } from '../api';

export default function ReviewModal({ order, onClose, onDone }) {
  const [action, setAction] = useState('approve');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit() {
    setError('');
    setLoading(true);
    try {
      await reviewOrder(order.id, action, reason, order.version || 1);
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
        <h2>审核报修单 - {order.order_no}</h2>

        {error && <div className="error-banner">{error}</div>}

        <div className="detail-grid" style={{ marginBottom: 16 }}>
          <div className="detail-item">
            <div className="label">报修人</div>
            <div className="value">{order.reporter_name}</div>
          </div>
          <div className="detail-item">
            <div className="label">联系电话</div>
            <div className="value">{order.reporter_phone}</div>
          </div>
          <div className="detail-item">
            <div className="label">报修地址</div>
            <div className="value">{order.reporter_address}</div>
          </div>
          <div className="detail-item">
            <div className="label">紧急程度</div>
            <div className="value">{order.urgency === 'urgent' ? '紧急' : order.urgency === 'emergency' ? '特急' : '普通'}</div>
          </div>
          <div className="detail-item" style={{ gridColumn: '1 / -1' }}>
            <div className="label">问题描述</div>
            <div className="value">{order.description}</div>
          </div>
        </div>

        <div className="form-group">
          <label>审核操作</label>
          <select value={action} onChange={(e) => setAction(e.target.value)}>
            <option value="approve">批准通过</option>
            <option value="return">退回补正</option>
          </select>
        </div>

        {action === 'return' && (
          <div className="form-group">
            <label>退回原因 *</label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="请输入退回原因..."
              required
            />
          </div>
        )}

        <div className="modal-actions">
          <button className="btn btn-outline" onClick={onClose} disabled={loading}>
            取消
          </button>
          <button
            className={`btn ${action === 'approve' ? 'btn-success' : 'btn-danger'}`}
            onClick={handleSubmit}
            disabled={loading || (action === 'return' && !reason.trim())}
          >
            {loading ? '处理中...' : action === 'approve' ? '批准' : '退回'}
          </button>
        </div>
      </div>
    </div>
  );
}
