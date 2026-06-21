import { useEffect, useState } from 'react';
import { useAuth, authHeaders, statusTagClass, urgencyTagClass, formatTime, Modal } from './utils.tsx';
import type { User } from './utils.tsx';

interface Props {
  id: string;
  onClose: () => void;
}

export default function OrderDetail({ id, onClose }: Props) {
  const { user } = useAuth();
  const [order, setOrder] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [action, setAction] = useState<string>('');
  const [remark, setRemark] = useState('');
  const [target, setTarget] = useState('');
  const [deliveryQty, setDeliveryQty] = useState('');
  const [stockoutQty, setStockoutQty] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const [oR, uR] = await Promise.all([
      fetch(`/api/orders/${id}`, { headers: authHeaders(user) }),
      fetch('/api/users', { headers: authHeaders(user) }),
    ]);
    const [o, u] = await Promise.all([oR.json(), uR.json()]);
    setOrder(o);
    setUsers(u);
    setLoading(false);
  };

  useEffect(() => { load(); }, [user, id]);

  if (loading) return (
    <Modal open title="加载中..." onClose={onClose} width={800}>
      <div className="empty">加载申请详情...</div>
    </Modal>
  );

  if (!order) return null;

  const canAmend = user?.role === 'registrar' && order.created_by === user.id && ['pending_assignment', 'correction_pending'].includes(order.status);
  const canAssign = user?.role === 'reviewer' && order.status === 'pending_assignment';
  const canTransfer = user?.role === 'supervisor' && order.current_handler === user.id && ['pending_assignment', 'transferred', 'handling'].includes(order.status);
  const canApprove = user?.role === 'supervisor' && order.current_handler === user.id && ['pending_assignment', 'transferred', 'handling', 'correction_pending'].includes(order.status);
  const canReject = (user?.role === 'supervisor' && order.current_handler === user.id) || user?.role === 'reviewer';
  const canRevisit = user?.role === 'reviewer' && ['approved', 'handling'].includes(order.status);
  const canArchive = user?.role === 'reviewer' && order.status === 'revisit_completed';

  const doAction = async () => {
    if (!user) return;
    setError('');
    try {
      let url = '';
      let method = 'POST';
      let body: any = { remark };
      if (action === 'assign') {
        if (!target) { setError('请选择处理人'); return; }
        url = `/api/orders/${id}/assign`; body = { remark, handler_id: target };
      } else if (action === 'transfer') {
        if (!target) { setError('请选择转办目标'); return; }
        url = `/api/orders/${id}/transfer`; body = { remark, target_handler_id: target };
      } else if (action === 'approve') {
        url = `/api/orders/${id}/approve`;
      } else if (action === 'reject') {
        url = `/api/orders/${id}/reject`;
      } else if (action === 'revisit') {
        url = `/api/orders/${id}/revisit`;
        body = { remark, delivery_qty: deliveryQty ? parseInt(deliveryQty) : undefined, stockout_qty: stockoutQty ? parseInt(stockoutQty) : undefined };
      } else if (action === 'archive') {
        url = `/api/orders/${id}/archive`;
      } else if (action === 'amend') {
        if (!remark) { setError('请填写补正原因'); return; }
        url = `/api/orders/${id}/amend`; method = 'PUT';
        body = {
          change_reason: remark,
          product_name: order.product_name,
          product_code: order.product_code,
          quantity: order.quantity,
          unit: order.unit,
          urgency: order.urgency,
        };
      }
      const r = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json', ...authHeaders(user) },
        body: JSON.stringify(body),
      });
      const d = await r.json();
      if (!r.ok) {
        setError(d.error + (d.errors ? '：' + d.errors.join('；') : ''));
        return;
      }
      setAction('');
      setRemark('');
      setTarget('');
      setDeliveryQty('');
      setStockoutQty('');
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const supervisors = users.filter((u) => u.role === 'supervisor');

  return (
    <Modal open title={`补货申请详情 · ${order.order_no}`} onClose={onClose} width={880}>
      <div>
        <h3 className="section-title">基础信息</h3>
        <div className="detail-grid">
          <div className="detail-item"><span className="k">单号：</span><span className="v">{order.order_no}</span></div>
          <div className="detail-item"><span className="k">状态：</span><span className={`tag ${statusTagClass(order.status)}`}>{order.status_label}</span></div>
          <div className="detail-item"><span className="k">门店：</span><span className="v">{order.store_name}（{order.store_code}）</span></div>
          <div className="detail-item"><span className="k">登记人：</span><span className="v">{order.creator_name}</span></div>
          <div className="detail-item"><span className="k">产品：</span><span className="v">{order.product_name}</span></div>
          <div className="detail-item"><span className="k">编码：</span><span className="v">{order.product_code}</span></div>
          <div className="detail-item"><span className="k">数量：</span><span className="v">{order.quantity} {order.unit}</span></div>
          <div className="detail-item"><span className="k">紧急度：</span><span className={`tag ${urgencyTagClass(order.urgency)}`}>{order.urgency_label}</span></div>
          <div className="detail-item"><span className="k">当前处理人：</span><span className="v">{order.handler_name ? `${order.handler_name} (${order.handler_role_label})` : '未分派'}</span></div>
          <div className="detail-item"><span className="k">版本：</span><span className="v">v{order.version}</span></div>
          <div className="detail-item"><span className="k">创建时间：</span><span className="v">{formatTime(order.created_at)}</span></div>
          <div className="detail-item"><span className="k">更新时间：</span><span className="v">{formatTime(order.updated_at)}</span></div>
        </div>

        {order.deliveries.length > 0 && (
          <>
            <h3 className="section-title">🚚 配送确认</h3>
            <table>
              <thead><tr><th>时间</th><th>配送数量</th><th>确认人</th><th>备注</th></tr></thead>
              <tbody>
                {order.deliveries.map((d: any) => (
                  <tr key={d.id}>
                    <td>{formatTime(d.confirmed_at)}</td>
                    <td>{d.delivered_qty}</td>
                    <td>{d.confirmer_name}</td>
                    <td>{d.remark}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {order.stockouts.length > 0 && (
          <>
            <h3 className="section-title">📉 缺货跟踪</h3>
            <table>
              <thead><tr><th>门店</th><th>缺失数量</th><th>状态</th><th>备注</th></tr></thead>
              <tbody>
                {order.stockouts.map((s: any) => (
                  <tr key={s.id}>
                    <td>{s.store_name}</td>
                    <td><span className="tag tag-high">{s.missing_qty}</span></td>
                    <td>{s.status === 'tracking' ? '跟踪中' : '已解决'}</td>
                    <td>{s.remark}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        <h3 className="section-title">📜 审计备注（历史追溯）</h3>
        <div className="timeline">
          {order.audits.map((a: any) => (
            <div key={a.id} className="timeline-item">
              <div className="t-title">
                {a.audit_note && <span className="audit-tag">{a.audit_note}</span>}
                {a.from_status_label ? `${a.from_status_label} → ` : ''}{a.to_status_label}
              </div>
              <div className="t-meta">
                {formatTime(a.created_at)} · {a.operator_name}（{a.operator_role_label}）
              </div>
              {a.remark && <div className="t-note">{a.remark}</div>}
            </div>
          ))}
        </div>

        {order.versions.length > 1 && (
          <>
            <h3 className="section-title">🔢 版本变更记录（防止覆盖写入）</h3>
            <table>
              <thead><tr><th>版本</th><th>操作人</th><th>变更原因</th><th>快照</th><th>时间</th></tr></thead>
              <tbody>
                {order.versions.map((v: any) => (
                  <tr key={v.id}>
                    <td>v{v.version}</td>
                    <td>{v.operator_name}</td>
                    <td>{v.change_reason}</td>
                    <td><div className="version-diff">{v.snapshot}</div></td>
                    <td>{formatTime(v.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        <h3 className="section-title">🎯 流程处理</h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          {canAmend && <button className={`btn ${action === 'amend' ? 'btn-primary' : ''}`} onClick={() => setAction('amend')}>✏️ 补正</button>}
          {canAssign && <button className={`btn ${action === 'assign' ? 'btn-primary' : ''}`} onClick={() => setAction('assign')}>📋 分派给主管</button>}
          {canTransfer && <button className={`btn ${action === 'transfer' ? 'btn-primary' : ''}`} onClick={() => setAction('transfer')}>🔀 转办</button>}
          {canApprove && <button className={`btn btn-primary ${action === 'approve' ? '' : ''}`} onClick={() => setAction('approve')}>✅ 办理通过</button>}
          {canReject && <button className={`btn btn-danger ${action === 'reject' ? '' : ''}`} onClick={() => setAction('reject')}>↩️ 退回补正</button>}
          {canRevisit && <button className={`btn ${action === 'revisit' ? 'btn-primary' : ''}`} onClick={() => setAction('revisit')}>📞 回访确认</button>}
          {canArchive && <button className={`btn ${action === 'archive' ? 'btn-primary' : ''}`} onClick={() => setAction('archive')}>📦 归档</button>}
          {!canAmend && !canAssign && !canTransfer && !canApprove && !canReject && !canRevisit && !canArchive && (
            <span style={{ color: '#8c8c8c', fontSize: 13 }}>当前角色在此状态下无操作权限（营运督导、店长仅可查看）</span>
          )}
        </div>

        {action && (
          <div className="card" style={{ background: '#fafcff', border: '1px solid #bae0ff' }}>
            {(action === 'assign' || action === 'transfer') && (
              <div className="form-row">
                <label>{action === 'assign' ? '分派给（补货审核主管）' : '转办给（补货审核主管）'}</label>
                <select className="select" value={target} onChange={(e) => setTarget(e.target.value)}>
                  <option value="">请选择</option>
                  {supervisors.map((u) => (<option key={u.id} value={u.id}>{u.name}</option>))}
                </select>
              </div>
            )}
            {action === 'revisit' && (
              <>
                <div className="form-row">
                  <label>配送数量（可选）</label>
                  <input className="input" type="number" value={deliveryQty} onChange={(e) => setDeliveryQty(e.target.value)} placeholder="确认本次配送数量" />
                </div>
                <div className="form-row">
                  <label>缺货数量（可选）</label>
                  <input className="input" type="number" value={stockoutQty} onChange={(e) => setStockoutQty(e.target.value)} placeholder="仍缺货数量，将写入缺货跟踪" />
                </div>
              </>
            )}
            <div className="form-row">
              <label>{action === 'amend' ? '补正原因（必填）' : action === 'reject' ? '退回原因（建议填写）' : '处理备注'}</label>
              <textarea className="textarea" value={remark} onChange={(e) => setRemark(e.target.value)} placeholder="请填写处理备注，将写入审计备注追溯" />
            </div>
            {error && <div className="error-box">{error}</div>}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button className="btn" onClick={() => { setAction(''); setError(''); }}>取消</button>
              <button className="btn btn-primary" onClick={doAction}>确认提交</button>
            </div>
          </div>
        )}

        <div className="modal-actions">
          <button className="btn" onClick={onClose}>关闭</button>
        </div>
      </div>
    </Modal>
  );
}
