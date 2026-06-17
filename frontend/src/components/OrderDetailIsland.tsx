import React, { useEffect, useState } from 'react';
import { api, ROLE, getAuth, STATUS_COLOR_CLASS, fmtDT, fmtD } from '../lib/api';
import OrderActionModal from './OrderActionModal';

type Props = { orderId: number };

const ABNORMAL = ['缺材料', '逾期', '退回', '并发冲突'];

export default function OrderDetailIsland({ orderId }: Props) {
  const { user } = getAuth();
  const role = user?.role;
  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'info' | 'evidence' | 'audit'>('info');

  const [actionModal, setActionModal] = useState<any>(null);

  const load = async () => {
    setLoading(true); setError('');
    try {
      const r = await api(`/api/orders/${orderId}`);
      setOrder(r);
    } catch (e: any) { setError(e.message || '加载失败'); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [orderId]);

  const canDo = (kind: string) => {
    if (!order) return false;
    const s = order.status;
    if (role === ROLE.REGISTRAR) {
      if (kind === 'submit') return ['待登记', '缺材料', '逾期', '退回', '并发冲突'].includes(s);
      if (kind === 'edit') return ['待登记', '缺材料', '逾期', '退回', '并发冲突'].includes(s);
    }
    if (role === ROLE.AUDITOR) {
      if (kind === 'approve') return ['待核验', '逾期', '缺材料'].includes(s);
      if (kind === 'return') return ['待核验'].includes(s);
      if (kind === 'missing') return ['待核验'].includes(s);
      if (kind === 'overdue') return ['待核验', '缺材料'].includes(s);
      if (kind === 'conflict') return ['待核验', '待复核'].includes(s);
    }
    if (role === ROLE.REVIEWER) {
      if (kind === 'approve') return ['待复核', '复核通过'].includes(s);
      if (kind === 'archive') return ['复核通过'].includes(s);
      if (kind === 'return') return ['待复核'].includes(s);
    }
    return false;
  };

  if (loading) return <div className="card"><div className="card-body empty">加载中...</div></div>;
  if (error) return <div className="card"><div className="card-body alert alert-danger" style={{ margin: 0 }}>{error} <button className="btn btn-sm mt-2" onClick={load}>重试</button></div></div>;
  if (!order) return <div className="card"><div className="card-body empty">单据不存在</div></div>;

  const isAbnormal = ABNORMAL.includes(order.status);

  return (
    <div>
      {/* 顶部操作区 */}
      <div style={{ marginBottom: 14 }}>
        <a href="/orders/" className="btn btn-sm">← 返回列表</a>
      </div>
      <div className="card mb-4">
        <div className="card-header">
          <div>
            <div className="card-title" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <span>尾货处理单：<b style={{ color: '#1d4ed8' }}>{order.order_no}</b></span>
              <span className={'badge ' + (STATUS_COLOR_CLASS[order.status_color] || 'bg-gray-100')}>{order.status}</span>
              {isAbnormal && <span className="badge" style={{ background: '#fef2f2', color: '#dc2626', borderColor: '#fecaca' }}>⚠️ 异常</span>}
              <span className="text-sm text-muted" style={{ fontWeight: 400 }}>版本 v{order.version}</span>
            </div>
            <div className="text-sm text-muted mt-2">
              款号 {order.style_no} · {order.style_name} · 面料：{order.fabric_type || '-'}
            </div>
          </div>
          <div className="row-actions">
            {role === ROLE.REGISTRAR && canDo('edit') && (
              <button className="btn" onClick={() => setActionModal({ order, action: 'register_edit', title: '补正更新单据', actionType: 'register' })}>
                ✏️ 补正编辑
              </button>
            )}
            {role === ROLE.REGISTRAR && canDo('submit') && (
              <button className="btn btn-primary" onClick={() => setActionModal({ order, action: 'register_submit', title: '提交核验 / 发起补正', actionType: 'register' })}>
                ✅ 发起补正 / 提交核验
              </button>
            )}
            {role === ROLE.AUDITOR && canDo('approve') && (
              <button className="btn btn-success" onClick={() => setActionModal({ order, action: 'audit_approve', title: '主管核验通过-送复核', actionType: 'audit' })}>
                ✅ 核验通过
              </button>
            )}
            {role === ROLE.AUDITOR && canDo('return') && (
              <button className="btn btn-danger" onClick={() => setActionModal({ order, action: 'audit_return', title: '核验退回补正', actionType: 'audit' })}>
                ↩️ 退回
              </button>
            )}
            {role === ROLE.AUDITOR && canDo('missing') && (
              <button className="btn btn-warning" onClick={() => setActionModal({ order, action: 'audit_missing', title: '标记缺材料（异常）', actionType: 'audit' })}>
                ⚠️ 缺材料
              </button>
            )}
            {role === ROLE.AUDITOR && canDo('overdue') && (
              <button className="btn btn-warning" onClick={() => setActionModal({ order, action: 'audit_overdue', title: '标记逾期（异常）', actionType: 'audit' })}>
                ⏰ 逾期
              </button>
            )}
            {role === ROLE.AUDITOR && canDo('conflict') && (
              <button className="btn" style={{ background: '#fff1f2', color: '#be123c', borderColor: '#fecdd3' }}
                onClick={() => setActionModal({ order, action: 'audit_conflict', title: '标记并发冲突（异常）', actionType: 'audit' })}>
                ⚡ 并发冲突
              </button>
            )}
            {role === ROLE.REVIEWER && canDo('approve') && (
              <button className="btn btn-success" onClick={() => setActionModal({ order, action: 'review_approve', title: '复核通过', actionType: 'review' })}>
                ✅ 复核通过
              </button>
            )}
            {role === ROLE.REVIEWER && canDo('archive') && (
              <button className="btn btn-primary" onClick={() => setActionModal({ order, action: 'review_archive', title: '归档完成', actionType: 'review' })}>
                📦 归档
              </button>
            )}
            {role === ROLE.REVIEWER && canDo('return') && (
              <button className="btn btn-danger" onClick={() => setActionModal({ order, action: 'review_return', title: '复核退回补正', actionType: 'review' })}>
                ↩️ 退回
              </button>
            )}
          </div>
        </div>

        {isAbnormal && order.abnormal_reason && (
          <div className="alert alert-danger" style={{ margin: '0 18px 14px' }}>
            <b>⚠️ 异常原因（复盘线索）：</b>{order.abnormal_reason}
          </div>
        )}
        {order.repair_plan && (
          <div className="alert alert-warning" style={{ margin: isAbnormal ? '-4px 18px 14px' : '0 18px 14px' }}>
            <b>📝 补正方案：</b>{order.repair_plan}
          </div>
        )}

        {/* Tabs */}
        <div style={{ padding: '0 18px' }}>
          <div className="tab-row">
            <div className={'tab' + (tab === 'info' ? ' active' : '')} onClick={() => setTab('info')}>📋 基本信息</div>
            <div className={'tab' + (tab === 'evidence' ? ' active' : '')} onClick={() => setTab('evidence')}>📷 证据材料</div>
            <div className={'tab' + (tab === 'audit' ? ' active' : '')} onClick={() => setTab('audit')}>
              🕒 审计轨迹 <span className="text-muted" style={{ fontSize: 12 }}>({order.audit_trails?.length || 0})</span>
            </div>
          </div>
        </div>

        <div className="card-body" style={{ paddingTop: 0 }}>
          {tab === 'info' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
              <div>
                <h5 className="section-title">尾货信息</h5>
                <dl className="detail-grid">
                  <dt>尾货处理单号</dt><dd><b>{order.order_no}</b></dd>
                  <dt>款号</dt><dd>{order.style_no}</dd>
                  <dt>款式名称</dt><dd>{order.style_name}</dd>
                  <dt>面料类型</dt><dd>{order.fabric_type || '-'}</dd>
                  <dt>总数量</dt><dd>{order.total_qty}</dd>
                  <dt>尾货数量</dt><dd style={{ color: '#dc2626', fontWeight: 600 }}>{order.tail_qty}</dd>
                  <dt>单价</dt><dd>{order.unit_price || '-'}</dd>
                </dl>
              </div>
              <div>
                <h5 className="section-title">流程信息</h5>
                <dl className="detail-grid">
                  <dt>当前状态</dt><dd><span className={'badge ' + (STATUS_COLOR_CLASS[order.status_color] || 'bg-gray-100')}>{order.status}</span></dd>
                  <dt>处理截止日期</dt><dd>{fmtD(order.process_deadline)}</dd>
                  <dt>创建人</dt><dd>{order.created_by_name || '-'}</dd>
                  <dt>创建时间</dt><dd>{fmtDT(order.created_at)}</dd>
                  <dt>登记提交时间</dt><dd>{fmtDT(order.registered_at)}</dd>
                  <dt>主管核验时间</dt><dd>{fmtDT(order.audited_at)}</dd>
                  <dt>复核负责人时间</dt><dd>{fmtDT(order.reviewed_at)}</dd>
                  <dt>归档时间</dt><dd>{fmtDT(order.archived_at)}</dd>
                </dl>
              </div>
              <div style={{ gridColumn: 'span 2' }}>
                <h5 className="section-title">尾货原因</h5>
                <p style={{ background: '#f9fafb', padding: 12, borderRadius: 6, color: '#111827', whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>
                  {order.tail_reason}
                </p>
              </div>
            </div>
          )}

          {tab === 'evidence' && (
            <div>
              <h5 className="section-title">证据材料</h5>
              {order.evidence_url ? (
                <div>
                  <a href={order.evidence_url} target="_blank" rel="noreferrer">
                    <img src={order.evidence_url} alt="证据"
                      className="evidence-img"
                      onError={e => (e.currentTarget.src = 'https://via.placeholder.com/300x200?text=证据材料')}
                      style={{ maxWidth: 480, width: '100%', maxHeight: 320, objectFit: 'contain' }} />
                  </a>
                  <div className="text-sm text-muted mt-2">
                    证据链接：<a href={order.evidence_url} target="_blank" rel="noreferrer" style={{ color: '#2563eb' }}>{order.evidence_url}</a>
                  </div>
                </div>
              ) : (
                <div className="empty">暂无证据材料，请由登记员补正上传链接</div>
              )}
            </div>
          )}

          {tab === 'audit' && (
            <div>
              <h5 className="section-title">审计轨迹（按时间倒序）</h5>
              <div className="timeline">
                {(!order.audit_trails || order.audit_trails.length === 0) && <div className="empty" style={{ padding: 20 }}>暂无记录</div>}
                {(order.audit_trails || []).map((t: any, i: number) => (
                  <div key={t.id} className="timeline-item">
                    <div className="timeline-title">
                      <span>
                        {i === 0 && <span className="badge" style={{ background: '#eff6ff', color: '#1d4ed8', borderColor: '#bfdbfe', marginRight: 6 }}>最新</span>}
                        {t.action}
                      </span>
                      <span className="text-sm text-muted">{fmtDT(t.created_at)}</span>
                    </div>
                    <div className="timeline-meta">
                      操作人：<b>{t.user_name}</b> · {t.user_role || '-'}
                    </div>
                    <div className="timeline-meta" style={{ marginTop: 0 }}>
                      {t.old_status && t.new_status ? (
                        <span>状态变更：<span className="badge bg-gray-100">{t.old_status}</span>
                          &nbsp;→&nbsp;
                          <span className="badge" style={{ background: '#eff6ff', color: '#1d4ed8', borderColor: '#bfdbfe' }}>{t.new_status}</span></span>
                      ) : <span className="text-muted">状态未变更</span>}
                    </div>
                    {t.remark && <div className="timeline-body">💬 {t.remark}</div>}
                    {t.evidence_url && (
                      <div className="timeline-body text-sm" style={{ marginTop: 4 }}>
                        📷 证据：<a href={t.evidence_url} target="_blank" rel="noreferrer" style={{ color: '#2563eb' }}>查看材料</a>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {actionModal && (
        <OrderActionModal
          order={actionModal.order}
          title={actionModal.title}
          action={actionModal.action}
          actionType={actionModal.actionType}
          onClose={() => setActionModal(null)}
          onSuccess={(r) => { setActionModal(null); if (r) setOrder(r); setTimeout(load, 100); }}
        />
      )}
    </div>
  );
}
