import React, { useState } from 'react';
import { api, fmtDT, fmtD } from '../lib/api';

type Props = {
  order: any;
  title: string;
  action: string; // register_submit, register_edit, audit_*, review_*
  actionType: 'register' | 'audit' | 'review';
  onClose: () => void;
  onSuccess: (updated?: any) => void;
};

export default function OrderActionModal({ order, title, action, actionType, onClose, onSuccess }: Props) {
  const [remark, setRemark] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState(order.evidence_url || '');
  const [abnormalReason, setAbnormalReason] = useState(
    action === 'audit_return' || action === 'review_return'
      ? order.abnormal_reason || ''
      : ''
  );
  const [repairPlan, setRepairPlan] = useState(order.repair_plan || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // register_edit 允许修改基础字段
  const [styleName, setStyleName] = useState(order.style_name);
  const [tailReason, setTailReason] = useState(order.tail_reason);
  const [tailQty, setTailQty] = useState(order.tail_qty);
  const [processDeadline, setProcessDeadline] = useState(
    order.process_deadline ? new Date(order.process_deadline).toISOString().slice(0, 10) : ''
  );

  const needAbnormalReason = ['audit_return', 'review_return', 'audit_missing', 'audit_overdue', 'audit_conflict'].includes(action);
  const needRepairPlan = ['register_submit', 'register_edit'].includes(action);

  const submit = async () => {
    setError('');
    setLoading(true);
    try {
      let result;
      const basePayload = {
        remark, evidence_url: evidenceUrl || undefined,
        abnormal_reason: abnormalReason || undefined,
        repair_plan: repairPlan || undefined,
        version: order.version
      };
      if (action === 'register_submit') {
        result = await api(`/api/orders/${order.id}/submit-audit`, { body: basePayload });
      } else if (action === 'register_edit') {
        const payload: any = { ...basePayload, version: order.version };
        if (styleName !== order.style_name) payload.style_name = styleName;
        if (tailReason !== order.tail_reason) payload.tail_reason = tailReason;
        if (Number(tailQty) !== order.tail_qty) payload.tail_qty = Number(tailQty);
        if (processDeadline !== (order.process_deadline ? new Date(order.process_deadline).toISOString().slice(0, 10) : '')) {
          payload.process_deadline = processDeadline || null;
        }
        payload.evidence_url = evidenceUrl || undefined;
        payload.repair_plan = repairPlan || undefined;
        result = await api(`/api/orders/${order.id}`, { method: 'PUT', body: payload });
      } else if (action.startsWith('audit_')) {
        const a = action.replace('audit_', '');
        result = await api(`/api/orders/${order.id}/audit/${a}`, { body: basePayload });
      } else if (action.startsWith('review_')) {
        const a = action.replace('review_', '');
        result = await api(`/api/orders/${order.id}/review/${a}`, { body: basePayload });
      }
      alert(`操作成功：状态更新为「${result?.status || '成功'}」`);
      onSuccess(result);
    } catch (e: any) {
      setError(e.message || '操作失败');
    } finally { setLoading(false); }
  };

  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">{title}</div>
          <button className="btn btn-sm" onClick={onClose}>✕ 关闭</button>
        </div>
        <div className="modal-body">
          <div className="alert alert-info">
            <div>
              <b>尾货处理单号：</b>{order.order_no} &nbsp;|&nbsp;
              <b>当前状态：</b>{order.status} &nbsp;|&nbsp;
              <b>款式：</b>{order.style_name}（{order.style_no}）
            </div>
            <div className="mt-2 text-sm">
              尾货数量：<b>{order.tail_qty}</b> / 总数量：{order.total_qty} &nbsp; 版本：v{order.version}
            </div>
            {order.abnormal_reason && (
              <div className="mt-2 text-sm" style={{ color: '#991b1b' }}>
                <b>现有异常原因：</b>{order.abnormal_reason}
              </div>
            )}
          </div>

          {error && <div className="alert alert-danger">{error}</div>}

          {action === 'register_edit' && (
            <div>
              <h5 className="section-title">基础字段补正</h5>
              <div className="form-grid mb-4">
                <div className="form-item">
                  <label className="label">款式名称</label>
                  <input className="input" value={styleName} onChange={e => setStyleName(e.target.value)} />
                </div>
                <div className="form-item">
                  <label className="label">尾货数量</label>
                  <input className="input" type="number" value={tailQty} onChange={e => setTailQty(e.target.value)} />
                </div>
                <div className="form-item" style={{ gridColumn: 'span 2' }}>
                  <label className="label">处理截止日期</label>
                  <input className="input" type="date" value={processDeadline} onChange={e => setProcessDeadline(e.target.value)} />
                </div>
                <div className="form-item" style={{ gridColumn: 'span 2' }}>
                  <label className="label">尾货原因</label>
                  <textarea className="textarea" value={tailReason} onChange={e => setTailReason(e.target.value)} />
                </div>
              </div>
            </div>
          )}

          <h5 className="section-title">操作信息</h5>
          <div className="form-grid">
            {needAbnormalReason && (
              <div className="form-item" style={{ gridColumn: 'span 2' }}>
                <label className="label"><span className="req">*</span>异常原因说明</label>
                <textarea className="textarea" value={abnormalReason}
                  onChange={e => setAbnormalReason(e.target.value)}
                  placeholder={`请填写${action === 'audit_missing' ? '缺材料' : action === 'audit_overdue' ? '逾期' : action === 'audit_conflict' ? '并发冲突' : '退回'}的具体原因`} />
              </div>
            )}
            {needRepairPlan && (
              <div className="form-item" style={{ gridColumn: 'span 2' }}>
                <label className="label">补正方案 / 修复计划</label>
                <textarea className="textarea" value={repairPlan}
                  onChange={e => setRepairPlan(e.target.value)}
                  placeholder="请描述本次补正的修复计划或处理方案" />
              </div>
            )}
            <div className="form-item">
              <label className="label">证据材料链接（可选）</label>
              <input className="input" value={evidenceUrl} onChange={e => setEvidenceUrl(e.target.value)}
                placeholder="https://..." />
            </div>
            <div className="form-item">
              <label className="label">处理备注（可选）</label>
              <input className="input" value={remark} onChange={e => setRemark(e.target.value)}
                placeholder="给后续处理人的说明" />
            </div>
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn" onClick={onClose} disabled={loading}>取消</button>
          <button className={'btn ' + (actionType === 'register' ? 'btn-primary' :
            actionType === 'audit' ? (action === 'audit_approve' ? 'btn-success' : 'btn-warning') :
            (action === 'review_archive' ? 'btn-primary' : action === 'review_approve' ? 'btn-success' : 'btn-danger'))}
            onClick={submit} disabled={loading}>
            {loading ? '处理中...' : '确认提交'}
          </button>
        </div>
      </div>
    </div>
  );
}
