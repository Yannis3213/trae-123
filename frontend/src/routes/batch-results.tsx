import { createSignal, onMount, For, Show } from 'solid-js';
import { api } from '~/lib/api';

export default function BatchResults() {
  const [results, setResults] = createSignal([]);
  const [expanded, setExpanded] = createSignal(new Set());

  const load = async () => {
    try { setResults(await api.getBatchResults()); } catch (e) {}
  };

  onMount(load);

  const toggleExpand = (id) => {
    const s = new Set(expanded());
    if (s.has(id)) s.delete(id); else s.add(id);
    setExpanded(s);
  };

  const totalSuccess = () => results().reduce((s, r) => s + (r.success_count || 0), 0);
  const totalFail = () => results().reduce((s, r) => s + (r.fail_count || 0), 0);

  return (
    <div>
      <div class="stat-grid">
        <div class="stat-card"><div class="stat-num">{results().length}</div><div class="stat-label">批量处理批次</div></div>
        <div class="stat-card"><div class="stat-num" style={{color:'#67c23a'}}>{totalSuccess()}</div><div class="stat-label">累计成功</div></div>
        <div class="stat-card"><div class="stat-num" style={{color:'#f56c6c'}}>{totalFail()}</div><div class="stat-label">累计失败</div></div>
      </div>

      <div class="card">
        <div class="toolbar">
          <div style="flex:1;"><strong>批量处理结果记录</strong></div>
          <button class="btn btn-default" onClick={load}>刷新</button>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width:40px;"></th>
              <th>批次号</th>
              <th>操作类型</th>
              <th>操作人</th>
              <th>总数</th>
              <th>成功</th>
              <th>失败</th>
              <th>处理时间</th>
            </tr>
          </thead>
          <tbody>
            <For each={results()}>{r => (
              <>
                <tr onClick={() => toggleExpand(r.id)} style="cursor:pointer;">
                  <td>{expanded().has(r.id) ? '▼' : '▶'}</td>
                  <td style={{fontFamily:'monospace'}}>{r.batch_no}</td>
                  <td>{r.action_type}</td>
                  <td>{r.operator_name}</td>
                  <td>{r.total_count}</td>
                  <td style={{color:'#67c23a',fontWeight:600}}>{r.success_count}</td>
                  <td style={{color:'#f56c6c',fontWeight:600}}>{r.fail_count}</td>
                  <td>{r.created_at}</td>
                </tr>
                <Show when={expanded().has(r.id) && (r.success_details?.length > 0 || r.fail_details?.length > 0)}>
                  <tr>
                    <td></td>
                    <td colspan="7" style="background:#fafafa;padding:16px;">
                      <Show when={r.success_details?.length > 0}>
                        <div style="color:#67c23a;font-weight:600;margin-bottom:8px;">成功详情（{r.success_details.length}）：</div>
                        <table style="margin-bottom:12px;">
                          <thead>
                            <tr><th>ID</th><th>单号</th><th>下一处理人</th></tr>
                          </thead>
                          <tbody>
                            <For each={r.success_details}>{d => (
                              <tr>
                                <td>{d.id}</td>
                                <td>{d.order_no || '-'}</td>
                                <td>{d.next_handler_name || (d.to_status === '验收通过' ? '无（终态）' : '-')}</td>
                              </tr>
                            )}</For>
                          </tbody>
                        </table>
                      </Show>
                      <Show when={r.fail_details?.length > 0}>
                        <div style="color:#f56c6c;font-weight:600;margin-bottom:8px;">失败详情（{r.fail_details.length}）：</div>
                        <table style="margin-bottom:0;">
                          <thead>
                            <tr><th>ID</th><th>单号</th><th>失败原因</th></tr>
                          </thead>
                          <tbody>
                            <For each={r.fail_details}>{d => (
                              <tr>
                                <td>{d.id}</td>
                                <td>{d.order_no || '-'}</td>
                                <td style={{color:'#f56c6c'}}>{d.reason}</td>
                              </tr>
                            )}</For>
                          </tbody>
                        </table>
                      </Show>
                    </td>
                  </tr>
                </Show>
              </>
            )}</For>
          </tbody>
        </table>
      </div>
    </div>
  );
}
