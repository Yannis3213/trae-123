import { createSignal, createEffect, Show, For } from 'solid-js';
import { useNavigate } from '../lib/router.js';
import { api } from '../lib/api.js';
import Modal from '../components/Modal.jsx';

export default function ComplaintList({ user }) {
  const [list, setList] = createSignal([]);
  const [stats, setStats] = createSignal(null);
  const [total, setTotal] = createSignal(0);
  const [page, setPage] = createSignal(1);
  const [pageSize] = createSignal(20);
  const [loading, setLoading] = createSignal(false);
  const [filters, setFilters] = createSignal({ status: '', keyword: '', is_overdue: '', is_returned: '', has_evidence: '' });
  const [createOpen, setCreateOpen] = createSignal(false);
  const [form, setForm] = createSignal({ customer_name: '', customer_phone: '', complaint_type: '', product_name: '', purchase_date: '', complaint_content: '', amount: 0, evidence_count: 0 });
  const [submitLoading, setSubmitLoading] = createSignal(false);
  const [alert, setAlert] = createSignal({ type: '', msg: '' });
  const navigate = useNavigate();

  const complaintTypes = ['质量问题', '缺斤少两', '服务态度', '过期商品', '价格问题', '异物问题', '配送问题', '退款问题'];

  const loadData = async () => {
    try {
      setLoading(true);
      const [res, st] = await Promise.all([
        api.getComplaints({ ...filters(), page: page(), pageSize: pageSize() }),
        api.getComplaintStats()
      ]);
      setList(res.list);
      setTotal(res.total);
      setStats(st);
    } catch (e) {
      setAlert({ type: 'error', msg: '加载数据失败：' + e.message });
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => { loadData(); }, [page()]);

  const refresh = () => { setPage(1); loadData(); };

  const goDetail = (id) => navigate(`/complaint/${id}`);

  const quickFilter = (key, val) => {
    const nf = { ...filters(), [key]: val };
    setFilters(nf);
    setPage(1);
    setTimeout(loadData, 0);
  };

  const submitCreate = async () => {
    const f = form();
    if (!f.customer_name || !f.customer_phone || !f.complaint_type || !f.product_name || !f.purchase_date || !f.complaint_content) {
      setAlert({ type: 'warning', msg: '请填写所有必填项' });
      return;
    }
    try {
      setSubmitLoading(true);
      await api.createComplaint(f);
      setAlert({ type: 'success', msg: '投诉工单创建成功' });
      setCreateOpen(false);
      setForm({ customer_name: '', customer_phone: '', complaint_type: '', product_name: '', purchase_date: '', complaint_content: '', amount: 0, evidence_count: 0 });
      setTimeout(() => setAlert({ type: '', msg: '' }), 2500);
      loadData();
    } catch (e) {
      setAlert({ type: 'error', msg: e.message });
    } finally {
      setSubmitLoading(false);
    }
  };

  const totalPages = () => Math.max(1, Math.ceil(total() / pageSize()));

  return (
    <div>
      <Show when={alert().msg}>
        <div class={`alert alert-${alert().type}`}>
          <span style="font-weight:600;">
            {alert().type === 'error' ? '❌' : alert().type === 'success' ? '✅' : alert().type === 'warning' ? '⚠️' : 'ℹ️'}
          </span>
          {alert().msg}
        </div>
      </Show>

      <div class="page-header">
        <div>
          <div class="page-title">投诉工单列表</div>
          <div class="page-title-sub">刷新页面后，投诉工单列表、详情、统计和操作记录保持一致</div>
        </div>
        <div class="page-actions">
          <button class="btn btn-secondary btn-sm" onClick={refresh}>🔄 刷新</button>
          {user?.role === 'registrar' && (
            <button class="btn btn-primary btn-sm" onClick={() => setCreateOpen(true)}>➕ 新建投诉工单</button>
          )}
        </div>
      </div>

      {/* 统计卡片 */}
      <Show when={stats()}>
        <div class="stats-grid">
          <div class="stat-card stat-pending" onClick={() => quickFilter('status', '待分派')} style="cursor:pointer;">
            <div class="stat-label">待分派</div>
            <div class="stat-value">{stats().byStatus.pending}</div>
          </div>
          <div class="stat-card stat-transferred" onClick={() => quickFilter('status', '已转办')} style="cursor:pointer;">
            <div class="stat-label">已转办</div>
            <div class="stat-value">{stats().byStatus.transferred}</div>
          </div>
          <div class="stat-card stat-visited" onClick={() => quickFilter('status', '已回访')} style="cursor:pointer;">
            <div class="stat-label">已回访</div>
            <div class="stat-value">{stats().byStatus.visited}</div>
          </div>
          <div class="stat-card stat-overdue" onClick={() => quickFilter('is_overdue', '1')} style="cursor:pointer;">
            <div class="stat-label">逾期工单</div>
            <div class="stat-value">{stats().overdue}</div>
          </div>
          <div class="stat-card stat-returned" onClick={() => quickFilter('is_returned', '1')} style="cursor:pointer;">
            <div class="stat-label">退回补正</div>
            <div class="stat-value">{stats().returned}</div>
          </div>
          <div class="stat-card stat-noevidence" onClick={() => quickFilter('has_evidence', '0')} style="cursor:pointer;">
            <div class="stat-label">缺证据</div>
            <div class="stat-value">{stats().no_evidence}</div>
          </div>
        </div>

        {/* 快捷入口 - 异常场景 */}
        <div class="quick-entries">
          <div class="quick-card" onClick={() => quickFilter('is_returned', '1')}>
            <div class="quick-num" style="color:#9333ea;">{stats().returned}</div>
            <div class="quick-name">🚫 退回补正入口</div>
          </div>
          <div class="quick-card" onClick={() => quickFilter('is_overdue', '1')}>
            <div class="quick-num" style="color:#dc2626;">{stats().overdue}</div>
            <div class="quick-name">⏰ 逾期工单入口</div>
          </div>
          <div class="quick-card" onClick={() => quickFilter('has_evidence', '0')}>
            <div class="quick-num" style="color:#db2777;">{stats().no_evidence}</div>
            <div class="quick-name">📷 缺证据入口</div>
          </div>
          <div class="quick-card" onClick={() => quickFilter('status', '')}>
            <div class="quick-num">{stats().total}</div>
            <div class="quick-name">📋 全部工单</div>
          </div>
        </div>
      </Show>

      <div class="card">
        <div class="filter-bar">
          <div class="filter-item">
            <label class="filter-label">投诉工单号/顾客/商品</label>
            <input
              class="filter-input"
              placeholder="搜索关键字"
              value={filters().keyword}
              onInput={e => setFilters({ ...filters(), keyword: e.target.value })}
              onKeyDown={e => e.key === 'Enter' && (setPage(1), loadData())}
            />
          </div>
          <div class="filter-item">
            <label class="filter-label">状态</label>
            <select class="filter-select" value={filters().status} onChange={e => (setFilters({ ...filters(), status: e.target.value }), setPage(1), setTimeout(loadData, 0))}>
              <option value="">全部状态</option>
              <option value="待分派">待分派</option>
              <option value="已转办">已转办</option>
              <option value="已回访">已回访</option>
            </select>
          </div>
          <div class="filter-item">
            <label class="filter-label">逾期</label>
            <select class="filter-select" value={filters().is_overdue} onChange={e => (setFilters({ ...filters(), is_overdue: e.target.value }), setPage(1), setTimeout(loadData, 0))}>
              <option value="">全部</option>
              <option value="1">已逾期</option>
              <option value="0">未逾期</option>
            </select>
          </div>
          <div class="filter-item">
            <label class="filter-label">退回补正</label>
            <select class="filter-select" value={filters().is_returned} onChange={e => (setFilters({ ...filters(), is_returned: e.target.value }), setPage(1), setTimeout(loadData, 0))}>
              <option value="">全部</option>
              <option value="1">已退回</option>
              <option value="0">未退回</option>
            </select>
          </div>
          <div class="filter-actions">
            <button class="btn btn-sm btn-secondary" onClick={() => (setFilters({ status: '', keyword: '', is_overdue: '', is_returned: '', has_evidence: '' }), setPage(1), setTimeout(loadData, 0))}>重置</button>
            <button class="btn btn-sm btn-primary" onClick={() => (setPage(1), loadData())}>查询</button>
          </div>
        </div>

        <div style="overflow-x:auto;">
          <table class="data-table">
            <thead>
              <tr>
                <th>投诉工单号</th>
                <th>顾客信息</th>
                <th>投诉类型 / 商品</th>
                <th>金额</th>
                <th>证据</th>
                <th>状态</th>
                <th>异常标记</th>
                <th>转办部门</th>
                <th>截止日期</th>
                <th>创建时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <Show when={list().length === 0}>
                <tr>
                  <td colspan="11">
                    <div class="empty-state">
                      <div class="empty-icon">📭</div>
                      <div class="empty-text">暂无投诉工单数据</div>
                    </div>
                  </td>
                </tr>
              </Show>
              <For each={list()}>
                {row => (
                  <tr>
                    <td><span class="complaint-no" onClick={() => goDetail(row.id)}>{row.complaint_no}</span></td>
                    <td>
                      <div style="font-weight:500;">{row.customer_name}</div>
                      <div style="font-size:11px; color:#9ca3af; margin-top:2px;">{row.customer_phone}</div>
                    </td>
                    <td>
                      <div style="font-weight:500;">{row.complaint_type}</div>
                      <div style="font-size:11px; color:#6b7280; margin-top:2px;">{row.product_name}</div>
                    </td>
                    <td>¥{Number(row.amount || 0).toFixed(2)}</td>
                    <td>
                      <span class={`tag ${row.has_evidence === 0 ? 'tag-noevidence' : ''}`} style={row.has_evidence > 0 ? 'background:#ecfdf5;color:#065f46;' : {}}>
                        {row.has_evidence === 0 ? '缺证据' : `${row.evidence_count}份`}
                      </span>
                    </td>
                    <td><span class={`status-badge status-${row.status}`}>{row.status}</span></td>
                    <td>
                      {row.is_overdue === 1 && <span class="tag tag-overdue">逾期</span>}
                      {row.is_returned === 1 && <span class="tag tag-returned">退回补正</span>}
                      {row.exception_reason && !row.is_returned && <span class="tag tag-exception">{row.exception_reason.slice(0, 8)}</span>}
                      {row.is_overdue !== 1 && row.is_returned !== 1 && !row.exception_reason && <span style="color:#9ca3af; font-size:12px;">-</span>}
                    </td>
                    <td>
                      {row.assigned_to || <span style="color:#9ca3af; font-size:12px;">-</span>}
                    </td>
                    <td>
                      <span style={row.is_overdue === 1 ? 'color:#dc2626; font-weight:500;' : 'color:#6b7280;'}>
                        {row.deadline ? row.deadline.slice(0, 10) : '-'}
                      </span>
                    </td>
                    <td style="font-size:12px; color:#9ca3af;">{row.created_at ? row.created_at.slice(0, 16) : '-'}</td>
                    <td>
                      <div class="action-group">
                        <button class="btn btn-sm btn-info" onClick={() => goDetail(row.id)}>详情</button>
                      </div>
                    </td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
        </div>

        <div class="pagination">
          <div class="pagination-info">共 {total()} 条，第 {page()} / {totalPages()} 页</div>
          <div class="pagination-actions">
            <button class="page-btn" disabled={page() <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>上一页</button>
            <For each={Array.from({ length: Math.min(5, totalPages()) }, (_, i) => {
              let start = Math.max(1, page() - 2);
              if (start + 4 > totalPages()) start = Math.max(1, totalPages() - 4);
              return start + i;
            }).filter(n => n <= totalPages())}>
              {n => (
                <button class={`page-btn ${n === page() ? 'active' : ''}`} onClick={() => setPage(n)}>{n}</button>
              )}
            </For>
            <button class="page-btn" disabled={page() >= totalPages()} onClick={() => setPage(p => Math.min(totalPages(), p + 1))}>下一页</button>
          </div>
        </div>
      </div>

      <Modal
        open={createOpen()}
        title="新建投诉工单（投诉登记员）"
        onClose={() => setCreateOpen(false)}
        footer={
          <>
            <button class="btn btn-secondary" onClick={() => setCreateOpen(false)}>取消</button>
            <button class="btn btn-primary" onClick={submitCreate} disabled={submitLoading()}>
              {submitLoading() ? '提交中...' : '创建投诉工单'}
            </button>
          </>
        }
      >
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label">顾客姓名 *</label>
            <input class="form-input" value={form().customer_name} onInput={e => setForm({ ...form(), customer_name: e.target.value })} placeholder="请输入" />
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label">顾客手机号 *</label>
            <input class="form-input" value={form().customer_phone} onInput={e => setForm({ ...form(), customer_phone: e.target.value })} placeholder="11位手机号" />
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label">投诉类型 *</label>
            <select class="form-input" value={form().complaint_type} onChange={e => setForm({ ...form(), complaint_type: e.target.value })}>
              <option value="">请选择</option>
              {complaintTypes.map(t => <option value={t}>{t}</option>)}
            </select>
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label">商品名称 *</label>
            <input class="form-input" value={form().product_name} onInput={e => setForm({ ...form(), product_name: e.target.value })} placeholder="请输入" />
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label">购买日期 *</label>
            <input class="form-input" type="date" value={form().purchase_date} onInput={e => setForm({ ...form(), purchase_date: e.target.value })} />
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label">投诉金额</label>
            <input class="form-input" type="number" step="0.01" value={form().amount} onInput={e => setForm({ ...form(), amount: parseFloat(e.target.value) || 0 })} />
          </div>
          <div class="form-group" style="grid-column: 1 / -1; margin-bottom:0;">
            <label class="form-label">投诉内容 *</label>
            <textarea class="textarea" value={form().complaint_content} onInput={e => setForm({ ...form(), complaint_content: e.target.value })} placeholder="请详细描述投诉内容" />
          </div>
          <div class="form-group" style="grid-column: 1 / -1; margin-bottom:0;">
            <label class="form-label">证据数量</label>
            <input class="form-input" type="number" min="0" value={form().evidence_count} onInput={e => setForm({ ...form(), evidence_count: parseInt(e.target.value) || 0 })} />
          </div>
        </div>
      </Modal>
    </div>
  );
}
