import { useState, useEffect, useCallback } from 'preact/hooks';
import {
  getApplications,
  getStatistics,
  batchTransition,
  exportCsv,
} from '../api';
import type {
  QueryVisitorApplicationParams,
  BatchTransitionData,
} from '../api';

interface ListPageProps {
  currentRole: string;
}

const STATUS_TABS = ['全部', '待分派', '已转办', '已回访'];
const MODULE_OPTIONS = ['', '访客预约', '门岗核验', '离园归档'];
const MODULE_LABELS: Record<string, string> = {
  '': '全部模块',
  访客预约: '访客预约',
  门岗核验: '门岗核验',
  离园归档: '离园归档',
};
const PAGE_SIZE = 10;

interface Application {
  id: number;
  application_no: string;
  visitor_name: string;
  company_name: string;
  host_name: string;
  visit_date: string;
  status: string;
  current_handler: string;
  current_handler_name: string;
  is_overdue: number;
  exception_reason: string | null;
  correction_count: number;
  version: number;
  module: string;
}

interface Statistics {
  待分派: number;
  已转办: number;
  已回访: number;
  overdue_count: number;
}

interface BatchResult {
  success: number[];
  failed: { id: number; reason: string }[];
}

export default function ListPage({ currentRole }: ListPageProps) {
  const [applications, setApplications] = useState<Application[]>([]);
  const [statistics, setStatistics] = useState<Statistics>({
    待分派: 0,
    已转办: 0,
    已回访: 0,
    overdue_count: 0,
  });
  const [statusFilter, setStatusFilter] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [batchResult, setBatchResult] = useState<BatchResult | null>(null);
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [showBatchResultModal, setShowBatchResultModal] = useState(false);
  const [batchExceptionReason, setBatchExceptionReason] = useState('');
  const [pendingBatchStatus, setPendingBatchStatus] = useState('');
  const [loading, setLoading] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const params: QueryVisitorApplicationParams = {
        page,
        pageSize: PAGE_SIZE,
      };
      if (statusFilter) params.status = statusFilter;
      if (moduleFilter) params.module = moduleFilter;
      if (overdueOnly) params.is_overdue = 1;
      if (keyword) params.keyword = keyword;
      if (dateFrom) params.dateFrom = dateFrom;
      if (dateTo) params.dateTo = dateTo;

      const res = await getApplications(params) as any;
      setApplications(res.data || []);
      setTotal(res.total || 0);
      if (res.statistics) {
        setStatistics({
          待分派: res.statistics.待分派 || 0,
          已转办: res.statistics.已转办 || 0,
          已回访: res.statistics.已回访 || 0,
          overdue_count: res.statistics.overdue_count || 0,
        });
      }
    } catch (e) {
      console.error('Failed to fetch applications', e);
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, moduleFilter, overdueOnly, keyword, dateFrom, dateTo]);

  const fetchStats = useCallback(async () => {
    try {
      const stats = await getStatistics() as any;
      setStatistics({
        待分派: stats.待分派 || 0,
        已转办: stats.已转办 || 0,
        已回访: stats.已回访 || 0,
        overdue_count: stats.overdue_count || 0,
      });
    } catch (e) {
      console.error('Failed to fetch statistics', e);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  const handleStatusTabChange = (tab: string) => {
    setStatusFilter(tab === '全部' ? '' : tab);
    setPage(1);
    setSelectedIds(new Set());
  };

  const handleModuleChange = (mod: string) => {
    setModuleFilter(mod);
    setPage(1);
    setSelectedIds(new Set());
  };

  const handleOverdueToggle = () => {
    setOverdueOnly(!overdueOnly);
    setPage(1);
    setSelectedIds(new Set());
  };

  const handleKeywordChange = (e: any) => {
    setKeyword(e.target.value);
    setPage(1);
    setSelectedIds(new Set());
  };

  const handleDateFromChange = (e: any) => {
    setDateFrom(e.target.value);
    setPage(1);
    setSelectedIds(new Set());
  };

  const handleDateToChange = (e: any) => {
    setDateTo(e.target.value);
    setPage(1);
    setSelectedIds(new Set());
  };

  const handleExport = async () => {
    try {
      const params: QueryVisitorApplicationParams = {};
      if (statusFilter) params.status = statusFilter;
      if (moduleFilter) params.module = moduleFilter;
      if (overdueOnly) params.is_overdue = 1;
      if (keyword) params.keyword = keyword;
      if (dateFrom) params.dateFrom = dateFrom;
      if (dateTo) params.dateTo = dateTo;
      await exportCsv(params);
    } catch (e) {
      console.error('Export failed', e);
    }
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(new Set(applications.map((a) => a.id)));
    } else {
      setSelectedIds(new Set());
    }
  };

  const handleSelectOne = (id: number, checked: boolean) => {
    const next = new Set(selectedIds);
    if (checked) {
      next.add(id);
    } else {
      next.delete(id);
    }
    setSelectedIds(next);
  };

  const handleBatchAction = (newStatus: string) => {
    if (newStatus === '待分派') {
      setShowBatchModal(true);
      setPendingBatchStatus(newStatus);
      setBatchExceptionReason('');
    } else {
      executeBatch(newStatus, '');
    }
  };

  const executeBatch = async (newStatus: string, exceptionReason: string) => {
    const data: BatchTransitionData = {
      ids: Array.from(selectedIds),
      new_status: newStatus,
      operator: currentRole,
      operator_role: currentRole,
      notes: '',
      exception_reason: exceptionReason || undefined,
    };
    try {
      const result = await batchTransition(data) as BatchResult;
      setBatchResult(result);
      setShowBatchResultModal(true);
      setSelectedIds(new Set());
      setShowBatchModal(false);
      fetchData();
      fetchStats();
    } catch (e) {
      console.error('Batch operation failed', e);
    }
  };

  const handleBatchModalConfirm = () => {
    executeBatch(pendingBatchStatus, batchExceptionReason);
  };

  const totalPages = Math.ceil(total / PAGE_SIZE);
  const allSelected = applications.length > 0 && applications.every((a) => selectedIds.has(a.id));
  const canBatchTransfer = currentRole === '企业客服' || currentRole === '工程主管';
  const canBatchConfirm = currentRole === '园区经理';

  return (
    <div>
      <div class="stats-grid">
        <div class="stat-card">
          <span class="stat-value" style="color: var(--primary)">{statistics.待分派}</span>
          <span class="stat-label">待分派</span>
        </div>
        <div class="stat-card stat-warning">
          <span class="stat-value">{statistics.已转办}</span>
          <span class="stat-label">已转办</span>
        </div>
        <div class="stat-card stat-success">
          <span class="stat-value">{statistics.已回访}</span>
          <span class="stat-label">已回访</span>
        </div>
        {statistics.overdue_count > 0 && (
          <div class="stat-card stat-danger">
            <span class="stat-value">{statistics.overdue_count}</span>
            <span class="stat-label">逾期预警</span>
          </div>
        )}
      </div>

      <div class="card">
        <div class="tab-group">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab}
              class={`tab-item ${(tab === '全部' ? !statusFilter : statusFilter === tab) ? 'active' : ''}`}
              onClick={() => handleStatusTabChange(tab)}
            >
              {tab}
            </button>
          ))}
        </div>

        <div class="flex flex-wrap gap items-center mb">
          <select value={moduleFilter} onChange={(e: any) => handleModuleChange(e.target.value)}>
            {MODULE_OPTIONS.map((mod) => (
              <option key={mod} value={mod}>{MODULE_LABELS[mod]}</option>
            ))}
          </select>

          <label class="flex items-center gap-sm" style="cursor:pointer">
            <input
              type="checkbox"
              checked={overdueOnly}
              onChange={handleOverdueToggle}
            />
            <span style="font-size:14px">仅逾期</span>
          </label>

          <input
            type="search"
            placeholder="搜索编号/姓名/企业"
            value={keyword}
            onInput={handleKeywordChange}
            style="width: 200px"
          />

          <input
            type="date"
            value={dateFrom}
            onChange={handleDateFromChange}
          />
          <span style="color:#9ca3af">~</span>
          <input
            type="date"
            value={dateTo}
            onChange={handleDateToChange}
          />

          <button class="btn btn-sm" onClick={handleExport}>导出CSV</button>
        </div>

        {selectedIds.size > 0 && (
          <div class="flex items-center gap mb" style="background:var(--primary-light);padding:12px 16px;border-radius:6px">
            <span style="font-size:14px;font-weight:500">已选择 {selectedIds.size} 项</span>
            {canBatchTransfer && (
              <button
                class="btn btn-warning btn-sm"
                onClick={() => handleBatchAction('已转办')}
              >
                批量转办
              </button>
            )}
            {canBatchConfirm && (
              <button
                class="btn btn-success btn-sm"
                onClick={() => handleBatchAction('已回访')}
              >
                批量回访确认
              </button>
            )}
            <button
              class="btn btn-danger btn-sm"
              onClick={() => handleBatchAction('待分派')}
            >
              批量补正
            </button>
          </div>
        )}

        {loading ? (
          <div class="loading">加载中...</div>
        ) : applications.length === 0 ? (
          <div class="empty-state">
            <div class="empty-icon">📋</div>
            <div class="empty-text">暂无数据</div>
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={(e: any) => handleSelectAll(e.target.checked)}
                  />
                </th>
                <th>申请编号</th>
                <th>访客姓名</th>
                <th>来访企业</th>
                <th>接待人</th>
                <th>来访日期</th>
                <th>状态</th>
                <th>当前处理人</th>
                <th>异常标记</th>
                <th>补正次数</th>
                <th>版本</th>
              </tr>
            </thead>
            <tbody>
              {applications.map((app) => (
                <tr key={app.id}>
                  <td>
                    <input
                      type="checkbox"
                      checked={selectedIds.has(app.id)}
                      onChange={(e: any) => handleSelectOne(app.id, e.target.checked)}
                    />
                  </td>
                  <td>
                    <a href={`#/detail/${app.id}`} style="color:var(--primary);text-decoration:none;font-weight:500">
                      {app.application_no}
                    </a>
                  </td>
                  <td>{app.visitor_name}</td>
                  <td>{app.company_name}</td>
                  <td>{app.host_name || '-'}</td>
                  <td>{app.visit_date}</td>
                  <td>
                    <span class={`badge badge-${app.status}`}>{app.status}</span>
                  </td>
                  <td>{app.current_handler_name || app.current_handler}</td>
                  <td>
                    {(app.is_overdue === 1 || app.exception_reason) && (
                      <span style="color:var(--danger);font-size:16px" title={app.exception_reason || '逾期'}>⚠</span>
                    )}
                  </td>
                  <td>{app.correction_count > 0 ? app.correction_count : ''}</td>
                  <td>v{app.version}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {totalPages > 1 && (
          <div class="pagination">
            <button
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              上一页
            </button>
            <span style="padding:6px 12px;font-size:14px;color:#6b7280">
              第 {page} / {totalPages} 页
            </span>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage(page + 1)}
            >
              下一页
            </button>
            <span style="padding:6px 12px;font-size:14px;color:#6b7280">
              共 {total} 条
            </span>
          </div>
        )}
      </div>

      {showBatchModal && (
        <div class="modal-overlay" onClick={() => setShowBatchModal(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h3>批量补正</h3>
              <button class="modal-close" onClick={() => setShowBatchModal(false)}>×</button>
            </div>
            <div class="modal-body">
              <div class="form-group">
                <label>异常原因</label>
                <textarea
                  value={batchExceptionReason}
                  onInput={(e: any) => setBatchExceptionReason(e.target.value)}
                  placeholder="请输入补正原因"
                />
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn" onClick={() => setShowBatchModal(false)}>取消</button>
              <button
                class="btn btn-danger"
                disabled={!batchExceptionReason.trim()}
                onClick={handleBatchModalConfirm}
              >
                确认补正
              </button>
            </div>
          </div>
        </div>
      )}

      {showBatchResultModal && batchResult && (
        <div class="modal-overlay" onClick={() => setShowBatchResultModal(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h3>批量操作结果</h3>
              <button class="modal-close" onClick={() => setShowBatchResultModal(false)}>×</button>
            </div>
            <div class="modal-body">
              <p style="font-size:14px;margin-bottom:12px">
                成功处理 <strong style="color:var(--success)">{batchResult.success.length}</strong> 项
              </p>
              {batchResult.failed.length > 0 && (
                <div>
                  <p style="font-size:14px;margin-bottom:8px;color:var(--danger)">
                    失败 {batchResult.failed.length} 项：
                  </p>
                  <ul style="padding-left:20px;font-size:13px;color:#6b7280">
                    {batchResult.failed.map((item, idx) => (
                      <li key={idx} style="margin-bottom:4px">
                        ID {item.id}：{item.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            <div class="modal-footer">
              <button class="btn btn-primary" onClick={() => setShowBatchResultModal(false)}>关闭</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
