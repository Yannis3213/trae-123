import { createSignal, createEffect, Show, For } from 'solid-js';
import { useNavigate } from '../lib/router.js';
import { api } from '../lib/api.js';

export default function AuditTrail({ user }) {
  const navigate = useNavigate();
  const [list, setList] = createSignal([]);
  const [total, setTotal] = createSignal(0);
  const [page, setPage] = createSignal(1);
  const [pageSize] = createSignal(50);
  const [loading, setLoading] = createSignal(false);
  const [filters, setFilters] = createSignal({
    start_date: '', end_date: '', action: '', username: ''
  });

  const loadList = async () => {
    try {
      setLoading(true);
      const params = {
        page: page(),
        pageSize: pageSize(),
        start_date: filters().start_date || undefined,
        end_date: filters().end_date || undefined,
        action: filters().action || undefined,
        username: filters().username || undefined
      };
      const res = await api.getAudits(params);
      setList(res.list);
      setTotal(res.total);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => loadList());

  const totalPages = () => Math.max(1, Math.ceil(total() / pageSize()));

  const goComplaint = (id) => id && navigate(`/complaint/${id}`);

  const actionFilter = ['批量导入创建', '手动创建', '投诉登记完成', '发起补正', '补正完成',
    '退回补正', '转办办理', '办理通过', '办理核验通过', '办理中',
    '回访归档', '系统标记', '尝试办理'];

  return (
    <div>
      <div class="page-header">
        <div>
          <div class="page-title">审计轨迹</div>
          <div class="page-title-sub">投诉工单全流程操作记录与审计查询</div>
        </div>
        <div class="page-actions">
          <button class="btn btn-secondary btn-sm" onClick={loadList}>🔄 刷新</button>
        </div>
      </div>

      <div class="card">
        <div class="filter-bar">
          <div class="filter-item">
            <label class="filter-label">开始日期</label>
            <input class="filter-input" type="date" value={filters().start_date}
              onInput={e => setFilters({ ...filters(), start_date: e.target.value })} />
          </div>
          <div class="filter-item">
            <label class="filter-label">结束日期</label>
            <input class="filter-input" type="date" value={filters().end_date}
              onInput={e => setFilters({ ...filters(), end_date: e.target.value })} />
          </div>
          <div class="filter-item">
            <label class="filter-label">操作类型</label>
            <select class="filter-select" value={filters().action}
              onChange={e => setFilters({ ...filters(), action: e.target.value })}>
              <option value="">全部操作</option>
              {actionFilter.map(a => <option value={a}>{a}</option>)}
            </select>
          </div>
          <div class="filter-item">
            <label class="filter-label">操作人</label>
            <input class="filter-input" placeholder="搜索用户名或姓名" value={filters().username}
              onInput={e => setFilters({ ...filters(), username: e.target.value })} />
          </div>
          <div class="filter-actions">
            <button class="btn btn-sm btn-secondary" onClick={() => {
              setFilters({ start_date: '', end_date: '', action: '', username: '' });
              setPage(1);
              setTimeout(loadList, 0);
            }}>重置</button>
            <button class="btn btn-sm btn-primary" onClick={() => { setPage(1); loadList(); }}>查询</button>
          </div>
        </div>

        <div style="overflow-x:auto;">
          <table class="data-table">
            <thead>
              <tr>
                <th>时间</th>
                <th>操作人</th>
                <th>角色</th>
                <th>操作类型</th>
                <th>关联工单</th>
                <th>状态变更</th>
                <th>详细说明</th>
              </tr>
            </thead>
            <tbody>
              <Show when={list().length === 0 && !loading()}>
                <tr><td colspan="7"><div class="empty-state"><div class="empty-icon">📜</div><div class="empty-text">暂无审计记录</div></div></td></tr>
              </Show>
              <For each={list()}>
                {a => (
                  <tr>
                    <td style="font-size:12px; color:#6b7280; white-space:nowrap;">
                      {a.created_at ? a.created_at.slice(0, 19).replace('T', ' ') : '-'}
                    </td>
                    <td>
                      <div style="font-weight:500;">{a.operator_name || a.username || '-'}</div>
                      <div style="font-size:11px; color:#9ca3af;">{a.username === 'system' ? '系统' : a.username}</div>
                    </td>
                    <td>
                      {a.username === 'registrar' && <span class="tag" style="background:#dbeafe; color:#1e40af;">投诉登记员</span>}
                      {a.username === 'supervisor' && <span class="tag" style="background:#fef3c7; color:#92400e;">投诉审核主管</span>}
                      {a.username === 'reviewer' && <span class="tag" style="background:#d1fae5; color:#065f46;">生鲜超市复核负责人</span>}
                      {a.username === 'system' && <span class="tag" style="background:#f3f4f6; color:#374151;">系统</span>}
                      {a.username && !['registrar','supervisor','reviewer','system'].includes(a.username) && (
                        <span class="tag" style="background:#f3f4f6; color:#374151;">{a.username}</span>
                      )}
                    </td>
                    <td style="font-weight:500;">{a.action}</td>
                    <td>
                      {a.complaint_no
                        ? <span class="link-text complaint-no" onClick={() => goComplaint(a.complaint_id)}>{a.complaint_no}</span>
                        : <span style="color:#9ca3af;">-</span>}
                    </td>
                    <td>
                      {a.old_status || a.new_status ? (
                        <div style="font-size:12px;">
                          <span class={`status-badge status-${a.old_status}`} style={!a.old_status ? {display:'none'} : {}}>{a.old_status}</span>
                          <span style="margin: 0 6px; color:#9ca3af;">→</span>
                          <span class={`status-badge status-${a.new_status}`}>{a.new_status}</span>
                        </div>
                      ) : <span style="color:#9ca3af;">-</span>}
                    </td>
                    <td style="font-size:12px; color:#6b7280; max-width:360px;">
                      {a.detail || '-'}
                    </td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
        </div>

        <div class="pagination">
          <div class="pagination-info">共 {total()} 条操作记录</div>
          <div class="pagination-actions">
            <button class="page-btn" disabled={page() <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>上一页</button>
            <button class="page-btn active">{page()}</button>
            <button class="page-btn" disabled={page() >= totalPages()} onClick={() => setPage(p => p + 1)}>下一页</button>
          </div>
        </div>
      </div>
    </div>
  );
}
