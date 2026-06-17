import { useState } from 'react';
import { callbackOrder } from '../api';

export default function CallbackModal({ order, onClose, onDone }) {
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit() {
    if (!result.trim()) {
      setError('请输入回访结果');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await callbackOrder(order.id, result, order.version || 1);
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
        <h2>处置回访 - {order.order_no}</h2>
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
          <div className="detail-item" style={{ gridColumn: '1 / -1' }}>
            <div className="label">问题描述</div>
            <div className="value">{order.description}</div>
          </div>
        </div>
        <div className="form-group">
          <label>回访结果 *</label>
          <textarea
            value={result}
            onChange={(e) => setResult(e.target.value)}
            placeholder="请输入回访结果，如：已修复、用户满意..."
          />
        </div>
        <div className="modal-actions">
          <button className="btn btn-outline" onClick={onClose} disabled={loading}>取消</button>
          <button className="btn btn-primary" onClick={handleSubmit} disabled={loading}>
            {loading ? '提交中...' : '提交回访'}
          </button>
        </div>
      </div>
    </div>
  );
}
