import { h } from 'preact';
import { useState, useEffect, useCallback } from 'preact/hooks';
import { vouchers as voucherApi } from '../api';
import ServiceVoucherDetail from './ServiceVoucherDetail';
import BatchImport from './BatchImport';

const STATUS_TABS = [
  { key: '', label: '全部' },
  { key: '待确认', label: '待确认' },
  { key: '异常', label: '异常' },
  { key: '已补正', label: '已补正' },
  { key: '已办理', label: '已办理' },
  { key: '已复核', label: '已复核' },
  { key: '已退回', label: '已退回' },
];

const STATUS_COLORS = {
  '待确认': '#3182ce',
  '异常': '#e53e3e',
  '已补正': '#dd6b20',
  '已办理': '#38a169',
  '已复核': '#805ad5',
  '已退回': '#a0aec0',
};

const styles = {
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  title: { fontSize: 16, fontWeight: 600, color: '#1a365d' },
  btnGroup: { display: 'flex', gap: 10 },
  btn: {
    padding: '8px 20px', fontSize: 13, fontWeight: 600, color: '#fff',
    background: '#1a365d', border: 'none', borderRadius: 6, cursor: 'pointer',
  },
  filterTabs: {
    display: 'flex', gap: 4, marginBottom: 16, background: '#fff',
    borderRadius: 8, padding: 4, boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
  },
  filterTab: (active) => ({
    padding: '7px 16px', fontSize: 13, fontWeight: active ? 600 : 400,
    color: active ? '#1a365d' : '#718096', background: active ? '#edf2f7' : 'transparent',
    border: 'none', borderRadius: 6, cursor: 'pointer', transition: 'all 0.2s',
  }),
  table: {
    width: '100%', borderCollapse: 'collapse', background: '#fff',
    borderRadius: 8, overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
  },
  th: {
    padding: '10px 14px', fontSize: 12, fontWeight: 600, color: '#718096',
    textAlign: 'left', background: '#f7fafc', borderBottom: '2px solid #e2e8f0',
  },
  td: { padding: '10px 14px', fontSize: 13, color: '#4a5568', borderBottom: '1px solid #f0f0f0' },
  tr: { cursor: 'pointer', transition: 'background 0.15s' },
  badge: (color) => ({
    display: 'inline-block', fontSize: 12, padding: '2px 10px',
    borderRadius: 12, background: color + '20', color, fontWeight: 600,
  }),
  actionBtn: (bg) => ({
    padding: '4px 12px', fontSize: 12, color: '#fff', background: bg,
    border: 'none', borderRadius: 4, cursor: 'pointer', marginRight: 4,
  }),
  empty: { textAlign: 'center', color: '#a0aec0', padding: 40 },
  pager: {
    display: 'flex', justifyContent: 'center', alignItems: 'center',
    gap: 12, marginTop: 16, fontSize: 13, color: '#718096',
  },
  pageBtn: (disabled) => ({
    padding: '6px 14px', fontSize: 12,
    background: disabled ? '#edf2f7' : '#1a365d',
    color: disabled ? '#a0aec0' : '#fff',
    border: 'none', borderRadius: 4, cursor: disabled ? 'default' : 'pointer',
  }),
  filterNotice: { fontSize: 13, color: '#3182ce', marginBottom: 8, cursor: 'pointer' },
  toast: {
    position: 'fixed', top: 20, right: 20, padding: '12px 24px',
    borderRadius: 8, fontSize: 13, fontWeight: 600, zIndex: 3000,
    boxShadow: '0 4px 12px rgba(0,0,0,0.15)', maxWidth: 400,
  },
  toastError: { background: '#fed7d7', color: '#c53030' },
  toastSuccess: { background: '#c6f6d5', color: '#276749' },
};

function maskIdNumber(id) {
  if (!id) return '-';
  if (id.length <= 6) return id;
  return id.slice(0, 3) + '****' + id.slice(-4);
}

export default function ServiceVoucherList({ currentUser, statusFilter, onClearFilter, onRefreshStats }) {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState(statusFilter || '');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [selectedId, setSelectedId] = useState(null);
  const [showBatchImport, setShowBatchImport] = useState(false);
  const [toast, setToast] = useState(null);
  const [detailRefreshKey, setDetailRefreshKey] = useState(0);
  const [batchRefreshKey, setBatchRefreshKey] = useState(0);
  const pageSize = 20;

  const isZhuanGan = currentUser?.role === '社区专干';
  const isKeYuan = currentUser?.role === '街道科员';
  const isLingDao = currentUser?.role === '分管领导';

  useEffect(() => {
    if (statusFilter !== undefined) setFilterStatus(statusFilter);
  }, [statusFilter]);

  const isFilterArray = Array.isArray(filterStatus) && filterStatus.length > 0;
  const filterLabel = isFilterArray ? filterStatus.join('、') : (filterStatus || '');

  const showToast = (message, type) => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (filterStatus && (Array.isArray(filterStatus) ? filterStatus.length > 0 : filterStatus !== '')) {
        params.status = filterStatus;
      }
      const data = await voucherApi.list(params);
      const vouchers = data.vouchers || data.items || data || [];
      setList(vouchers);
      setTotal(data.total || vouchers.length);
    } catch {} finally {
      setLoading(false);
    }
  }, [filterStatus]);

  useEffect(() => { loadList(); }, [loadList]);

  const handleFilterChange = (status) => {
    setFilterStatus(status);
    setPage(1);
  };

  const syncAll = () => {
    loadList();
    onRefreshStats && onRefreshStats();
    setDetailRefreshKey((k) => k + 1);
    setBatchRefreshKey((k) => k + 1);
  };

  const handleProcess = async (id) => {
    try {
      await voucherApi.process(id, { processed_by: currentUser.id, remark: '' });
      showToast('办理成功', 'success');
      syncAll();
    } catch (err) {
      showToast(err.message || '办理失败', 'error');
    }
  };

  const handleMarkException = async (id) => {
    const reason = prompt('请输入异常原因：');
    if (!reason) return;
    try {
      await voucherApi.process(id, { processed_by: currentUser.id, exception_reason: reason, remark: '标记异常' });
      showToast('已标记异常', 'success');
      syncAll();
    } catch (err) {
      showToast(err.message || '操作失败', 'error');
    }
  };

  const handleReview = async (id, approved) => {
    const remark = prompt(approved ? '复核备注：' : '退回原因：');
    if (remark === null) return;
    try {
      await voucherApi.review(id, { reviewed_by: currentUser.id, approved, remark });
      showToast(approved ? '复核通过' : '已退回', 'success');
      syncAll();
    } catch (err) {
      showToast(err.message || '操作失败', 'error');
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const paged = list.slice((page - 1) * pageSize, page * pageSize);

  if (loading) return <div style={styles.empty}>加载中...</div>;

  return (
    <div>
      {toast && (
        <div style={{ ...styles.toast, ...(toast.type === 'error' ? styles.toastError : styles.toastSuccess) }}>
          {toast.message}
        </div>
      )}

      <div style={styles.header}>
        <div style={styles.title}>志愿服务单登记</div>
        <div style={styles.btnGroup}>
          {isZhuanGan && (
            <button style={styles.btn} onClick={() => setShowBatchImport(true)}>批量导入</button>
          )}
        </div>
      </div>

      <div style={styles.filterTabs}>
        {STATUS_TABS.map((tab) => {
          const active = Array.isArray(filterStatus)
            ? (tab.key === '' ? !filterStatus.length : filterStatus.includes(tab.key))
            : filterStatus === tab.key;
          return (
            <button key={tab.key} style={styles.filterTab(active)} onClick={() => handleFilterChange(tab.key)}>
              {tab.label}
            </button>
          );
        })}
      </div>

      {filterLabel && (
        <div style={styles.filterNotice} onClick={onClearFilter}>
          当前筛选：{filterLabel} × 点击清除
        </div>
      )}

      <table style={styles.table}>
        <thead>
          <tr>
            <th style={styles.th}>志愿者姓名</th>
            <th style={styles.th}>身份证号</th>
            <th style={styles.th}>服务时长</th>
            <th style={styles.th}>服务日期</th>
            <th style={styles.th}>状态</th>
            <th style={styles.th}>异常原因</th>
            <th style={styles.th}>活动</th>
            <th style={styles.th}>操作</th>
          </tr>
        </thead>
        <tbody>
          {paged.length === 0 && (
            <tr><td colSpan={8} style={styles.empty}>暂无数据</td></tr>
          )}
          {paged.map((v) => {
            const sc = STATUS_COLORS[v.status] || '#a0aec0';
            return (
              <tr
                key={v.id}
                style={styles.tr}
                onClick={() => setSelectedId(v.id)}
                onMouseEnter={(e) => (e.currentTarget.style.background = '#f7fafc')}
                onMouseLeave={(e) => (e.currentTarget.style.background = '')}
              >
                <td style={styles.td}>{v.volunteer_name}</td>
                <td style={styles.td}>{maskIdNumber(v.volunteer_id_number)}</td>
                <td style={styles.td}>{v.service_hours}h</td>
                <td style={styles.td}>{v.service_date}</td>
                <td style={styles.td}><span style={styles.badge(sc)}>{v.status}</span></td>
                <td style={styles.td}>{v.exception_reason || '-'}</td>
                <td style={styles.td}>{v.activity_title || '-'}</td>
                <td style={styles.td} onClick={(e) => e.stopPropagation()}>
                  {isZhuanGan && (v.status === '异常' || v.status === '已退回') && (
                    <button style={styles.actionBtn('#dd6b20')} onClick={() => setSelectedId(v.id)}>补正</button>
                  )}
                  {isKeYuan && (v.status === '待确认' || v.status === '已补正') && (
                    <button style={styles.actionBtn('#38a169')} onClick={() => handleProcess(v.id)}>办理</button>
                  )}
                  {isKeYuan && ['待确认', '已补正', '已办理'].includes(v.status) && (
                    <button style={styles.actionBtn('#e53e3e')} onClick={() => handleMarkException(v.id)}>标记异常</button>
                  )}
                  {isLingDao && v.status === '已办理' && (
                    <>
                      <button style={styles.actionBtn('#805ad5')} onClick={() => handleReview(v.id, true)}>复核通过</button>
                      <button style={styles.actionBtn('#a0aec0')} onClick={() => handleReview(v.id, false)}>退回</button>
                    </>
                  )}
                  <button style={styles.actionBtn('#718096')} onClick={() => setSelectedId(v.id)}>详情</button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div style={styles.pager}>
        <button style={styles.pageBtn(page <= 1)} disabled={page <= 1} onClick={() => setPage(page - 1)}>上一页</button>
        <span>第 {page} / {totalPages} 页，共 {total} 条</span>
        <button style={styles.pageBtn(page >= totalPages)} disabled={page >= totalPages} onClick={() => setPage(page + 1)}>下一页</button>
      </div>

      {selectedId && (
        <ServiceVoucherDetail
          key={`${selectedId}-${detailRefreshKey}`}
          voucherId={selectedId}
          currentUser={currentUser}
          onClose={() => { setSelectedId(null); syncAll(); }}
          onRefreshStats={syncAll}
        />
      )}

      {showBatchImport && (
        <BatchImport
          key={batchRefreshKey}
          currentUser={currentUser}
          onClose={() => setShowBatchImport(false)}
          onImported={syncAll}
        />
      )}
    </div>
  );
}
