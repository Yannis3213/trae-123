import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { api, ROLE, getAuth, STATUS_COLOR_CLASS, fmtDT, fmtD } from '../lib/api';
import OrderActionModal from './OrderActionModal';
import OrderCreateModal from './OrderCreateModal';

type Order = any;

const BUSINESS_LINES = [
  { key: '', name: '全部', desc: '查看所有尾货处理单（按岗位展示可做动作）' },
  { key: 'register', name: '① 尾货处理单登记', desc: '登记员：创建、补正、发起核验（含缺材料/逾期/退回/并发冲突）' },
  { key: 'audit', name: '② 过程核验', desc: '审核主管：核验、标记异常（缺材料/逾期/冲突）、通过或退回' },
  { key: 'review', name: '③ 复核归档', desc: '复核负责人：复核通过、归档完成或退回补正' },
];

const ABNORMAL_STATUS = ['缺材料', '逾期', '退回', '并发冲突'];

export default function OrderListIsland() {
  const { user } = getAuth();
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [status, setStatus] = useState<string>('');
  const [keyword, setKeyword] = useState('');
  const [line, setLine] = useState<string>('');
  const [items, setItems] = useState<Order[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<any>({ total: 0, by_status: {} });
  const [loading, setLoading] = useState(false);

  const [showCreate, setShowCreate] = useState(false);
  const [actionModal, setActionModal] = useState<{
    order: Order; action: string; title: string; actionType: 'register' | 'audit' | 'review';
  } | null>(null);

  const role = user?.role;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api('/api/orders', { query: { page, page_size: pageSize, status, keyword, business_line: line } });
      setItems(res.items || []);
      setTotal(res.total || 0);
      setStats(res.stats || { total: 0, by_status: {} });
    } catch (e: any) {
      alert(e.message || '加载失败');
    } finally { setLoading(false); }
  }, [page, pageSize, status, keyword, line]);

  useEffect(() => { load(); }, [load]);

  const onOrderChanged = () => load();

  // ============== 按岗位判断可做动作 ==============
  const canDo = (o: Order, kind: 'register_submit' | 'register_edit' |
    'audit_approve' | 'audit_return' | 'audit_missing' | 'audit_overdue' | 'audit_conflict' |
    'review_approve' | 'review_archive' | 'review_return' | 'view') => {
    if (kind === 'view') return true;
    if (role === ROLE.REGISTRAR) {
      if (kind === 'register_submit') return ['待登记', '缺材料', '逾期', '退回', '并发冲突'].includes(o.status);
      if (kind === 'register_edit') return ['待登记', '缺材料', '逾期', '退回', '并发冲突'].includes(o.status);
    }
    if (role === ROLE.AUDITOR) {
      if (kind === 'audit_approve') return ['待核验', '逾期', '缺材料'].includes(o.status);
      if (kind === 'audit_return') return ['待核验'].includes(o.status);
      if (kind === 'audit_missing') return ['待核验'].includes(o.status);
      if (kind === 'audit_overdue') return ['待核验', '缺材料'].includes(o.status);
      if (kind === 'audit_conflict') return ['待核验', '待复核'].includes(o.status);
    }
    if (role === ROLE.REVIEWER) {
      if (kind === 'review_approve') return ['待复核', '复核通过'].includes(o.status);
      if (kind === 'review_archive') return ['复核通过'].includes(o.status);
      if (kind === 'review_return') return ['待复核'].includes(o.status);
    }
    return false;
  };

  const goDetail = (o: Order) => { location.href = `/orders/detail?id=${o.id}`; };

  // 统计卡片
  const statCards = useMemo(() => {
    const s = stats.by_status || {};
    const cards = [
      { label: '全部总数', value: stats.total || 0, color: '#111827' },
      { label: '待登记/草稿', value: s['待登记'] || 0, color: '#6b7280' },
      { label: '待核验', value: s['待核验'] || 0, color: '#2563eb' },
    ];
    if (role === ROLE.REGISTRAR) {
      cards.push({ label: '需补正(缺+逾+退+冲突)', value: (s['缺材料'] || 0) + (s['逾期'] || 0) + (s['退回'] || 0) + (s['并发冲突'] || 0), color: '#dc2626' });
    }
    if (role === ROLE.AUDITOR) {
      cards.push({ label: '核验通过/待复核', value: (s['核验通过'] || 0) + (s['待复核'] || 0), color: '#059669' });
    }
    if (role === ROLE.REVIEWER) {
      cards.push({ label: '已归档', value: s['已归档'] || 0, color: '#059669' });
      cards.push({ label: '待复核/复核通过', value: (s['待复核'] || 0) + (s['复核通过'] || 0), color: '#4338ca' });
    }
    return cards;
  }, [stats, role]);

  return (
    <div>
      {/* 三条业务线 */}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
        {BUSINESS_LINES.map(b => (
          <div key={b.key}
               className={'business-tab' + (line === b.key ? ' active' : '')}
               onClick={() => { setLine(b.key); setPage(1); }}>
            <div className="business-tab-title">{b.name}</div>
            <div className="business-tab-desc">{b.desc}</div>
          </div>
        ))}
      </div>

      {/* 统计卡片 */}
      <div className="stats-row">
        {statCards.map((s, i) => (
          <div key={i} className="stat-card">
            <div className="stat-value" style={{ color: s.color }}>{s.value}</div>
            <div className="stat-label">{s.label}</div>
          </div>
        ))}
      </div>

      {/* 过滤 + 操作 */}
      <div className="card mb-4">
        <div className="card-body">
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div className="form-item" style={{ minWidth: 220 }}>
              <label className="label">按状态</label>
              <select className="select" value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}>
                <option value="">全部状态</option>
                <option value="待登记">待登记</option>
                <option value="待核验">待核验</option>
                <option value="缺材料">缺材料（异常）</option>
                <option value="逾期">逾期（异常）</option>
                <option value="退回">退回（异常）</option>
                <option value="并发冲突">并发冲突（异常）</option>
                <option value="核验通过">核验通过</option>
                <option value="待复核">待复核</option>
                <option value="复核通过">复核通过</option>
                <option value="已归档">已归档</option>
              </select>
            </div>
            <div className="form-item" style={{ flex: 1, minWidth: 260 }}>
              <label className="label">关键词（单号/款号/款名）</label>
              <input className="input" value={keyword} onChange={e => setKeyword(e.target.value)}
                     onKeyDown={e => { if (e.key === 'Enter') { setPage(1); load(); } }}
                     placeholder="输入后按回车搜索" />
            </div>
            <div className="inline-flex" style={{ gap: 8 }}>
              <button className="btn" onClick={() => { setPage(1); load(); }}>🔍 查询</button>
              {role === ROLE.REGISTRAR && (
                <button className="btn btn-primary" onClick={() => setShowCreate(true)}>➕ 新增尾货处理单</button>
              )}
              {role === ROLE.REGISTRAR && (
                <a className="btn btn-warning" href="/batches/">📥 批量导入</a>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 列表 */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">尾货处理单列表（共 {total} 条）</div>
          {loading && <span className="text-sm text-muted">加载中...</span>}
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="table">
            <thead>
              <tr>
                <th style={{ width: 140 }}>尾货处理单号</th>
                <th style={{ width: 90 }}>款号</th>
                <th>款式名称</th>
                <th style={{ width: 80 }}>面料</th>
                <th style={{ width: 70 }}>总数量</th>
                <th style={{ width: 70 }}>尾货数</th>
                <th style={{ width: 90 }}>状态</th>
                <th style={{ width: 100 }}>处理截止</th>
                <th style={{ width: 100 }}>创建</th>
                <th style={{ minWidth: 220 }}>可执行动作</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 && (
                <tr><td colSpan={10} className="empty">{loading ? '加载中...' : '暂无数据'}</td></tr>
              )}
              {items.map(o => {
                const isAbnormal = ABNORMAL_STATUS.includes(o.status);
                return (
                  <tr key={o.id}>
                    <td>
                      <a href="javascript:;" onClick={() => goDetail(o)}
                         style={{ color: '#2563eb', fontWeight: 600 }}>{o.order_no}</a>
                      {isAbnormal && <span className="badge" style={{ marginLeft: 6, background: '#fef2f2', color: '#dc2626', borderColor: '#fecaca' }}>异常</span>}
                    </td>
                    <td>{o.style_no}</td>
                    <td>{o.style_name}</td>
                    <td>{o.fabric_type || '-'}</td>
                    <td>{o.total_qty}</td>
                    <td style={{ color: '#dc2626', fontWeight: 600 }}>{o.tail_qty}</td>
                    <td>
                      <span className={'badge ' + (STATUS_COLOR_CLASS[o.status_color] || 'bg-gray-100 text-gray-700 border-gray-200')}>{o.status}</span>
                    </td>
                    <td>{fmtD(o.process_deadline)}</td>
                    <td className="text-sm text-muted" style={{ whiteSpace: 'nowrap' }}>{fmtDT(o.created_at)}</td>
                    <td>
                      <div className="row-actions">
                        <button className="btn btn-sm" onClick={() => goDetail(o)}>📄 详情</button>
                        {role === ROLE.REGISTRAR && canDo(o, 'register_submit') && (
                          <button className="btn btn-sm btn-primary"
                            onClick={() => setActionModal({ order: o, action: 'register_submit', title: '提交核验 / 发起补正', actionType: 'register' })}>
                            ✅ 发起补正
                          </button>
                        )}
                        {role === ROLE.REGISTRAR && canDo(o, 'register_edit') && (
                          <button className="btn btn-sm"
                            onClick={() => setActionModal({ order: o, action: 'register_edit', title: '补正更新单据', actionType: 'register' })}>
                            ✏️ 补正编辑
                          </button>
                        )}
                        {role === ROLE.AUDITOR && canDo(o, 'audit_approve') && (
                          <button className="btn btn-sm btn-success"
                            onClick={() => setActionModal({ order: o, action: 'audit_approve', title: '主管核验通过-送复核', actionType: 'audit' })}>
                            ✅ 核验通过
                          </button>
                        )}
                        {role === ROLE.AUDITOR && canDo(o, 'audit_return') && (
                          <button className="btn btn-sm btn-danger"
                            onClick={() => setActionModal({ order: o, action: 'audit_return', title: '核验退回补正', actionType: 'audit' })}>
                            ↩️ 退回
                          </button>
                        )}
                        {role === ROLE.AUDITOR && canDo(o, 'audit_missing') && (
                          <button className="btn btn-sm btn-warning"
                            onClick={() => setActionModal({ order: o, action: 'audit_missing', title: '标记缺材料（异常）', actionType: 'audit' })}>
                            ⚠️ 缺材料
                          </button>
                        )}
                        {role === ROLE.AUDITOR && canDo(o, 'audit_overdue') && (
                          <button className="btn btn-sm btn-warning"
                            onClick={() => setActionModal({ order: o, action: 'audit_overdue', title: '标记逾期（异常）', actionType: 'audit' })}>
                            ⏰ 逾期
                          </button>
                        )}
                        {role === ROLE.AUDITOR && canDo(o, 'audit_conflict') && (
                          <button className="btn btn-sm" style={{ background: '#fff1f2', color: '#be123c', borderColor: '#fecdd3' }}
                            onClick={() => setActionModal({ order: o, action: 'audit_conflict', title: '标记并发冲突（异常）', actionType: 'audit' })}>
                            ⚡ 并发冲突
                          </button>
                        )}
                        {role === ROLE.REVIEWER && canDo(o, 'review_approve') && (
                          <button className="btn btn-sm btn-success"
                            onClick={() => setActionModal({ order: o, action: 'review_approve', title: '复核通过', actionType: 'review' })}>
                            ✅ 复核通过
                          </button>
                        )}
                        {role === ROLE.REVIEWER && canDo(o, 'review_archive') && (
                          <button className="btn btn-sm btn-primary"
                            onClick={() => setActionModal({ order: o, action: 'review_archive', title: '归档完成', actionType: 'review' })}>
                            📦 归档
                          </button>
                        )}
                        {role === ROLE.REVIEWER && canDo(o, 'review_return') && (
                          <button className="btn btn-sm btn-danger"
                            onClick={() => setActionModal({ order: o, action: 'review_return', title: '复核退回补正', actionType: 'review' })}>
                            ↩️ 退回
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {total > pageSize && (
          <div style={{ padding: '12px 18px', borderTop: '1px solid #f3f4f6', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button className="btn btn-sm" disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>上一页</button>
            <span className="text-sm" style={{ padding: '3px 10px' }}>第 {page} 页 / 共 {Math.ceil(total / pageSize)} 页</span>
            <button className="btn btn-sm" disabled={page * pageSize >= total} onClick={() => setPage(p => p + 1)}>下一页</button>
          </div>
        )}
      </div>

      {showCreate && (
        <OrderCreateModal
          onClose={() => setShowCreate(false)}
          onSuccess={() => { setShowCreate(false); load(); }}
        />
      )}

      {actionModal && (
        <OrderActionModal
          order={actionModal.order}
          title={actionModal.title}
          action={actionModal.action}
          actionType={actionModal.actionType}
          onClose={() => setActionModal(null)}
          onSuccess={() => { setActionModal(null); load(); }}
        />
      )}
    </div>
  );
}
