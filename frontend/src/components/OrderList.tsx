import { useEffect, useMemo, useState } from 'react';
import { api, type PrescriptionOrder, STATUS_LABELS, STATUS_COLORS } from '../lib/api';
import { useAuth, useRequireAuth } from './AuthContext';

const STATUS_FILTERS = [
  { key: '', label: '全部' },
  { key: 'pending_assign', label: '待分派' },
  { key: 'transferred', label: '已转办' },
  { key: 'correction_requested', label: '退回补正' },
  { key: 'followed_up', label: '已回访' },
];

export function OrderList() {
  useRequireAuth();
  const { user } = useAuth();
  const [orders, setOrders] = useState<PrescriptionOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<Record<string, number>>({});
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [keyword, setKeyword] = useState('');
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [batchResult, setBatchResult] = useState<any[] | null>(null);

  const fetchData = async () => {
    setLoading(true);
    try {
      const resp = await api.listOrders({ status: statusFilter, keyword, page, page_size: 20 });
      setOrders(resp.list);
      setTotal(resp.total);
      setStats(resp.stats || {});
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [statusFilter, page]);

  const toggleSelect = (id: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selected.size === orders.length) setSelected(new Set());
    else setSelected(new Set(orders.map((o) => o.id)));
  };

  const canBatchAssign = user?.role === 'prescription_auditor';
  const canBatchArchive = user?.role === 'chain_reviewer';

  const doBatch = async (operation: string, label: string) => {
    if (selected.size === 0) {
      alert('请先选择处方订单');
      return;
    }
    if (!confirm(`确定对 ${selected.size} 条订单执行「${label}」？`)) return;
    try {
      const resp = await api.batchOperation({
        order_ids: Array.from(selected),
        operation,
      });
      setBatchResult(resp.results);
      setSelected(new Set());
      fetchData();
      setTimeout(() => setBatchResult(null), 5000);
    } catch (e: any) {
      alert(e.message);
    }
  };

  const totalPages = Math.ceil(total / 20);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* 统计卡片 */}
      <div style={styles.statsRow}>
        <StatCard label="待分派" count={stats.pending_assign || 0} color="#f59e0b" />
        <StatCard label="已转办" count={stats.transferred || 0} color="#3b82f6" />
        <StatCard label="退回补正" count={stats.correction_requested || 0} color="#ef4444" />
        <StatCard label="待复核" count={stats.pending_review || 0} color="#8b5cf6" />
        <StatCard label="已回访" count={stats.followed_up || 0} color="#10b981" />
        <StatCard label="待处理合计" count={stats.total_pending || 0} color="#0f172a" big />
      </div>

      {/* 批量操作结果提示 */}
      {batchResult && (
        <div style={{
          background: '#ecfdf5', border: '1px solid #a7f3d0',
          padding: '12px 16px', borderRadius: 8, fontSize: 13,
        }}>
          批量处理完成：成功 {batchResult.filter(r => r.success).length} 条，
          失败 {batchResult.filter(r => !r.success).length} 条
        </div>
      )}

      {/* 筛选工具栏 */}
      <div style={styles.toolbar}>
        <div style={styles.filterTabs}>
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => { setStatusFilter(f.key); setPage(1); }}
              style={{
                ...styles.filterTab,
                background: statusFilter === f.key ? '#2563eb' : '#fff',
                color: statusFilter === f.key ? '#fff' : '#475569',
                borderColor: statusFilter === f.key ? '#2563eb' : '#e2e8f0',
              }}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div style={styles.toolbarRight}>
          <input
            type="text"
            placeholder="搜索订单号/患者/手机号"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { setPage(1); fetchData(); } }}
            style={styles.searchInput}
          />
          <button onClick={fetchData} style={styles.searchBtn}>搜索</button>
          {canBatchAssign && (
            <button onClick={() => doBatch('batch_assign', '批量分派')} style={styles.primaryBtn}>
              批量分派 ({selected.size})
            </button>
          )}
          {canBatchArchive && (
            <button onClick={() => doBatch('batch_archive', '批量归档')} style={styles.primaryBtn}>
              批量归档 ({selected.size})
            </button>
          )}
          <button onClick={fetchData} style={styles.refreshBtn} title="刷新">🔄</button>
        </div>
      </div>

      {/* 列表 */}
      <div style={styles.card}>
        <div style={{ overflow: 'auto' }}>
          <table style={styles.table}>
            <thead>
              <tr style={styles.thRow}>
                <th style={{ ...styles.th, width: 40 }}>
                  <input
                    type="checkbox"
                    checked={selected.size > 0 && selected.size === orders.length}
                    onChange={toggleSelectAll}
                  />
                </th>
                <th style={styles.th}>订单编号</th>
                <th style={styles.th}>患者</th>
                <th style={styles.th}>门店</th>
                <th style={styles.th}>诊断</th>
                <th style={styles.th}>开具医院</th>
                <th style={styles.th}>金额</th>
                <th style={styles.th}>状态</th>
                <th style={styles.th}>异常标记</th>
                <th style={styles.th}>创建时间</th>
                <th style={styles.th}>操作</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={11} style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>加载中...</td></tr>
              )}
              {!loading && orders.length === 0 && (
                <tr><td colSpan={11} style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>暂无数据</td></tr>
              )}
              {!loading && orders.map((o) => (
                <tr key={o.id} style={styles.tr}>
                  <td style={styles.td}>
                    <input
                      type="checkbox"
                      checked={selected.has(o.id)}
                      onChange={() => toggleSelect(o.id)}
                    />
                  </td>
                  <td style={{ ...styles.td, fontFamily: 'monospace', fontSize: 13 }}>{o.order_no}</td>
                  <td style={styles.td}>
                    <div style={{ fontWeight: 500 }}>{o.patient_name}</div>
                    <div style={{ fontSize: 12, color: '#94a3b8' }}>{o.patient_phone}</div>
                  </td>
                  <td style={styles.td}>{o.store_name}</td>
                  <td style={styles.td}>{o.diagnosis}</td>
                  <td style={styles.td}>{o.prescribing_hospital}</td>
                  <td style={{ ...styles.td, fontWeight: 600, color: '#0f172a' }}>¥{o.total_amount.toFixed(2)}</td>
                  <td style={styles.td}>
                    <span style={{
                      display: 'inline-block',
                      padding: '3px 10px',
                      borderRadius: 12,
                      fontSize: 12,
                      fontWeight: 500,
                      background: STATUS_COLORS[o.status] + '20',
                      color: STATUS_COLORS[o.status],
                    }}>
                      {o.status_label}
                    </span>
                  </td>
                  <td style={styles.td}>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {o.is_missing_evidence ? <Tag color="#ef4444">缺证据</Tag> : null}
                      {o.is_overdue ? <Tag color="#f97316">逾期</Tag> : null}
                      {o.has_status_conflict ? <Tag color="#7c3aed">状态冲突</Tag> : null}
                      {!o.is_missing_evidence && !o.is_overdue && !o.has_status_conflict && (
                        <span style={{ color: '#94a3b8', fontSize: 12 }}>-</span>
                      )}
                    </div>
                  </td>
                  <td style={{ ...styles.td, fontSize: 12, color: '#64748b' }}>
                    {o.created_at?.replace('T', ' ').slice(0, 16)}
                  </td>
                  <td style={styles.td}>
                    <a href={`/orders/${o.id}`} style={styles.linkBtn}>详情</a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 分页 */}
        {totalPages > 1 && (
          <div style={styles.pagination}>
            <button disabled={page === 1} onClick={() => setPage(page - 1)} style={styles.pageBtn}>上一页</button>
            <span style={{ color: '#64748b', fontSize: 13 }}>第 {page} / {totalPages} 页，共 {total} 条</span>
            <button disabled={page === totalPages} onClick={() => setPage(page + 1)} style={styles.pageBtn}>下一页</button>
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ label, count, color, big }: { label: string; count: number; color: string; big?: boolean }) {
  return (
    <div style={{
      ...styles.statCard,
      borderLeft: `4px solid ${color}`,
      minWidth: big ? 160 : 120,
    }}>
      <div style={{ fontSize: 12, color: '#64748b' }}>{label}</div>
      <div style={{ fontSize: big ? 32 : 26, fontWeight: 700, color: '#0f172a' }}>{count}</div>
    </div>
  );
}

function Tag({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span style={{
      display: 'inline-block',
      padding: '2px 8px',
      borderRadius: 4,
      fontSize: 11,
      fontWeight: 500,
      background: color + '15',
      color,
      border: `1px solid ${color}30`,
    }}>
      {children}
    </span>
  );
}

const styles: Record<string, React.CSSProperties> = {
  statsRow: { display: 'flex', gap: 12, flexWrap: 'wrap' },
  statCard: {
    background: '#fff',
    padding: '14px 18px',
    borderRadius: 10,
    boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
  },
  toolbar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    background: '#fff',
    padding: 12,
    borderRadius: 10,
    boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
    flexWrap: 'wrap',
  },
  filterTabs: { display: 'flex', gap: 6, flexWrap: 'wrap' },
  filterTab: {
    padding: '7px 14px',
    borderRadius: 6,
    border: '1px solid #e2e8f0',
    background: '#fff',
    cursor: 'pointer',
    fontSize: 13,
    fontWeight: 500,
  },
  toolbarRight: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' },
  searchInput: {
    padding: '8px 12px',
    borderRadius: 6,
    border: '1px solid #e2e8f0',
    fontSize: 13,
    width: 220,
    outline: 'none',
  },
  searchBtn: {
    padding: '8px 14px',
    borderRadius: 6,
    border: '1px solid #e2e8f0',
    background: '#fff',
    cursor: 'pointer',
    fontSize: 13,
  },
  refreshBtn: {
    padding: '8px 12px',
    borderRadius: 6,
    border: '1px solid #e2e8f0',
    background: '#fff',
    cursor: 'pointer',
    fontSize: 15,
  },
  primaryBtn: {
    padding: '8px 14px',
    borderRadius: 6,
    border: 'none',
    background: '#2563eb',
    color: '#fff',
    cursor: 'pointer',
    fontSize: 13,
    fontWeight: 500,
  },
  card: {
    background: '#fff',
    borderRadius: 10,
    boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
    overflow: 'hidden',
  },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 13 },
  thRow: { background: '#f8fafc' },
  th: {
    padding: '12px 12px',
    textAlign: 'left',
    fontWeight: 600,
    color: '#475569',
    fontSize: 12,
    borderBottom: '1px solid #e2e8f0',
    whiteSpace: 'nowrap',
  },
  tr: { borderBottom: '1px solid #f1f5f9' },
  td: { padding: '12px', color: '#334155', verticalAlign: 'top' },
  linkBtn: {
    color: '#2563eb',
    textDecoration: 'none',
    fontSize: 13,
    fontWeight: 500,
    cursor: 'pointer',
  },
  pagination: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    padding: '14px',
    borderTop: '1px solid #f1f5f9',
  },
  pageBtn: {
    padding: '6px 14px',
    borderRadius: 6,
    border: '1px solid #e2e8f0',
    background: '#fff',
    cursor: 'pointer',
    fontSize: 13,
  },
};
export default OrderList;
