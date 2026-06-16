import { createSignal, createEffect, Show, For } from 'solid-js';
import { useNavigate } from '../lib/router.js';
import { api } from '../lib/api.js';

export default function BatchList({ user }) {
  const navigate = useNavigate();
  const [list, setList] = createSignal([]);
  const [total, setTotal] = createSignal(0);
  const [page, setPage] = createSignal(1);
  const [pageSize] = createSignal(20);
  const [loading, setLoading] = createSignal(false);
  const [detail, setDetail] = createSignal(null);
  const [detailLoading, setDetailLoading] = createSignal(false);
  const [filter, setFilter] = createSignal({ status: '' });

  const loadList = async () => {
    try {
      setLoading(true);
      const res = await api.getBatchList({ page: page(), pageSize: pageSize() });
      setList(res.list);
      setTotal(res.total);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => loadList());

  const loadDetail = async (id) => {
    try {
      setDetailLoading(true);
      const res = await api.getBatch(id);
      setDetail(res);
    } catch (e) {
      alert('加载失败：' + e.message);
    } finally {
      setDetailLoading(false);
    }
  };

  const totalPages = () => Math.max(1, Math.ceil(total() / pageSize()));

  const d = () => detail();
  const successList = () => d()?.details?.filter(r => r.success === 1) || [];
  const failList = () => d()?.details?.filter(r => r.success === 0) || [];

  const goComplaint = (id) => navigate(`/complaint/${id}`);

  return (
    <div>
      <div class="page-header">
        <div>
          <div class="page-title">批量结果 / 批量审计</div>
          <div class="page-title-sub">生鲜超市导入投诉工单后，部分成功、失败原因和批量审计查询入口</div>
        </div>
        <div class="page-actions">
          {user?.role === 'registrar' && (
            <button class="btn btn-primary btn-sm" onClick={() => navigate('/batch/import')}>📥 去批量导入</button>
          )}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">批量导入记录</div>
          <div class="action-group">
            <button class="btn btn-sm btn-secondary" onClick={loadList}>🔄 刷新</button>
          </div>
        </div>
        <div style="overflow-x:auto;">
          <table class="data-table">
            <thead>
              <tr>
                <th>批次号</th>
                <th>文件名</th>
                <th>导入人</th>
                <th>总数</th>
                <th>成功</th>
                <th>失败</th>
                <th>成功率</th>
                <th>导入时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <Show when={list().length === 0 && !loading()}>
                <tr><td colspan="9"><div class="empty-state"><div class="empty-icon">📭</div><div class="empty-text">暂无批量导入记录</div></div></td></tr>
              </Show>
              <For each={list()}>
                {b => (
                  <tr>
                    <td><span class="complaint-no" onClick={() => loadDetail(b.id)} style="cursor:pointer;">{b.batch_no}</span></td>
                    <td>{b.filename}</td>
                    <td>{b.imported_by_name || '-'}</td>
                    <td style="font-weight:600;">{b.total_count}</td>
                    <td style="color:#059669; font-weight:600;">{b.success_count}</td>
                    <td style="color:#dc2626; font-weight:600;">{b.fail_count}</td>
                    <td>
                      <span class="tag" style={b.success_count === b.total_count
                        ? 'background:#d1fae5; color:#065f46;'
                        : b.fail_count > 0
                          ? 'background:#fef3c7; color:#92400e;'
                          : {}}>
                        {b.total_count > 0 ? Math.round(b.success_count / b.total_count * 100) : 0}%
                      </span>
                    </td>
                    <td style="font-size:12px; color:#9ca3af;">{b.created_at ? b.created_at.slice(0, 19).replace('T', ' ') : '-'}</td>
                    <td>
                      <button class="btn btn-sm btn-info" onClick={() => loadDetail(b.id)}>查看详情</button>
                    </td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
        </div>

        <div class="pagination">
          <div class="pagination-info">共 {total()} 条</div>
          <div class="pagination-actions">
            <button class="page-btn" disabled={page() <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>上一页</button>
            <button class="page-btn active">{page()}</button>
            <button class="page-btn" disabled={page() >= totalPages()} onClick={() => setPage(p => p + 1)}>下一页</button>
          </div>
        </div>
      </div>

      <Show when={d()}>
        <div class="card" style="margin-top:20px;">
          <div class="card-header">
            <div class="card-title">
              批次详情 <span class="complaint-no" style="margin-left:8px;">{d().batch.batch_no}</span>
              <span style="font-weight:400; font-size:13px; color:#6b7280; margin-left:12px;">
                成功 {successList().length} · 失败 {failList().length} · 总计 {d().batch.total_count}
              </span>
            </div>
            <div class="action-group">
              <button class="btn btn-sm btn-secondary" onClick={() => setDetail(null)}>✕ 关闭</button>
            </div>
          </div>

          <div class="card-body">
            <div class="batch-summary">
              <div class="batch-stat">
                <span class="batch-stat-num">{d().batch.filename}</span>
                <span class="batch-stat-label">文件名</span>
              </div>
              <div class="batch-stat">
                <span class="batch-stat-num">{d().batch.imported_by_name || '-'}</span>
                <span class="batch-stat-label">导入人</span>
              </div>
              <div class="batch-stat">
                <span class="batch-stat-num" style="color:#059669;">{d().batch.success_count}</span>
                <span class="batch-stat-label">成功数</span>
              </div>
              <div class="batch-stat">
                <span class="batch-stat-num" style="color:#dc2626;">{d().batch.fail_count}</span>
                <span class="batch-stat-label">失败数</span>
              </div>
            </div>
          </div>

          <Show when={successList().length > 0}>
            <div class="card-header" style="background:#ecfdf5;">
              <div class="card-title" style="color:#065f46;">✅ 成功导入记录（{successList().length}）</div>
            </div>
            <div style="overflow-x:auto;">
              <table class="data-table">
                <thead>
                  <tr><th>行号</th><th>投诉工单号</th><th>顾客</th><th>当前状态</th><th>操作</th></tr>
                </thead>
                <tbody>
                  <For each={successList()}>
                    {r => (
                      <tr>
                        <td>{r.row_number}</td>
                        <td>{r.complaint_no ? <span class="complaint-no">{r.complaint_no}</span> : '-'}</td>
                        <td>{r.customer_name || '-'}</td>
                        <td>{r.status ? <span class={`status-badge status-${r.status}`}>{r.status}</span> : '-'}</td>
                        <td>
                          {r.complaint_id && <button class="btn btn-sm btn-info" onClick={() => goComplaint(r.complaint_id)}>查看工单</button>}
                        </td>
                      </tr>
                    )}
                  </For>
                </tbody>
              </table>
            </div>
          </Show>

          <Show when={failList().length > 0}>
            <div class="card-header" style="background:#fef2f2;">
              <div class="card-title" style="color:#991b1b;">❌ 失败导入记录 / 失败原因（{failList().length}）</div>
            </div>
            <div style="overflow-x:auto;">
              <table class="data-table">
                <thead>
                  <tr><th>行号</th><th>失败原因</th><th>原始数据</th></tr>
                </thead>
                <tbody>
                  <For each={failList()}>
                    {r => (
                      <tr>
                        <td>{r.row_number}</td>
                        <td style="color:#991b1b;">{r.error_message || '-'}</td>
                        <td style="font-size:12px; color:#6b7280; max-width:300px; overflow:hidden; text-overflow:ellipsis;">
                          {r.raw_data || '-'}
                        </td>
                      </tr>
                    )}
                  </For>
                </tbody>
              </table>
            </div>
          </Show>
        </div>
      </Show>
    </div>
  );
}
