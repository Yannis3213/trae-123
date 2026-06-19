import { useNavigate, useParams } from "@solidjs/router";
import { Component, createResource, createSignal, For, Show } from "solid-js";
import { Layout } from "../components/Layout";
import { api, BatchImportRecord, formatDate, getUser } from "../lib/api";

const BatchAuditListPage: Component = () => {
  const nav = useNavigate();
  const user = getUser();
  const [refresh, setRefresh] = createSignal(0);
  const [selected, setSelected] = createSignal<string | null>(null);

  const [records] = createResource(
    () => refresh(),
    async () => {
      if (!user) return [];
      const r = await api.listBatchRecords();
      return r.code === 0 ? (r.data || []) : [];
    }
  );

  const [detail] = createResource(
    () => selected(),
    async (id) => {
      if (!id) return null;
      const r = await api.getBatchDetail(id);
      return r.code === 0 ? r.data : null;
    }
  );

  return (
    <Layout>
      <div class="page-title">🧾 批量审计记录 · 查询入口</div>
      <div class="alert-box alert-info">
        说明：此页保留所有批量导入记录，可查看每次导入的<strong>总数 / 成功 / 失败</strong>，
        展开可查看每条记录的<strong>失败原因</strong>和对应的<strong>线索编号</strong>，
        便于追溯审计责任。
      </div>

      <div class="card">
        <div class="card-title">批量导入记录
          <span style={{ marginLeft: "auto" }}>
            <button class="btn btn-outline btn-sm" onClick={() => setRefresh(refresh() + 1)}>🔄 刷新</button>
            <button class="btn btn-primary btn-sm" style={{ marginLeft: 8 }} onClick={() => nav("/batch")}>去批量导入 →</button>
          </span>
        </div>
        <div class="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>批次ID</th>
                <th>文件名</th>
                <th>操作人</th>
                <th>总数</th>
                <th>成功</th>
                <th>失败</th>
                <th>导入时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <For each={records()}>
                {(r: BatchImportRecord) => (
                  <tr class={r.failed_count > 0 ? "row-warn" : ""}>
                    <td style={{ fontFamily: "monospace", fontSize: 12 }}>{r.id.slice(0, 12)}...</td>
                    <td>{r.filename}</td>
                    <td>{r.operator_name} ({r.operator_id})</td>
                    <td style={{ fontWeight: 600 }}>{r.total_count}</td>
                    <td><span class="badge badge-green">{r.success_count}</span></td>
                    <td>
                      <span class={`badge ${r.failed_count > 0 ? "badge-red" : "badge-gray"}`}>{r.failed_count}</span>
                    </td>
                    <td>{formatDate(r.created_at)}</td>
                    <td>
                      <button class={`btn btn-sm ${selected() === r.id ? "btn-primary" : "btn-outline"}`}
                        onClick={() => setSelected(selected() === r.id ? null : r.id)}>
                        {selected() === r.id ? "收起" : "查看明细"}
                      </button>
                    </td>
                  </tr>
                )}
              </For>
              <Show when={(records() || []).length === 0}>
                <tr>
                  <td colspan="8"><div class="empty-state">暂无批量导入记录</div></td>
                </tr>
              </Show>
            </tbody>
          </table>
        </div>
      </div>

      <Show when={selected() && detail()}>
        <div class="card">
          <div class="card-title">
            批次明细 · {detail()!.record?.filename || selected()}
            <span style={{ marginLeft: 12 }}>
              总数 <span class="badge badge-blue">{detail()!.record?.total_count || 0}</span>
              成功 <span class="badge badge-green">{detail()!.record?.success_count || 0}</span>
              失败 <span class="badge badge-red">{detail()!.record?.failed_count || 0}</span>
            </span>
          </div>
          <div class="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>行号</th>
                  <th>线索编号</th>
                  <th>结果</th>
                  <th>错误消息（如失败）</th>
                  <th>处理时间</th>
                </tr>
              </thead>
              <tbody>
                <For each={detail()!.items || []}>
                  {(it: any) => (
                    <tr class={!it.success ? "row-warn" : ""}>
                      <td style={{ fontWeight: 600 }}>#{it.row_index}</td>
                      <td>{it.clue_no || "-"}</td>
                      <td>
                        <span class={`badge ${it.success ? "badge-green" : "badge-red"}`}>
                          {it.success ? "✅ 入库成功" : "❌ 校验失败"}
                        </span>
                      </td>
                      <td style={{ color: "#b91c1c" }}>{it.error_message || "-"}</td>
                      <td>{formatDate(it.created_at)}</td>
                    </tr>
                  )}
                </For>
              </tbody>
            </table>
          </div>
        </div>
      </Show>

      <Show when={selected() && !detail()}>
        <div class="empty-state">加载批次明细中...</div>
      </Show>
    </Layout>
  );
};

export default BatchAuditListPage;
