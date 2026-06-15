import { useState, useEffect, useCallback } from 'react';
import {
  getInvoiceList,
  getDueWarning,
  getStatistics,
  batchReview,
  supplementMaterials,
  getStatusDisplayName,
  getRoleDisplayName,
  getPriorityDisplayName,
  getStatusColor,
  getPriorityColor,
  isOverdue,
  isApproaching,
  formatDate,
  type Invoice,
  type BatchResult,
} from '../lib/api';

interface InvoiceListProps {
  onViewDetail: (id: number, highlightLogId?: number) => void;
}

export default function InvoiceList({ onViewDetail }: InvoiceListProps) {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState<any>({});
  const [dueWarningData, setDueWarningData] = useState<any>(null);
  const [selectedItems, setSelectedItems] = useState<{ id: number; version: number }[]>([]);
  const selectedIds = selectedItems.map(s => s.id);
  const [activeTab, setActiveTab] = useState<'all' | 'warning'>('all');

  const [filters, setFilters] = useState({
    status: '',
    priority: '',
    keyword: '',
    current_handler: '',
    due_status: '',
  });

  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchType, setBatchType] = useState<'pass' | 'return'>('pass');
  const [batchReason, setBatchReason] = useState('');
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchResults, setBatchResults] = useState<BatchResult[]>([]);
  const [showBatchResult, setShowBatchResult] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [showSupplementModal, setShowSupplementModal] = useState(false);
  const [selectedSupplementInvoice, setSelectedSupplementInvoice] = useState<Invoice | null>(null);
  const [supplementAttachments, setSupplementAttachments] = useState('');
  const [supplementVerification, setSupplementVerification] = useState('');
  const [supplementEntry, setSupplementEntry] = useState('');
  const [supplementRemark, setSupplementRemark] = useState('');
  const [supplementLoading, setSupplementLoading] = useState(false);

  const fetchInvoices = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getInvoiceList({
        page,
        page_size: pageSize,
        ...filters,
      });
      setInvoices(data.list);
      setTotal(data.total);
    } catch (err: any) {
      setError(err.message || '加载失败');
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, filters]);

  const fetchStats = useCallback(async () => {
    try {
      const data = await getStatistics();
      setStats(data);
    } catch (err) {
      console.error('Failed to fetch stats:', err);
    }
  }, []);

  const fetchDueWarning = useCallback(async () => {
    try {
      const data = await getDueWarning();
      setDueWarningData(data);
    } catch (err) {
      console.error('Failed to fetch due warning:', err);
    }
  }, []);

  useEffect(() => {
    fetchInvoices();
    fetchStats();
    fetchDueWarning();
  }, [fetchInvoices, fetchStats, fetchDueWarning]);

  useEffect(() => {
    setPage(1);
  }, [filters]);

  const handleFilterChange = (key: string, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setSelectedItems([]);
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedItems(invoices.map(inv => ({ id: inv.id, version: inv.version })));
    } else {
      setSelectedItems([]);
    }
  };

  const handleSelectOne = (inv: Invoice, checked: boolean) => {
    if (checked) {
      setSelectedItems(prev => [...prev, { id: inv.id, version: inv.version }]);
    } else {
      setSelectedItems(prev => prev.filter(i => i.id !== inv.id));
    }
  };

  const openBatchModal = (type: 'pass' | 'return') => {
    setBatchType(type);
    setBatchReason('');
    setShowBatchModal(true);
  };

  const handleBatchSubmit = async () => {
    if (batchType === 'return' && !batchReason.trim()) {
      alert('请填写退回原因');
      return;
    }

    setBatchLoading(true);
    setError('');
    try {
      const result = await batchReview({
        items: selectedItems,
        pass: batchType === 'pass',
        reason: batchReason || undefined,
      });
      setBatchResults(result.results);
      setShowBatchModal(false);
      setShowBatchResult(true);
      setSelectedItems([]);

      setInvoices(prev => prev.map(inv => {
        const match = result.results.find(r => r.invoice_id === inv.id);
        if (match && match.success && match.new_status) {
          return {
            ...inv,
            status: match.new_status,
            version: match.new_version ?? inv.version,
            current_handler: match.new_handler ?? inv.current_handler,
          } as Invoice;
        }
        return inv;
      }));

      fetchStats();
      fetchDueWarning();
    } catch (err: any) {
      setError(err.message || '批量处理失败');
    } finally {
      setBatchLoading(false);
    }
  };

  const totalPages = Math.ceil(total / pageSize);

  const openSupplementModal = (invoice: Invoice) => {
    setSelectedSupplementInvoice(invoice);
    setSupplementAttachments('');
    setSupplementVerification('');
    setSupplementEntry('');
    setSupplementRemark('');
    setShowSupplementModal(true);
  };

  const handleSupplementSubmit = async () => {
    if (!selectedSupplementInvoice) return;
    if (!supplementAttachments.trim()) {
      setError('请至少补充一个附件');
      return;
    }

    setSupplementLoading(true);
    setError('');
    try {
      const attachments = supplementAttachments
        .split(/[,，\n]/)
        .map(s => s.trim())
        .filter(s => s.length > 0);

      await supplementMaterials(selectedSupplementInvoice.id, {
        version: selectedSupplementInvoice.version,
        attachments,
        verification_result: supplementVerification || undefined,
        entry_confirmation: supplementEntry || undefined,
        remark: supplementRemark || undefined,
      });

      setShowSupplementModal(false);
      setSuccessMessage('补录成功，来自财务共享中心-月底集中处理发票处理单系统');
      setTimeout(() => setSuccessMessage(''), 3000);
      fetchInvoices();
      fetchStats();
      fetchDueWarning();
    } catch (err: any) {
      setError(err.message || '补录失败');
    } finally {
      setSupplementLoading(false);
    }
  };

  const getDueStatusClass = (dueDate: string) => {
    if (isOverdue(dueDate)) return 'overdue';
    if (isApproaching(dueDate)) return 'approaching';
    return 'normal';
  };

  const getDueStatusText = (dueDate: string) => {
    if (isOverdue(dueDate)) return '已逾期';
    if (isApproaching(dueDate)) return '临期';
    return '正常';
  };

  const currentUserStr = typeof window !== 'undefined' ? localStorage.getItem('currentUser') : null;
  const currentUser = currentUserStr ? JSON.parse(currentUserStr) : null;

  const canBatchProcess = selectedIds.length > 0 && currentUser && (
    currentUser.role === 'expense_accountant' || currentUser.role === 'finance_manager'
  );

  return (
    <div>
      {error && <div className="alert alert-error">{error}</div>}
      {successMessage && <div className="alert alert-success">{successMessage}</div>}

      <div className="stat-cards">
        <div className="stat-card">
          <div className="stat-number">{stats.total_count || 0}</div>
          <div className="stat-label">全部单据</div>
        </div>
        <div className="stat-card">
          <div className="stat-number" style={{ color: '#f59e0b' }}>
            {stats.by_status?.pending_review || 0}
          </div>
          <div className="stat-label">待审核</div>
        </div>
        <div className="stat-card">
          <div className="stat-number" style={{ color: '#3b82f6' }}>
            {stats.by_status?.review_passed || 0}
          </div>
          <div className="stat-label">审核通过</div>
        </div>
        <div className="stat-card">
          <div className="stat-number" style={{ color: '#ef4444' }}>
            {stats.overdue_count || 0}
          </div>
          <div className="stat-label">逾期单据</div>
        </div>
      </div>

      <div className="card">
        <div className="tabs">
          <div
            className={`tab ${activeTab === 'all' ? 'active' : ''}`}
            onClick={() => setActiveTab('all')}
          >
            全部单据
          </div>
          <div
            className={`tab ${activeTab === 'warning' ? 'active' : ''}`}
            onClick={() => setActiveTab('warning')}
          >
            到期预警
          </div>
        </div>

        {activeTab === 'all' && (
          <>
            <div className="filters">
              <div className="filter-group">
                <label>状态</label>
                <select
                  value={filters.status}
                  onChange={(e) => handleFilterChange('status', e.target.value)}
                >
                  <option value="">全部状态</option>
                  <option value="pending_review">待审核</option>
                  <option value="review_passed">审核通过</option>
                  <option value="synced">已同步</option>
                  <option value="returned">退回补正</option>
                  <option value="materials_missing">缺材料</option>
                </select>
              </div>
              <div className="filter-group">
                <label>优先级</label>
                <select
                  value={filters.priority}
                  onChange={(e) => handleFilterChange('priority', e.target.value)}
                >
                  <option value="">全部优先级</option>
                  <option value="high">高</option>
                  <option value="medium">中</option>
                  <option value="low">低</option>
                </select>
              </div>
              <div className="filter-group">
                <label>到期状态</label>
                <select
                  value={filters.due_status}
                  onChange={(e) => handleFilterChange('due_status', e.target.value)}
                >
                  <option value="">全部</option>
                  <option value="normal">正常</option>
                  <option value="approaching">临期</option>
                  <option value="overdue">逾期</option>
                </select>
              </div>
              <div className="filter-group">
                <label>搜索</label>
                <input
                  type="text"
                  placeholder="发票号/供应商"
                  value={filters.keyword}
                  onChange={(e) => handleFilterChange('keyword', e.target.value)}
                />
              </div>
            </div>

            {canBatchProcess && (
              <div className="batch-actions">
                <span className="selected-info">已选择 {selectedIds.length} 项</span>
                <button
                  className="btn btn-success btn-sm"
                  onClick={() => openBatchModal('pass')}
                >
                  批量通过
                </button>
                <button
                  className="btn btn-danger btn-sm"
                  onClick={() => openBatchModal('return')}
                >
                  批量退回
                </button>
              </div>
            )}

            <div style={{ overflowX: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    <th style={{ width: 40 }}>
                      <input
                        type="checkbox"
                        checked={selectedIds.length === invoices.length && invoices.length > 0}
                        onChange={(e) => handleSelectAll(e.target.checked)}
                      />
                    </th>
                    <th>发票号</th>
                    <th>供应商</th>
                    <th>金额</th>
                    <th>状态</th>
                    <th>优先级</th>
                    <th>责任人</th>
                    <th>当前处理人</th>
                    <th>截止时间</th>
                    <th>异常标签</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && (
                    <tr>
                      <td colSpan={11} style={{ textAlign: 'center', padding: '40px' }}>
                        加载中...
                      </td>
                    </tr>
                  )}
                  {!loading && invoices.length === 0 && (
                    <tr>
                      <td colSpan={11} style={{ textAlign: 'center', padding: '40px', color: '#9ca3af' }}>
                        暂无数据
                      </td>
                    </tr>
                  )}
                  {!loading && invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td>
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(inv.id)}
                          onChange={(e) => handleSelectOne(inv, e.target.checked)}
                        />
                      </td>
                      <td style={{ fontWeight: 500 }}>{inv.invoice_no}</td>
                      <td>{inv.supplier_name}</td>
                      <td>¥{inv.total_amount?.toFixed(2) || inv.amount.toFixed(2)}</td>
                      <td>
                        <span
                          className="status-badge"
                          style={{ backgroundColor: getStatusColor(inv.status) }}
                        >
                          {getStatusDisplayName(inv.status)}
                        </span>
                      </td>
                      <td>
                        <span
                          className="priority-badge"
                          style={{ backgroundColor: getPriorityColor(inv.priority) }}
                        >
                          {getPriorityDisplayName(inv.priority)}
                        </span>
                      </td>
                      <td>{inv.responsible_person}</td>
                      <td>{inv.current_handler}</td>
                      <td>
                        <div>
                          <div>{formatDate(inv.due_date)}</div>
                          <div className={`due-warning ${getDueStatusClass(inv.due_date)}`}>
                            {getDueStatusText(inv.due_date)}
                          </div>
                        </div>
                      </td>
                      <td>
                        {inv.exception_tags?.map((tag, idx) => (
                          <span key={idx} className={`exception-tag ${
                            tag.includes('逾期') || tag.includes('退回') ? 'red' :
                            tag.includes('缺') ? 'orange' : ''
                          }`}>
                            {tag}
                          </span>
                        ))}
                      </td>
                      <td>
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => onViewDetail(inv.id)}
                          style={{ marginRight: '4px' }}
                        >
                          详情
                        </button>
                        {currentUser && inv.current_handler === currentUser.username &&
                          (inv.status === 'materials_missing' || inv.status === 'returned') && (
                            <button
                              className="btn btn-warning btn-sm"
                              onClick={() => openSupplementModal(inv)}
                            >
                              财务共享中心-月底集中处理发票处理单系统
                            </button>
                          )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="pagination">
                <button
                  disabled={page === 1}
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                >
                  上一页
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                  <button
                    key={p}
                    className={page === p ? 'active' : ''}
                    onClick={() => setPage(p)}
                  >
                    {p}
                  </button>
                ))}
                <button
                  disabled={page === totalPages}
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                >
                  下一页
                </button>
              </div>
            )}
          </>
        )}

        {activeTab === 'warning' && (
          <div>
            <div className="alert alert-info">
              截止日期3天内为临期，已过截止日期为逾期
            </div>

            <h3 style={{ marginBottom: 12, color: '#10b981' }}>
              正常 ({dueWarningData?.stats?.normal || 0})
            </h3>
            <div style={{ marginBottom: 24 }}>
              {dueWarningData?.normal?.length === 0 ? (
                <div style={{ padding: '20px', color: '#9ca3af', textAlign: 'center' }}>
                  暂无正常单据
                </div>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>发票号</th>
                      <th>供应商</th>
                      <th>金额</th>
                      <th>状态</th>
                      <th>当前处理人</th>
                      <th>责任人</th>
                      <th>截止时间</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dueWarningData?.normal?.map((inv: Invoice) => (
                      <tr key={inv.id}>
                        <td style={{ fontWeight: 500 }}>{inv.invoice_no}</td>
                        <td>{inv.supplier_name}</td>
                        <td>¥{inv.amount.toFixed(2)}</td>
                        <td>
                          <span
                            className="status-badge"
                            style={{ backgroundColor: getStatusColor(inv.status) }}
                          >
                            {getStatusDisplayName(inv.status)}
                          </span>
                        </td>
                        <td>{inv.current_handler}</td>
                        <td>{inv.responsible_person}</td>
                        <td>
                          <div className="due-warning normal">{formatDate(inv.due_date)}</div>
                        </td>
                        <td>
                          <button
                            className="btn btn-primary btn-sm"
                            onClick={() => onViewDetail(inv.id)}
                          >
                            详情
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <h3 style={{ marginBottom: 12, color: '#f59e0b' }}>
              临期 ({dueWarningData?.stats?.approaching || 0})
            </h3>
            <div style={{ marginBottom: 24 }}>
              {dueWarningData?.approaching?.length === 0 ? (
                <div style={{ padding: '20px', color: '#9ca3af', textAlign: 'center' }}>
                  暂无临期单据
                </div>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>发票号</th>
                      <th>供应商</th>
                      <th>金额</th>
                      <th>状态</th>
                      <th>当前处理人</th>
                      <th>责任人</th>
                      <th>截止时间</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dueWarningData?.approaching?.map((inv: Invoice) => (
                      <tr key={inv.id}>
                        <td style={{ fontWeight: 500 }}>{inv.invoice_no}</td>
                        <td>{inv.supplier_name}</td>
                        <td>¥{inv.amount.toFixed(2)}</td>
                        <td>
                          <span
                            className="status-badge"
                            style={{ backgroundColor: getStatusColor(inv.status) }}
                          >
                            {getStatusDisplayName(inv.status)}
                          </span>
                        </td>
                        <td>{inv.current_handler}</td>
                        <td>{inv.responsible_person}</td>
                        <td>
                          <div className="due-warning approaching">{formatDate(inv.due_date)}</div>
                        </td>
                        <td>
                          <button
                            className="btn btn-warning btn-sm"
                            onClick={() => onViewDetail(inv.id)}
                          >
                            办理
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <h3 style={{ marginBottom: 12, color: '#ef4444' }}>
              逾期 ({dueWarningData?.stats?.overdue || 0})
            </h3>
            <div>
              {dueWarningData?.overdue?.length === 0 ? (
                <div style={{ padding: '20px', color: '#9ca3af', textAlign: 'center' }}>
                  暂无逾期单据
                </div>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>发票号</th>
                      <th>供应商</th>
                      <th>金额</th>
                      <th>状态</th>
                      <th>当前处理人</th>
                      <th>责任人</th>
                      <th>截止时间</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dueWarningData?.overdue?.map((inv: Invoice) => (
                      <tr key={inv.id}>
                        <td style={{ fontWeight: 500 }}>{inv.invoice_no}</td>
                        <td>{inv.supplier_name}</td>
                        <td>¥{inv.amount.toFixed(2)}</td>
                        <td>
                          <span
                            className="status-badge"
                            style={{ backgroundColor: getStatusColor(inv.status) }}
                          >
                            {getStatusDisplayName(inv.status)}
                          </span>
                        </td>
                        <td>{inv.current_handler}</td>
                        <td>{inv.responsible_person}</td>
                        <td>
                          <div className="due-warning overdue">{formatDate(inv.due_date)}</div>
                        </td>
                        <td>
                          <button
                            className="btn btn-danger btn-sm"
                            onClick={() => onViewDetail(inv.id)}
                          >
                            处理
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </div>

      {showBatchModal && (
        <div className="modal-overlay" onClick={() => setShowBatchModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{batchType === 'pass' ? '批量通过' : '批量退回'}</h3>
              <button
                className="modal-close"
                onClick={() => setShowBatchModal(false)}
              >
                ×
              </button>
            </div>

            <p>确定要对 {selectedIds.length} 张发票处理单执行
              <strong style={{ color: batchType === 'pass' ? '#10b981' : '#ef4444' }}>
                {batchType === 'pass' ? ' 批量通过 ' : ' 批量退回 '}
              </strong>
              操作吗？
            </p>

            {batchType === 'return' && (
              <div className="form-group" style={{ marginTop: 16 }}>
                <label>退回原因 *</label>
                <textarea
                  value={batchReason}
                  onChange={(e) => setBatchReason(e.target.value)}
                  placeholder="请输入退回原因"
                />
              </div>
            )}

            <div className="modal-actions">
              <button
                className="btn btn-secondary"
                onClick={() => setShowBatchModal(false)}
                disabled={batchLoading}
              >
                取消
              </button>
              <button
                className={batchType === 'pass' ? 'btn btn-success' : 'btn btn-danger'}
                onClick={handleBatchSubmit}
                disabled={batchLoading}
              >
                {batchLoading ? '处理中...' : '确认提交'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showBatchResult && (
        <div className="modal-overlay" onClick={() => setShowBatchResult(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>批量处理结果</h3>
              <button
                className="modal-close"
                onClick={() => setShowBatchResult(false)}
              >
                ×
              </button>
            </div>

            <div style={{ marginBottom: 16 }}>
              <span style={{ marginRight: 16 }}>
                总计：<strong>{batchResults.length}</strong> 条
              </span>
              <span style={{ color: '#10b981', marginRight: 16 }}>
                成功：<strong>{batchResults.filter(r => r.success).length}</strong> 条
              </span>
              <span style={{ color: '#ef4444' }}>
                失败：<strong>{batchResults.filter(r => !r.success).length}</strong> 条
              </span>
            </div>

            <div style={{ maxHeight: '400px', overflowY: 'auto' }}>
              {batchResults.map((result) => (
                <div
                  key={result.invoice_id}
                  className={`batch-result-item ${result.success ? 'success' : 'failed'}`}
                >
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div className={`batch-result-status ${result.success ? 'success' : 'failed'}`}>
                        {result.invoice_no} - {result.success ? '成功' : '失败'}
                      </div>
                      {result.failure_type && (
                        <span style={{ fontSize: 12, color: '#dc2626', fontWeight: 500, background: '#fef2f2', padding: '2px 8px', borderRadius: 4 }}>
                          {result.failure_type}
                        </span>
                      )}
                    </div>
                    <div className="batch-result-message">{result.message}</div>
                    {!result.success && (typeof result.submitted_version === 'number' || typeof result.server_version === 'number') && (
                      <div style={{ marginTop: 6, fontSize: 12, color: '#6b7280', lineHeight: 1.8 }}>
                        {typeof result.submitted_version === 'number' && (
                          <div>提交版本：<span style={{ fontWeight: 500, color: '#dc2626' }}>v{result.submitted_version}</span></div>
                        )}
                        {typeof result.server_version === 'number' && (
                          <div>服务器版本：<span style={{ fontWeight: 500, color: '#2563eb' }}>v{result.server_version}</span></div>
                        )}
                        {typeof result.exception_log_id === 'number' && result.exception_log_id > 0 && (
                          <div>异常日志 ID：<span style={{ fontFamily: 'monospace' }}>#{result.exception_log_id}</span></div>
                        )}
                      </div>
                    )}
                    {result.success && (
                      <div style={{ marginTop: 6, fontSize: 12, color: '#6b7280', lineHeight: 1.8 }}>
                        {result.new_status && (
                          <div>新状态：<span style={{ color: '#10b981', fontWeight: 500 }}>{getStatusDisplayName(result.new_status as any)}</span></div>
                        )}
                        {typeof result.new_version === 'number' && (
                          <div>新版本：<span style={{ fontWeight: 500 }}>v{result.new_version}</span></div>
                        )}
                        {result.new_handler !== undefined && result.new_handler !== '' && (
                          <div>新处理人：<span style={{ fontWeight: 500 }}>{result.new_handler}</span></div>
                        )}
                        {result.new_handler === '' && (
                          <div>新处理人：<span style={{ color: '#9ca3af' }}>（已归档，无处理人）</span></div>
                        )}
                      </div>
                    )}
                    {!result.success && (
                      <div style={{ marginTop: 8 }}>
                        <button
                          className="btn btn-sm btn-secondary"
                          onClick={() => {
                            setShowBatchResult(false);
                            onViewDetail(result.invoice_id, result.exception_log_id ?? undefined);
                          }}
                        >
                          查看详情 → 定位异常日志 #{result.exception_log_id || '-'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="modal-actions">
              <button
                className="btn btn-primary"
                onClick={() => {
                  setShowBatchResult(false);
                  fetchInvoices();
                  fetchStats();
                  fetchDueWarning();
                }}
              >
                确定（刷新列表）
              </button>
            </div>
          </div>
        </div>
      )}

      {showSupplementModal && selectedSupplementInvoice && (
        <div className="modal-overlay" onClick={() => setShowSupplementModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>财务共享中心-月底集中处理发票处理单系统 - 缺材料补录</h3>
              <button
                className="modal-close"
                onClick={() => setShowSupplementModal(false)}
              >
                ×
              </button>
            </div>

            <div style={{ marginBottom: 12, padding: '12px', backgroundColor: '#fef3c7', borderRadius: '6px' }}>
              <div><strong>发票号：</strong>{selectedSupplementInvoice.invoice_no}</div>
              <div><strong>供应商：</strong>{selectedSupplementInvoice.supplier_name}</div>
              <div><strong>当前状态：</strong>{getStatusDisplayName(selectedSupplementInvoice.status)}</div>
              <div><strong>截止日期：</strong>{formatDate(selectedSupplementInvoice.due_date)}</div>
            </div>

            <div className="form-group">
              <label>补录附件（必填，多个用逗号分隔）*</label>
              <textarea
                value={supplementAttachments}
                onChange={(e) => setSupplementAttachments(e.target.value)}
                placeholder="请输入补录附件名称，多个用逗号分隔，如：补充材料1.pdf,补充说明.docx"
                rows={3}
              />
            </div>

            <div className="form-group">
              <label>验真匹配结果</label>
              <input
                type="text"
                value={supplementVerification}
                onChange={(e) => setSupplementVerification(e.target.value)}
                placeholder="请输入验真匹配结果（如：已通过发票验真系统核验）"
              />
            </div>

            <div className="form-group">
              <label>入账确认</label>
              <input
                type="text"
                value={supplementEntry}
                onChange={(e) => setSupplementEntry(e.target.value)}
                placeholder="请输入入账确认信息（如：已核对应付账款科目）"
              />
            </div>

            <div className="form-group">
              <label>补录备注</label>
              <textarea
                value={supplementRemark}
                onChange={(e) => setSupplementRemark(e.target.value)}
                placeholder="请输入补录备注说明"
                rows={2}
              />
            </div>

            <div className="modal-actions">
              <button
                className="btn btn-secondary"
                onClick={() => setShowSupplementModal(false)}
                disabled={supplementLoading}
              >
                取消
              </button>
              <button
                className="btn btn-warning"
                onClick={handleSupplementSubmit}
                disabled={supplementLoading}
              >
                {supplementLoading ? '提交中...' : '确认补录'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
