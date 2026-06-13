'use client';

import { useState } from 'react';
import { createDeviationOrder } from '@/lib/api';

interface CreateOrderModalProps {
  onClose: () => void;
  onSuccess: () => void;
}

export default function CreateOrderModal({ onClose, onSuccess }: CreateOrderModalProps) {
  const [formData, setFormData] = useState({
    customer_name: '',
    electricity_account: '',
    deviation_amount: '',
    deviation_rate: '',
    warning_level: '中',
    warning_date: new Date().toISOString().split('T')[0],
    import_batch_no: '',
    import_source: '批量导入',
    ledger_ref: '',
    difference_detail: '',
  });
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (field: string, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async () => {
    if (!formData.customer_name || !formData.electricity_account || !formData.deviation_amount || !formData.deviation_rate) {
      alert('请填写必填项：客户名称、用电户号、偏差电量、偏差率');
      return;
    }

    setSubmitting(true);
    try {
      await createDeviationOrder({
        ...formData,
        deviation_amount: Number(formData.deviation_amount),
        deviation_rate: Number(formData.deviation_rate),
      });
      alert('创建成功');
      onSuccess();
    } catch (e: any) {
      alert(e.message || '创建失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="modal-content" style={{ width: 600 }}>
        <div className="modal-header">
          <h3 style={{ margin: 0 }}>新建偏差处理单</h3>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>
        <div className="modal-body" style={{ maxHeight: '60vh', overflowY: 'auto' }}>
          <div className="form-item">
            <label className="form-label">客户名称 <span style={{ color: 'red' }}>*</span></label>
            <input
              className="form-input"
              value={formData.customer_name}
              onChange={(e) => handleChange('customer_name', e.target.value)}
              placeholder="请输入客户名称"
            />
          </div>

          <div className="form-item">
            <label className="form-label">用电户号 <span style={{ color: 'red' }}>*</span></label>
            <input
              className="form-input"
              value={formData.electricity_account}
              onChange={(e) => handleChange('electricity_account', e.target.value)}
              placeholder="请输入用电户号"
            />
          </div>

          <div style={{ display: 'flex', gap: 16 }}>
            <div className="form-item" style={{ flex: 1 }}>
              <label className="form-label">偏差电量(度) <span style={{ color: 'red' }}>*</span></label>
              <input
                type="number"
                className="form-input"
                value={formData.deviation_amount}
                onChange={(e) => handleChange('deviation_amount', e.target.value)}
                placeholder="请输入偏差电量"
              />
            </div>
            <div className="form-item" style={{ flex: 1 }}>
              <label className="form-label">偏差率(%) <span style={{ color: 'red' }}>*</span></label>
              <input
                type="number"
                step="0.1"
                className="form-input"
                value={formData.deviation_rate}
                onChange={(e) => handleChange('deviation_rate', e.target.value)}
                placeholder="请输入偏差率"
              />
            </div>
          </div>

          <div style={{ display: 'flex', gap: 16 }}>
            <div className="form-item" style={{ flex: 1 }}>
              <label className="form-label">预警等级</label>
              <select
                className="form-select"
                value={formData.warning_level}
                onChange={(e) => handleChange('warning_level', e.target.value)}
              >
                <option value="高">高</option>
                <option value="中">中</option>
                <option value="低">低</option>
              </select>
            </div>
            <div className="form-item" style={{ flex: 1 }}>
              <label className="form-label">预警日期</label>
              <input
                type="date"
                className="form-input"
                value={formData.warning_date}
                onChange={(e) => handleChange('warning_date', e.target.value)}
              />
            </div>
          </div>

          <div style={{ borderTop: '1px solid #eee', paddingTop: 16, marginTop: 8 }}>
            <div style={{ fontSize: 14, color: '#666', marginBottom: 12 }}>
              导入溯源信息（可选）
            </div>
            <div className="form-item">
              <label className="form-label">导入批次号</label>
              <input
                className="form-input"
                value={formData.import_batch_no}
                onChange={(e) => handleChange('import_batch_no', e.target.value)}
                placeholder="如：BATCH20260601-001"
              />
            </div>
            <div style={{ display: 'flex', gap: 16 }}>
              <div className="form-item" style={{ flex: 1 }}>
                <label className="form-label">导入来源</label>
                <select
                  className="form-select"
                  value={formData.import_source}
                  onChange={(e) => handleChange('import_source', e.target.value)}
                >
                  <option value="批量导入">批量导入</option>
                  <option value="手工录入">手工录入</option>
                  <option value="覆盖请求">覆盖请求</option>
                </select>
              </div>
              <div className="form-item" style={{ flex: 1 }}>
                <label className="form-label">离线台账编号</label>
                <input
                  className="form-input"
                  value={formData.ledger_ref}
                  onChange={(e) => handleChange('ledger_ref', e.target.value)}
                  placeholder="如：LEDGER-2026-06-001"
                />
              </div>
            </div>
            <div className="form-item">
              <label className="form-label">差异说明</label>
              <textarea
                className="form-textarea"
                value={formData.difference_detail}
                onChange={(e) => handleChange('difference_detail', e.target.value)}
                placeholder="请输入与离线台账的差异说明"
                rows={3}
              />
            </div>
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn btn-default" onClick={onClose} disabled={submitting}>
            取消
          </button>
          <button className="btn btn-primary" onClick={handleSubmit} disabled={submitting}>
            {submitting ? '提交中...' : '创建'}
          </button>
        </div>
      </div>
    </div>
  );
}
