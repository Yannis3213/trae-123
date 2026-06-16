import { useState, useEffect, useCallback } from 'preact/hooks';
import { getAuditLogs } from '../api';
import type { QueryAuditLogParams } from '../api';

interface AuditLogPageProps {
  currentRole: string;
}

const ACTION_OPTIONS = ['创建申请', '转办申请', '回访确认', '退回补正', '补正', '批量操作失败'];
const ROLE_OPTIONS = ['企业客服', '工程主管', '园区经理'];
const PAGE_SIZE = 20;

function formatTime(t: string | null | undefined) {
  if (!t) return '-';
  return t.replace('T', ' ').slice(0, 19);
}

export default function AuditLogPage({ currentRole }: AuditLogPageProps) {
  const [logs, setLogs] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);

  const [filterNo, setFilterNo] = useState('');
  const [filterRole, setFilterRole] = useState('');
  const [filterAction, setFilterAction] = useState('');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');

  const fetchLogs = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const params: QueryAuditLogParams = {
        page,
        pageSize: PAGE_SIZE,
      };
      if (filterNo.trim()) params.application_no = filterNo.trim();
      if (filterRole) params.operator_role = filterRole;
      if (filterAction) params.action = filterAction;
      if (filterDateFrom) params.dateFrom = filterDateFrom;
      if (filterDateTo) params.dateTo = filterDateTo;
      const res = await getAuditLogs(params);
      setLogs(res?.data || res?.items || res?.rows || []);
      setTotal(res?.total || res?.count || 0);
    } catch (e: any) {
      setError(e.message || '加载审计日志失败');
    } finally {
      setLoading(false);
    }
  }, [page, filterNo, filterRole, filterAction, filterDateFrom, filterDateTo]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  function handleSearch() {
    setPage(1);
    fetchLogs();
  }

  function handleReset() {
    setFilterNo('');
    setFilterRole('');
    setFilterAction('');
    setFilterDateFrom('');
    setFilterDateTo('');
    setPage(1);
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  function renderPagination() {
    const pages: number[] = [];
    const start = Math.max(1, page - 2);
    const end = Math.min(totalPages, page + 2);
    for (let i = start; i <= end; i++) pages.push(i);

    return (
      <div class="pagination">
        <button disabled={page <= 1} onClick={() => setPage(page - 1)}>上一页</button>
        {pages.map((p) => (
          <button key={p} class={p === page ? 'active' : ''} onClick={() => setPage(p)}>{p}</button>
        ))}
        <button disabled={page >= totalPages} onClick={() => setPage(page + 1)}>下一页</button>
        <span style="margin-left:12px;font-size:13px;color:#6b7280;">共 {total} 条</span>
      </div>
    );
  }

  return (
    <div>
      <div class="card">
        <div class="card-header">筛选条件</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px;align-items:end;">
          <div class="form-group">
            <label>申请编号</label>
            <input
              type="text"
              value={filterNo}
              onInput={(e: any) => setFilterNo(e.target.value)}
              placeholder="搜索申请编号"
            />
          </div>
          <div class="form-group">
            <label>操作角色</label>
            <select value={filterRole} onChange={(e: any) => setFilterRole(e.target.value)}>
              <option value="">全部</option>
              {ROLE_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <div class="form-group">
            <label>操作类型</label>
            <select value={filterAction} onChange={(e: any) => setFilterAction(e.target.value)}>
              <option value="">全部</option>
              {ACTION_OPTIONS.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
          <div class="form-group">
            <label>开始日期</label>
            <input
              type="date"
              value={filterDateFrom}
              onInput={(e: any) => setFilterDateFrom(e.target.value)}
            />
          </div>
          <div class="form-group">
            <label>结束日期</label>
            <input
              type="date"
              value={filterDateTo}
              onInput={(e: any) => setFilterDateTo(e.target.value)}
            />
          </div>
          <div class="flex gap" style="padding-bottom:16px;">
            <button class="btn btn-primary" onClick={handleSearch}>查询</button>
            <button class="btn" onClick={handleReset}>重置</button>
          </div>
        </div>
      </div>

      {error && <div style="color:var(--danger);margin:12px 0;">{error}</div>}

      <div class="card" style="margin-top:16px;">
        <div style="overflow-x:auto;">
          {loading ? (
            <div class="loading">加载中...</div>
          ) : logs.length === 0 ? (
            <div class="empty-state"><div class="empty-text">暂无审计日志</div></div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>时间</th>
                  <th>申请编号</th>
                  <th>操作人</th>
                  <th>操作角色</th>
                  <th>操作类型</th>
                  <th>原状态</th>
                  <th>新状态</th>
                  <th>原处理人</th>
                  <th>新处理人</th>
                  <th>异常原因</th>
                  <th>失败原因</th>
                  <th>备注</th>
                  <th>版本</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log: any, idx: number) => (
                  <tr key={idx}>
                    <td>{formatTime(log.created_at)}</td>
                    <td>{log.application_no || '-'}</td>
                    <td>{log.operator || '-'}</td>
                    <td>{log.operator_role || '-'}</td>
                    <td>{log.action || '-'}</td>
                    <td>{log.old_status || '-'}</td>
                    <td>{log.new_status || '-'}</td>
                    <td>{log.old_handler || '-'}</td>
                    <td>{log.new_handler || '-'}</td>
                    <td>{log.exception_reason || '-'}</td>
                    <td>
                      {log.failure_reason
                        ? <span style="color:var(--danger);font-weight:500;">{log.failure_reason}</span>
                        : '-'
                      }
                    </td>
                    <td>{log.notes || '-'}</td>
                    <td>{log.version ?? '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {total > 0 && renderPagination()}
      </div>
    </div>
  );
}
