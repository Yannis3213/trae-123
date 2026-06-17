import React, { useState } from 'react';
import { api } from '../lib/api';

type Props = {
  onClose: () => void;
  onSuccess: (order: any) => void;
};

const SAMPLE_STYLES = [
  { style_no: 'FZ-NEW-001', style_name: '新增-冬季羽绒服', fabric_type: '羽绒', price: '¥398.00', qty: 200, tail: 15, reason: '客户取消订单' },
  { style_no: 'FZ-NEW-002', style_name: '新增-女士毛衣', fabric_type: '羊毛', price: '¥188.00', qty: 300, tail: 20, reason: '尾料裁制' },
];

export default function OrderCreateModal({ onClose, onSuccess }: Props) {
  const [orderNo, setOrderNo] = useState('');
  const [styleNo, setStyleNo] = useState('');
  const [styleName, setStyleName] = useState('');
  const [fabricType, setFabricType] = useState('');
  const [totalQty, setTotalQty] = useState(0);
  const [tailQty, setTailQty] = useState(0);
  const [unitPrice, setUnitPrice] = useState('');
  const [tailReason, setTailReason] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [repairPlan, setRepairPlan] = useState('');
  const [processDeadline, setProcessDeadline] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fillSample = (i: number) => {
    const s = SAMPLE_STYLES[i];
    const d = new Date(); d.setDate(d.getDate() + 7);
    setStyleNo(s.style_no); setStyleName(s.style_name);
    setFabricType(s.fabric_type); setUnitPrice(s.price);
    setTotalQty(s.qty); setTailQty(s.tail); setTailReason(s.reason);
    setProcessDeadline(d.toISOString().slice(0, 10));
    setOrderNo(`WH-${d.getFullYear()}-${String(9000 + Math.floor(Math.random() * 999)).padStart(4, '0')}`);
  };

  const submit = async () => {
    setError('');
    if (!orderNo || !styleNo || !styleName || !tailReason || totalQty <= 0 || tailQty <= 0) {
      setError('请填写完整必填项：单号/款号/款名/尾货原因/数量');
      return;
    }
    setLoading(true);
    try {
      const body: any = {
        order_no: orderNo, style_no: styleNo, style_name: styleName,
        fabric_type: fabricType || undefined, total_qty: Number(totalQty),
        tail_qty: Number(tailQty), unit_price: unitPrice || undefined,
        tail_reason: tailReason, evidence_url: evidenceUrl || undefined,
        repair_plan: repairPlan || undefined,
        process_deadline: processDeadline || undefined
      };
      const r = await api('/api/orders', { body });
      alert(`创建成功，单号：${r.order_no}（状态：${r.status}）`);
      onSuccess(r);
    } catch (e: any) {
      setError(e.message || '创建失败');
    } finally { setLoading(false); }
  };

  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">➕ 新增尾货处理单（登记员）</div>
          <button className="btn btn-sm" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          <div className="alert alert-info" style={{ marginTop: 0 }}>
            <b>新增后状态为「待登记」，提交核验时状态变更为「待核验」进入审核主管处理。</b>
          </div>

          <div className="mb-4">
            <div className="text-sm text-muted mb-2">快速填充示例数据（可修改）：</div>
            <div style={{ display: 'flex', gap: 8 }}>
              {SAMPLE_STYLES.map((s, i) => (
                <button key={i} className="btn btn-sm" onClick={() => fillSample(i)}>
                  🧵 {s.style_name}
                </button>
              ))}
            </div>
          </div>

          {error && <div className="alert alert-danger">{error}</div>}

          <div className="form-grid-3">
            <div className="form-item">
              <label className="label"><span className="req">*</span>尾货处理单号</label>
              <input className="input" value={orderNo} onChange={e => setOrderNo(e.target.value)}
                placeholder="WH-YYYY-NNNN" />
            </div>
            <div className="form-item">
              <label className="label"><span className="req">*</span>款号</label>
              <input className="input" value={styleNo} onChange={e => setStyleNo(e.target.value)} />
            </div>
 <div className="form-item">
              <label className="label"><span className="req">*</span>款式名称</label>
              <input className="input" value={styleName} onChange={e => setStyleName(e.target.value)} />
            </div>
            <div className="form-item">
              <label className="label">面料类型</label>
              <input className="input" value={fabricType} onChange={e => setFabricType(e.target.value)} />
            </div>
            <div className="form-item">
              <label className="label"><span className="req">*</span>总数量</label>
              <input className="input" type="number" value={totalQty} onChange={e => setTotalQty(Number(e.target.value))} />
            </div>
            <div className="form-item">
              <label className="label"><span className="req">*</span>尾货数量</label>
              <input className="input" type="number" value={tailQty} onChange={e => setTailQty(Number(e.target.value))} />
            </div>
            <div className="form-item">
              <label className="label">单价</label>
              <input className="input" value={unitPrice} onChange={e => setUnitPrice(e.target.value)} placeholder="¥xxx.00" />
            </div>
            <div className="form-item">
              <label className="label">处理截止日期</label>
              <input className="input" type="date" value={processDeadline} onChange={e => setProcessDeadline(e.target.value)} />
            </div>
            <div className="form-item">
              <label className="label">证据链接</label>
              <input className="input" value={evidenceUrl} onChange={e => setEvidenceUrl(e.target.value)} placeholder="https://..." />
            </div>
            <div className="form-item" style={{ gridColumn: 'span 3' }}>
              <label className="label"><span className="req">*</span>尾货原因</label>
              <textarea className="textarea" value={tailReason} onChange={e => setTailReason(e.target.value)} />
            </div>
            <div className="form-item" style={{ gridColumn: 'span 3' }}>
              <label className="label">补正方案 / 处理计划</label>
              <textarea className="textarea" value={repairPlan} onChange={e => setRepairPlan(e.target.value)} />
            </div>
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn" onClick={onClose} disabled={loading}>取消</button>
          <button className="btn btn-primary" onClick={submit} disabled={loading}>
            {loading ? '保存中...' : '创建尾货处理单（待登记）'}
          </button>
        </div>
      </div>
    </div>
  );
}
