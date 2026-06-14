import { createEffect, createSignal, For, onMount, Show } from "solid-js";
import { useNavigate } from "@solidjs/router";
import { get, getUser, post } from "@/lib/api";
import type {
  BatchProcessResponse,
  DashboardSummary,
  DocDetail,
  DocListResponse,
  EvidenceSummary,
  ProcessDocRequest,
} from "@/lib/types";
import AppLayout from "@/components/AppLayout";
import { StatusTag } from "@/components/StatusTag";

const TABS = ["待确认", "异常", "已复查"];

export default function Workbench() {
  const navigate = useNavigate();
  const [user, setUser] = createSignal<any>(null);
  const [activeTab, setActiveTab] = createSignal("待确认");
  const [keyword, setKeyword] = createSignal("");
  const [page, setPage] = createSignal(1);
  const [pageSize] = createSignal(10);
  const [docs, setDocs] = createSignal<DocDetail[]>([]);
  const [total, setTotal] = createSignal(0);
  const [selected, setSelected] = createSignal<Set<string>>(new Set());
  const [dashboard, setDashboard] = createSignal<DashboardSummary | null>(null);
  const [evidence, setEvidence] = createSignal<EvidenceSummary | null>(null);
  const [showBatchModal, setShowBatchModal] = createSignal(false);
  const [batchAction, setBatchAction] = createSignal("推进");
  const [batchRemark, setBatchRemark] = createSignal("");
  const [batchLoading, setBatchLoading] = createSignal(false);
  const [batchResult, setBatchResult] = createSignal<BatchProcessResponse | null>(null);
  const [showDetailPanel, setShowDetailPanel] = createSignal<string | null>(null);
  const [message, setMessage] = createSignal<{ type: string; text: string } | null>(null);

  onMount(() => {
    const u = getUser();
    if (!u) {
      navigate("/login");
      return;
    }
    setUser(u);
    loadData();
  });

  createEffect(() => {
    if (user()) loadData();
  });

  const loadData = async () => {
    const u = user();
    if (!u) return;

    const [listRes, dashRes, evRes] = await Promise.all([
      get<DocListResponse>(
        `/documents?status=${encodeURIComponent(activeTab())}&keyword=${encodeURIComponent(keyword())}&page=${page()}&page_size=${pageSize()}`
      ),
      get<DashboardSummary>("/dashboard"),
      get<EvidenceSummary>("/evidence"),
    ]);

    if (listRes.code === 0 && listRes.data) {
      setDocs(listRes.data.list);
      setTotal(listRes.data.total);
    }
    if (dashRes.code === 0 && dashRes.data) setDashboard(dashRes.data);
    if (evRes.code === 0 && evRes.data) setEvidence(evRes.data);
  };

  const toggleSelect = (id: string) => {
    const next = new Set(selected());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };

  const toggleSelectAll = () => {
    if (selected().size === docs().length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(docs().map((d) => d.id)));
    }
  };

  const totalPages = () => Math.max(1, Math.ceil(total() / pageSize()));

  const handleBatchProcess = async () => {
    if (selected().size === 0) {
      setMessage({ type: "error", text: "请先选择要批量处理的单据" });
      return;
    }
    setBatchLoading(true);
    setBatchResult(null);

    const items: ProcessDocRequest[] = docs()
      .filter((d) => selected().has(d.id))
      .map((d) => {
        // 批量处理的 action→用户可见目标状态映射
        let target_display_status: string | null = null;
        const a = batchAction();
        if (a === "复核" || a === "复查") target_display_status = "已复查";
        else if (a === "标记异常") target_display_status = "异常";
        else if (a === "解除异常") target_display_status = "待确认";
        else if (a === "补录" || a === "推进" || a === "标记补录" || a === "退回")
          target_display_status = "待确认";
        return {
          doc_id: d.id,
          action: a,
          target_display_status,
          remark: batchRemark() || null,
          version: d.version,
        };
      });

    try {
      const res = await post<BatchProcessResponse>("/documents/batch-process", { items });
      if (res.code === 0 && res.data) {
        setBatchResult(res.data);
        setMessage({
          type: "success",
          text: `批量处理完成：成功 ${res.data.success_count} 条，失败 ${res.data.fail_count} 条`,
        });
        setSelected(new Set());
        loadData();
      } else {
        setMessage({ type: "error", text: res.message || "批量处理失败" });
      }
    } catch (err: any) {
      setMessage({ type: "error", text: err.message || "网络错误" });
    } finally {
      setBatchLoading(false);
    }
  };

  const openDetail = (id: string) => {
    navigate(`/document/${id}`);
  };

  return (
    <AppLayout user={user()}>
      <Show when={message()}>
        <div class={message()?.type === "error" ? "error-message" : "success-message"}>
          {message()?.text}
        </div>
      </Show>

      <div class="stats-cards">
        <div class="stat-card">
          <div class="stat-label">待确认</div>
          <div class="stat-value">{dashboard()?.pending_confirm ?? 0}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">异常</div>
          <div class="stat-value">{dashboard()?.exception ?? 0}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">已复查</div>
          <div class="stat-value">{dashboard()?.reviewed ?? 0}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">逾期</div>
          <div class="stat-value">{dashboard()?.overdue ?? 0}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">缺材料</div>
          <div class="stat-value">{dashboard()?.missing_docs ?? 0}</div>
        </div>
      </div>

      <div class="dashboard-layout">
        <div>
          <div class="panel">
            <div class="panel-title">
              资料年检单队列
              <span class="queue-role-badge">
                {(() => {
                  const r = user()?.role;
                  if (r === "客户经理") return "职责：建单·补录";
                  if (r === "运营主管") return "职责：推进·标记异常·补录";
                  if (r === "支行行长") return "职责：复核·退回";
                  return r || "";
                })()}
              </span>
            </div>

            <div class="tabs">
              <For each={TABS}>
                {(tab) => (
                  <button
                    class={`tab ${activeTab() === tab ? "active" : ""}`}
                    onClick={() => {
                      setActiveTab(tab);
                      setPage(1);
                      setTimeout(loadData, 0);
                    }}
                  >
                    {tab}
                    <Show when={tab === "待确认"}>
                      {"  "}({dashboard()?.pending_confirm ?? 0})
                    </Show>
                    <Show when={tab === "异常"}>
                      {"  "}({dashboard()?.exception ?? 0})
                    </Show>
                    <Show when={tab === "已复查"}>
                      {"  "}({dashboard()?.reviewed ?? 0})
                    </Show>
                  </button>
                )}
              </For>
            </div>

            <div class="toolbar">
              <input
                type="text"
                placeholder="搜索客户名称 / 单据编号 / 客户号"
                value={keyword()}
                onInput={(e) => setKeyword(e.target.value)}
              />
              <button class="btn" onClick={loadData}>
                搜索
              </button>
              <div class="toolbar-spacer" />
              <Show when={selected().size > 0}>
                <button class="btn btn-sm" onClick={() => setSelected(new Set())}>
                  取消选择 ({selected().size})
                </button>
                <button class="btn btn-primary btn-sm" onClick={() => setShowBatchModal(true)}>
                  批量处理
                </button>
              </Show>
              <Show when={user()?.role === "客户经理"}>
                <button class="btn btn-success btn-sm" onClick={() => navigate("/create")}>
                  + 新建年检单
                </button>
              </Show>
            </div>

            <div class="table-container">
              <table class="data-table">
                <thead>
                  <tr>
                    <th style="width:40px">
                      <input
                        type="checkbox"
                        checked={docs().length > 0 && selected().size === docs().length}
                        onChange={toggleSelectAll}
                      />
                    </th>
                    <th>单据编号</th>
                    <th>客户名称</th>
                    <th>客户号</th>
                    <th>资料类型</th>
                    <th>年度</th>
                    <th>状态</th>
                    <th>当前处理人</th>
                    <th>处理角色</th>
                    <th>更新时间</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  <For each={docs()}>
                    {(doc) => (
                      <tr>
                        <td>
                          <input
                            type="checkbox"
                            checked={selected().has(doc.id)}
                            onChange={() => toggleSelect(doc.id)}
                          />
                        </td>
                        <td style="font-weight:600;color:var(--primary)">{doc.doc_no}</td>
                        <td>{doc.customer_name}</td>
                        <td>{doc.customer_no}</td>
                        <td>{doc.doc_type}</td>
                        <td>{doc.doc_year}</td>
                        <td>
                          <StatusTag status={doc.status} overdue={doc.overdue_flag} />
                        </td>
                        <td>{doc.current_handler_name || "-"}</td>
                        <td>{doc.handler_role}</td>
                        <td style="font-size:12px;color:var(--gray-500)">
                          {doc.updated_at.slice(0, 16).replace("T", " ")}
                        </td>
                        <td>
                          <div class="row-actions">
                            <button class="btn btn-sm" onClick={() => openDetail(doc.id)}>
                              详情办理
                            </button>
                            <Show when={doc.missing_docs || (doc.display_status === "待确认" && doc.handler_role === "客户经理")}>
                              <button
                                class="btn btn-warning btn-sm"
                                onClick={() => openDetail(doc.id)}
                              >
                                补录
                              </button>
                            </Show>
                          </div>
                        </td>
                      </tr>
                    )}
                  </For>
                  <Show when={docs().length === 0}>
                    <tr>
                      <td colspan="11" style="text-align:center;padding:40px;color:var(--gray-500)">
                        暂无数据
                      </td>
                    </tr>
                  </Show>
                </tbody>
              </table>
            </div>

            <div class="pagination">
              <div class="pagination-info">
                共 {total()} 条，第 {page()} / {totalPages()} 页
              </div>
              <div class="pagination-buttons">
                <button
                  disabled={page() <= 1}
                  onClick={() => {
                    setPage(page() - 1);
                    setTimeout(loadData, 0);
                  }}
                >
                  上一页
                </button>
                <button
                  disabled={page() >= totalPages()}
                  onClick={() => {
                    setPage(page() + 1);
                    setTimeout(loadData, 0);
                  }}
                >
                  下一页
                </button>
              </div>
            </div>
          </div>
        </div>

        <div class="side-panel">
          <div class="panel">
            <div class="panel-title">
              证据摘要
              <span style="font-size:12px;color:var(--gray-500);font-weight:400;margin-left:8px">
                （当前角色：{user()?.role}）
              </span>
            </div>
            <div
              class="evidence-card"
            >
              <div class="evidence-card-header">
                <span class="evidence-card-title">📄 对公资料</span>
                <span class="evidence-card-count">{evidence()?.corporate_docs ?? 0}</span>
              </div>
              <div class="evidence-card-desc">客户提交的对公基础资料档案</div>
              <Show when={(evidence()?.corporate_doc_list ?? []).length > 0}>
                <div class="evidence-doc-list">
                  <For each={evidence()?.corporate_doc_list ?? []}>
                    {(d) => (
                      <div
                        class="evidence-doc-link"
                        onClick={() => openDetail(d.doc_id)}
                      >
                        <span>{d.doc_no}</span>
                        <span style="color:var(--gray-500);font-size:11px">{d.customer_name}</span>
                      </div>
                    )}
                  </For>
                </div>
              </Show>
            </div>
            <div style="height:12px" />
            <div
              class="evidence-card"
            >
              <div class="evidence-card-header">
                <span class="evidence-card-title">⏰ 年检提醒</span>
                <span class="evidence-card-count">{evidence()?.annual_reminders ?? 0}</span>
              </div>
              <div class="evidence-card-desc">已下发的年检逾期提醒与通知书</div>
              <Show when={(evidence()?.annual_reminder_list ?? []).length > 0}>
                <div class="evidence-doc-list">
                  <For each={evidence()?.annual_reminder_list ?? []}>
                    {(d) => (
                      <div
                        class="evidence-doc-link"
                        onClick={() => openDetail(d.doc_id)}
                      >
                        <span>{d.doc_no}</span>
                        <span style="color:var(--gray-500);font-size:11px">{d.customer_name}</span>
                      </div>
                    )}
                  </For>
                </div>
              </Show>
            </div>
            <div style="height:12px" />
            <div
              class="evidence-card"
            >
              <div class="evidence-card-header">
                <span class="evidence-card-title">📋 补正归档</span>
                <span class="evidence-card-count">{evidence()?.correction_archives ?? 0}</span>
              </div>
              <div class="evidence-card-desc">退回补正材料及审核意见书</div>
              <Show when={(evidence()?.correction_archive_list ?? []).length > 0}>
                <div class="evidence-doc-list">
                  <For each={evidence()?.correction_archive_list ?? []}>
                    {(d) => (
                      <div
                        class="evidence-doc-link"
                        onClick={() => openDetail(d.doc_id)}
                      >
                        <span>{d.doc_no}</span>
                        <span style="color:var(--gray-500);font-size:11px">{d.customer_name}</span>
                      </div>
                    )}
                  </For>
                </div>
              </Show>
            </div>
          </div>

          <div class="panel">
            <div class="panel-title">操作说明</div>
            <div style="font-size:12px;color:var(--gray-500);line-height:1.8">
              <p>📌 <b>客户经理</b>：建单、补录材料</p>
              <p>📌 <b>运营主管</b>：推进、标记异常、标记补录</p>
              <p>📌 <b>支行行长</b>：复核、复查、退回</p>
              <p style="margin-top:8px;color:var(--danger)">
                ⚠️ 逾期或缺材料的单据继续留在待处理列表
              </p>
            </div>
          </div>
        </div>
      </div>

      <Show when={showBatchModal()}>
        <div class="modal-backdrop" onClick={() => setShowBatchModal(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <div class="modal-title">批量处理 ({selected().size} 条)</div>
              <button class="modal-close" onClick={() => setShowBatchModal(false)}>
                ×
              </button>
            </div>

            <div class="form-group">
              <label>操作动作</label>
              <select value={batchAction()} onInput={(e) => setBatchAction(e.target.value)}>
                <Show when={user()?.role === "运营主管"}>
                  <option value="推进">推进</option>
                  <option value="标记异常">标记异常</option>
                  <option value="标记补录">标记补录</option>
                </Show>
                <Show when={user()?.role === "支行行长"}>
                  <option value="复核">复核通过</option>
                  <option value="复查">复查通过</option>
                  <option value="退回">退回</option>
                </Show>
                <Show when={user()?.role === "客户经理"}>
                  <option value="补录">补录提交</option>
                </Show>
              </select>
            </div>

            <div class="form-group">
              <label>备注说明</label>
              <textarea
                rows={3}
                value={batchRemark()}
                onInput={(e) => setBatchRemark(e.target.value)}
                placeholder="选填：填写批量处理备注"
              />
            </div>

            <Show when={batchResult()}>
              <div class="batch-result-panel">
                <div class="batch-summary">
                  <div class="batch-summary-item">
                    <span>总数</span>
                    <strong>{batchResult()?.total}</strong>
                  </div>
                  <div class="batch-summary-item" style="color:var(--success)">
                    <span>成功</span>
                    <strong>{batchResult()?.success_count}</strong>
                  </div>
                  <div class="batch-summary-item" style="color:var(--danger)">
                    <span>失败</span>
                    <strong>{batchResult()?.fail_count}</strong>
                  </div>
                </div>
                <div style="max-height:200px;overflow-y:auto">
                  <For each={batchResult()?.items}>
                    {(item) => (
                      <div class="batch-item-result">
                        <span>{item.doc_no}</span>
                        <span class={item.success ? "batch-item-success" : "batch-item-fail"}>
                          {item.success ? "✓ 成功" : `✗ 失败：${item.reason}`}
                        </span>
                      </div>
                    )}
                  </For>
                </div>
              </div>
            </Show>

            <div class="modal-footer">
              <button class="btn" onClick={() => setShowBatchModal(false)}>
                关闭
              </button>
              <Show when={!batchResult()}>
                <button
                  class="btn btn-primary"
                  onClick={handleBatchProcess}
                  disabled={batchLoading()}
                >
                  {batchLoading() ? "处理中..." : "确认批量处理"}
                </button>
              </Show>
            </div>
          </div>
        </div>
      </Show>
    </AppLayout>
  );
}
