import { useState, useEffect, useCallback } from 'preact/hooks';
import { getAuditLogs } from '../api';
import type { QueryAuditLogParams } from '../api';
import { useToast } from '../components/Toast';

interface AuditLogPageProps {
  currentRole: string;
}

const ACTION_OPTIONS = ['', '创建申请', '转办申请', '回访确认', '退回补正', '补正', '批量操作失败'];
const ACTION_LABELS: Record<string, string> = {
  '': '全部操作',
  '创建申请': '创建申请',
  '转办申请': '转办申请',
  '回访确认': '回访确认',
  '退回补正': '退回补正',
  '补正': '补正',
  '批量操作失败': '批量操作失败',
};
const ROLE_OPTIONS = ['', '企业客服', '工程主管', '园区经理'];
const ROLE_LABELS: Record<string, string> = {
  '': '全部角色',
  '企业客服': '企业客服',
  '工程主管': '工程主管',
  '园区经理': '园区经理',
};
const PAGE_SIZE = 20;

function formatTime(t: string | null | undefined) {
  if (!t) return '-';
  return t.replace('T', ' ').slice(0, 19);
}

export default function AuditLogPage({ currentRole }: AuditLogPageProps) {
  const { showSuccess, showError } = useToast();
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
      const res: any = await getAuditLogs(params);
      setLogs(res?.data || res?.items || res?.rows || []);
      setTotal(res?.total || res?.count || 0);
    } catch (e: any) {
      setError(e.message || '加载审计日志失败');
      showError(e.message || '加载审计日志失败');
    } finally {
      setLoading(false);
    }
  }, [page, filterNo, filterRole, filterAction, filterDateFrom, filterDateTo]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  function handleSearch() {
    setPage(1);
  }

  function handleReset() {
    setFilterNo('');
    setFilterRole('');
    setFilterAction('');
    setFilterDateFrom('');
    setFilterDateTo('');
    setPage(1);
    showSuccess('已重置筛选条件');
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
        {page > 3 && start > 1 && (
          <>
            <button onClick={() => setPage(1)}>1</button>
            {start > 2 && <span style="padding:6px 4px">...</span>}
          </>
        )}
        {pages.map((p) => (
          <button key={p} class={p === page ? 'active' : ''} onClick={() => setPage(p)}>{p}</button>
        ))}
        {page < totalPages - 2 && end < totalPages && (
          <>
            {end < totalPages - 1 && <span style="padding:6px 4px">...</span>}
            <button onClick={() => setPage(totalPages)}>{totalPages}</button>
          </>
        )}
        <button disabled={page >= totalPages} onClick={() => setPage(page + 1)}>下一页</button>
        <span style="margin-left:12px;font-size:13px;color:#6b7280;">共 {total} 条</span>
      </div>
    );
  }

  return (
    <div>
      <div style="margin-bottom:16px;">
        <h2 style="font-size:18px;font-weight:600;margin-bottom:8px;">审计轨迹</h2>
        <p style="font-size:13px;color:#6b7280;">
          全量记录所有操作：创建申请、转办、回访确认、退回补正、批量操作，包含操作人、前后状态、失败原因、版本号等审计要素。
        </p>
      </div>

      <div class="card">
        <div class="card-header">筛选条件</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px;align-items:end;">
          <div class="form-group">
            <label>申请编号</label>
            <input
              type="text"
              value={filterNo}
              onInput={(e: any) => setFilterNo(e.target.value)}
              onKeydown={(e: any) => e.key === 'Enter' && handleSearch()}
              placeholder="搜索申请编号"
            />
          </div>
          <div class="form-group">
            <label>操作角色</label>
            <select value={filterRole} onChange={(e: any) => setFilterRole(e.target.value)}>
              {ROLE_OPTIONS.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
            </select>
          </div>
          <div class="form-group">
            <label>操作类型</label>
            <select value={filterAction} onChange={(e: any) => setFilterAction(e.target.value)}>
              {ACTION_OPTIONS.map((a) => <option key={a} value={a}>{ACTION_LABELS[a]}</option>)}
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

      {error && (
        <div style="color:var(--danger);background:#fee2e2;padding:8px 12px;border-radius:6px;margin:12px 0;font-size:13px">
          {error}
        </div>
      )}

      <div class="card" style="margin-top:16px;">
        <div style="overflow-x:auto;">
          {loading ? (
            <div class="loading">加载中...</div>
          ) : logs.length === 0 ? (
            <div class="empty-state">
              <div class="empty-icon">📝</div>
              <div class="empty-text">暂无审计日志</div>
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th style="width:150px;white-space:nowrap">时间</th>
                  <th style="width:130px;white-space:nowrap">申请编号</th>
                  <th style="width:80px;white-space:nowrap">操作人</th>
                  <th style="width:80px;white-space:nowrap">操作角色</th>
                  <th style="width:100px;white-space:nowrap">操作类型</th>
                  <th style="width:80px;white-space:nowrap">原状态</th>
                  <th style="width:80px;white-space:nowrap">新状态</th>
                  <th style="width:80px;white-space:nowrap">原处理人</th>
                  <th style="width:80px;white-space:nowrap">新处理人</th>
                  <th style="min-width:160px">异常原因</th>
                  <th style="min-width:160px">失败原因</th>
                  <th style="min-width:140px">备注</th>
                  <th style="width:60px;white-space:nowrap">版本</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log: any, idx: number) => (
                  <tr key={idx}>
                    <td style="white-space:nowrap;color:#6b7280;font-size:12px;">{formatTime(log.created_at)}</td>
                    <td>
                      {log.application_no
                        ? <a href={`#/detail/${log.application_id}`} style="color:var(--primary);text-decoration:none;font-weight:500;">{log.application_no}</a>
                        : '-'}
                    </td>
                    <td>{log.operator || '-'}</td>
                    <td>{log.operator_role || '-'}</td>
                    <td>
                      <span style={`font-weight:500;${
                        log.action === '批量操作失败' ? 'color:var(--danger);'
                        : log.action === '回访确认' ? 'color:var(--success);'
                        : log.action === '转办申请' ? 'color:var(--primary);'
                        : ''
                      }`}>
                        {log.action || '-'}
                      </span>
                    </td>
                    <td>{log.old_status ? <span class={`badge badge-${log.old_status}`}>{log.old_status}</span> : '-'}</td>
                    <td>{log.new_status ? <span class={`badge badge-${log.new_status}`}>{log.new_status}</span> : '-'}</td>
                    <td style="font-size:13px">{log.old_handler || '-'}</td>
                    <td style="font-size:13px">{log.new_handler || '-'}</td>
                    <td style="font-size:13px">
                      {log.exception_reason
                        ? <span style="color:var(--warning)">{log.exception_reason}</span>
                        : '-'}
                    </td>
                    <td style="font-size:13px">
                      {log.failure_reason
                        ? <span style="color:var(--danger);font-weight:500;">{log.failure_reason}</span>
                        : '-'}
                    </td>
                    <td style="font-size:13px;color:#4b5563">{log.notes || '-'}</td>
                    <td style="font-size:12px;color:#6b7280;font-weight:500">{log.version !== undefined && log.version !== null ? `v${log.version}` : '-'}</td>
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
