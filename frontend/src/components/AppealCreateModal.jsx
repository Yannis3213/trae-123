import React, { useState } from 'react';
import Modal from './Modal';
import { appealApi } from '../api';

function AppealCreateModal({ orderId, orderNo, onClose, onSuccess }) {
  const currentUser = JSON.parse(localStorage.getItem('crossBorderUser') || '{}');
  const [form, setForm] = useState({
    reason: '',
    evidence: '',
  });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!form.reason) {
      alert('请填写申诉原因');
      return;
    }

    setLoading(true);
    try {
      await appealApi.create({
        order_id: orderId,
        reason: form.reason,
        evidence: form.evidence,
        submitter: currentUser.name,
        submitter_role: currentUser.role,
      });
      onSuccess && onSuccess();
    } catch (err) {
      alert(err.message);
    } finally {
      setLoading(false);
    }
  };

  const footer = (
    <>
      <button className="btn btn-default" onClick={onClose}>取消</button>
      <button className="btn btn-primary" onClick={handleSubmit} disabled={loading}>
        {loading ? '提交中...' : '提交申诉'}
      </button>
    </>
  );

  return (
    <Modal title={`提交异常申诉 - ${orderNo}`} onClose={onClose} footer={footer}>
      <div className="alert alert-info" style={{ marginBottom: '16px' }}>
        申诉流程：提交 → 受理 → 驳回补正 → 再次提交
      </div>

      <div className="form-group">
        <label className="form-label">申诉原因 *</label>
        <textarea
          className="form-textarea"
          value={form.reason}
          onChange={(e) => setForm({ ...form, reason: e.target.value })}
          placeholder="请详细描述申诉原因和理由"
        />
      </div>

      <div className="form-group">
        <label className="form-label">证据材料</label>
        <input
          type="text"
          className="form-input"
          value={form.evidence}
          onChange={(e) => setForm({ ...form, evidence: e.target.value })}
          placeholder="支持申诉的证据文件名或链接"
        />
      </div>

      <div className="form-group">
        <label className="form-label">提交人</label>
        <input
          type="text"
          className="form-input"
          value={`${currentUser.name} (${currentUser.role})`}
          disabled
        />
      </div>
    </Modal>
  );
}

export default AppealCreateModal;
