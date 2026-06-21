import React, { useState } from 'react';
import Modal from './Modal';
import { orderApi } from '../api';

function BatchStatusModal({ selectedIds, onClose, onSuccess }) {
  const currentUser = JSON.parse(localStorage.getItem('crossBorderUser') || '{}');
  const [form, setForm] = useState({
    status: '待签收',
    record_type: '正常',
    evidence: '',
    exception_reason: '',
    remark: '',
    operation_type: '批量状态变更',
  });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    setLoading(true);
    try {
      await orderApi.batchUpdateStatus({
        ids: selectedIds,
        ...form,
        operator: currentUser.name,
        operator_role: currentUser.role,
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
        {loading ? '处理中...' : '确认批量更新'}
      </button>
    </>
  );

  return (
    <Modal title={`批量状态变更 (${selectedIds.length} 条)`} onClose={onClose} footer={footer}>
      <div className="form-row">
        <div className="form-group">
          <label className="form-label">目标状态</label>
          <select
            className="form-select"
            value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value })}
          >
            <option value="待签收">待签收</option>
            <option value="异常回传">异常回传</option>
            <option value="签收完成">签收完成</option>
          </select>
        </div>
        <div className="form-group">
          <label className="form-label">记录类型</label>
          <select
            className="form-select"
            value={form.record_type}
            onChange={(e) => setForm({ ...form, record_type: e.target.value })}
          >
            <option value="正常">正常</option>
            <option value="缺材料">缺材料</option>
            <option value="逾期">逾期</option>
            <option value="退回补正">退回补正</option>
            <option value="状态冲突">状态冲突</option>
          </select>
        </div>
      </div>

      <div className="form-group">
        <label className="form-label">操作类型</label>
        <input
          type="text"
          className="form-input"
          value={form.operation_type}
          onChange={(e) => setForm({ ...form, operation_type: e.target.value })}
        />
      </div>

      <div className="form-group">
        <label className="form-label">证据文件</label>
        <input
          type="text"
          className="form-input"
          value={form.evidence}
          onChange={(e) => setForm({ ...form, evidence: e.target.value })}
          placeholder="批量操作的证据文件（可选）"
        />
      </div>

      <div className="form-group">
        <label className="form-label">异常原因</label>
        <textarea
          className="form-textarea"
          value={form.exception_reason}
          onChange={(e) => setForm({ ...form, exception_reason: e.target.value })}
          placeholder="如设为异常状态，请填写异常原因（可选）"
        />
      </div>

      <div className="form-group">
        <label className="form-label">备注</label>
        <textarea
          className="form-textarea"
          value={form.remark}
          onChange={(e) => setForm({ ...form, remark: e.target.value })}
          placeholder="批量操作备注（可选）"
        />
      </div>
    </Modal>
  );
}

export default BatchStatusModal;
