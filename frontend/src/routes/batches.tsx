import { createSignal, For, Show, onMount, onCleanup } from "solid-js";
import { useNavigate } from "@solidjs/router";
import Layout from "~/components/Layout";
import { apiRequest, useAuth, onRefresh } from "~/api";

interface BatchItem {
  id: number;
  batch_no: string;
  source: string;
  total_count: number;
  success_count: number;
  failed_count: number;
  imported_by: string;
  imported_at: string;
  remark: string;
  items: any[];
}

export default function Batches() {
  const auth = useAuth();
  const nav = useNavigate();
  const [batches, setBatches] = createSignal<BatchItem[]>([]);
  const [expanded, setExpanded] = createSignal<Set<number>>(new Set());

  onMount(() => {
    if (!auth.user()) {
      nav("/login");
      return;
    }
    load();

    const offRefresh = onRefresh("batches", () => {
      load();
    });

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        load();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    onCleanup(() => {
      offRefresh();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    });
  });

  async function load() {
    const res = await apiRequest<BatchItem[]>("/api/batches");
    if (res.success && res.data) setBatches(res.data);
  }

  function toggleExpand(id: number) {
    const next = new Set(expanded());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setExpanded(next);
  }

  function fmt(s: string) {
    if (!s) return "-";
    try { return new Date(s).toLocaleString("zh-CN"); } catch { return s; }
  }

  return (
    <Layout>
      <h2 class="page-title">导入批次</h2>
      <div class="card">
        <div style="margin-bottom:12px">
          <button class="btn btn-primary" onClick={() => nav("/import")}>新建导入</button>
          <button class="btn" onClick={load} style="margin-left:8px">刷新</button>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width:40px"></th>
              <th>批次号</th>
              <th>来源</th>
              <th>总数</th>
              <th>成功</th>
              <th>失败</th>
              <th>导入人</th>
              <th>导入时间</th>
              <th>备注</th>
            </tr>
          </thead>
          <tbody>
            <For each={batches()}>
              {(b) => (
                <>
                  <tr>
                    <td>
                      <button class="link-btn" onClick={() => toggleExpand(b.id)}>
                        {expanded().has(b.id) ? "▼" : "▶"}
                      </button>
                    </td>
                    <td>
                      <button class="link-btn" onClick={() => nav(`/records?batchNo=${encodeURIComponent(b.batch_no)}`)}>
                        {b.batch_no}
                      </button>
                    </td>
                    <td>{b.source}</td>
                    <td>{b.total_count}</td>
                    <td style="color:#16a34a">{b.success_count}</td>
                    <td style="color:#dc2626">{b.failed_count}</td>
                    <td>{b.imported_by}</td>
                    <td>{fmt(b.imported_at)}</td>
                    <td>{b.remark || "-"}</td>
                  </tr>
                  <Show when={expanded().has(b.id)}>
                    <tr>
                      <td colSpan={9} style="background:#fafbfc; padding:12px">
                        <div style="font-size:12px; font-weight:600; margin-bottom:6px">导入明细（{b.items.length} 条）</div>
                        <table style="font-size:12px">
                          <thead>
                            <tr>
                              <th style="width:50px">#</th>
                              <th>状态</th>
                              <th>记录编号</th>
                              <th>原始数据</th>
                              <th>错误信息</th>
                            </tr>
                          </thead>
                          <tbody>
                            <For each={b.items}>
                              {(it, i) => (
                                <tr>
                                  <td>{i() + 1}</td>
                                  <td>
                                    {it.status === "success" && <span class="status-tag status-reviewed">成功</span>}
                                    {it.status === "failed" && <span class="status-tag status-exception">失败</span>}
                                    {it.status === "duplicate" && <span class="status-tag status-exception">重复</span>}
                                    {it.status === "conflict" && <span class="status-tag status-exception">冲突</span>}
                                  </td>
                                  <td>
                                    <Show when={it.record_id}>
                                      <button class="link-btn" onClick={() => nav(`/records/${it.record_id}`)}>
                                        查看详情
                                      </button>
                                    </Show>
                                  </td>
                                  <td style="max-width:260px">
                                    <span style="color:#6b7280">{it.row_data?.slice(0, 100) || "-"}</span>
                                  </td>
                                  <td style="color:#dc2626">{it.error_message || "-"}</td>
                                </tr>
                              )}
                            </For>
                          </tbody>
                        </table>
                      </td>
                    </tr>
                  </Show>
                </>
              )}
            </For>
          </tbody>
        </table>
        <Show when={batches().length === 0}>
          <div class="empty-state">暂无批次记录</div>
        </Show>
      </div>
    </Layout>
  );
}
