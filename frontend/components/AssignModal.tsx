'use client';

import { useState } from 'react';
import { assignOrder } from '@/lib/api';

interface AssignModalProps {
  order: any;
  traders: any[];
  onClose: () => void;
  onSuccess: () => void;
}

export function AssignModal({ order, traders, onClose, onSuccess }: AssignModalProps) {
  const [handlerUsername, setHandlerUsername] = useState('');
  const [remark, setRemark] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!handlerUsername) {
      alert('请选择处理人');
      return;
    }
    setLoading(true);
    try {
      await assignOrder(order.id, {
        handler_username: handlerUsername,
        version: order.version,
        remark,
      });
      onSuccess();
    } catch (e: any) {
      alert(e.message || '分派失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span className="modal-title">分派偏差处理单</span>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>
        <div className="modal-body">
          <div className="form-item">
            <label className="form-label">单据编号</label>
            <div style={{ fontSize: 14, color: '#333' }}>{order.order_no}</div>
          </div>
          <div className="form-item">
            <label className="form-label">当前版本</label>
            <div style={{ fontSize: 14, color: '#333' }}>v{order.version}</div>
          </div>
          <div className="form-item">
            <label className="form-label">选择交易专员</label>
            <select
              className="form-select"
              value={handlerUsername}
              onChange={(e) => setHandlerUsername(e.target.value)}
            >
              <option value="">请选择</option>
              {traders.map((t) => (
                <option key={t.username} value={t.username}>
                  {t.name} ({t.username})
                </option>
              ))}
            </select>
          </div>
          <div className="form-item">
            <label className="form-label">分派备注</label>
            <textarea
              className="form-textarea"
              value={remark}
              onChange={(e) => setRemark(e.target.value)}
              placeholder="请输入分派备注"
            />
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn btn-default" onClick={onClose} disabled={loading}>
            取消
          </button>
          <button className="btn btn-primary" onClick={handleSubmit} disabled={loading}>
            {loading ? '提交中...' : '确认分派'}
          </button>
        </div>
      </div>
    </div>
  );
}
