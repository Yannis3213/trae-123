import React, { useState } from 'react';
import Modal from './Modal';
import { orderApi } from '../api';

function OrderCreateModal({ onClose, onSuccess }) {
  const currentUser = JSON.parse(localStorage.getItem('crossBorderUser') || '{}');
  const [form, setForm] = useState({
    sku: '',
    product_name: '',
    quantity: 1,
    amount: 0,
    destination_country: '',
    tracking_no: '',
    evidence: '',
    remark: '',
  });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!form.product_name) {
      alert('请输入商品名称');
      return;
    }

    setLoading(true);
    try {
      await orderApi.create({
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
        {loading ? '创建中...' : '创建订单'}
      </button>
    </>
  );

  return (
    <Modal title="新增跨境订单" onClose={onClose} footer={footer}>
      <div className="form-row">
        <div className="form-group">
          <label className="form-label">SKU</label>
          <input
            type="text"
            className="form-input"
            value={form.sku}
            onChange={(e) => setForm({ ...form, sku: e.target.value })}
            placeholder="请输入SKU"
          />
        </div>
        <div className="form-group">
          <label className="form-label">商品名称 *</label>
          <input
            type="text"
            className="form-input"
            value={form.product_name}
            onChange={(e) => setForm({ ...form, product_name: e.target.value })}
            placeholder="请输入商品名称"
          />
        </div>
      </div>

      <div className="form-row">
        <div className="form-group">
          <label className="form-label">数量</label>
          <input
            type="number"
            className="form-input"
            value={form.quantity}
            onChange={(e) => setForm({ ...form, quantity: parseInt(e.target.value) || 0 })}
          />
        </div>
        <div className="form-group">
          <label className="form-label">金额 (元)</label>
          <input
            type="number"
            className="form-input"
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: parseFloat(e.target.value) || 0 })}
          />
        </div>
      </div>

      <div className="form-row">
        <div className="form-group">
          <label className="form-label">目的国家</label>
          <input
            type="text"
            className="form-input"
            value={form.destination_country}
            onChange={(e) => setForm({ ...form, destination_country: e.target.value })}
            placeholder="如：美国、日本"
          />
        </div>
        <div className="form-group">
          <label className="form-label">运单号</label>
          <input
            type="text"
            className="form-input"
            value={form.tracking_no}
            onChange={(e) => setForm({ ...form, tracking_no: e.target.value })}
            placeholder="物流跟踪单号"
          />
        </div>
      </div>

      <div className="form-group">
        <label className="form-label">证据文件</label>
        <input
          type="text"
          className="form-input"
          value={form.evidence}
          onChange={(e) => setForm({ ...form, evidence: e.target.value })}
          placeholder="报关单、发货单等证据文件名"
        />
      </div>

      <div className="form-group">
        <label className="form-label">备注</label>
        <textarea
          className="form-textarea"
          value={form.remark}
          onChange={(e) => setForm({ ...form, remark: e.target.value })}
          placeholder="订单备注信息"
        />
      </div>
    </Modal>
  );
}

export default OrderCreateModal;
