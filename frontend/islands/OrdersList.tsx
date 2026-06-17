import { useSignal, computed } from "@preact/signals";
import { useEffect } from "preact/hooks";
import type { PartsOrder, User, BatchProcessResponse, BatchResultItem, LatestOutcomeSummary } from "../types.ts";
import { STATUS_COLORS, WARNING_COLORS, WARNING_LABELS, ROLE_LABELS, OUTCOME_REASON_LABELS, OUTCOME_REASON_FILTERS, OUTCOME_TYPE_LABELS } from "../types.ts";
import { listPartsOrders, batchProcess, createPartsOrder, fetchOutcomeSummary } from "../api.ts";

function getUser(): User | null {
  try {
    const s = localStorage.getItem("current_user");
    return s ? JSON.parse(s) : null;
  } catch { return null; }
}

function showToast(msg: string, type: "success" | "error" | "info" = "info") {
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2800);
}

export default function OrdersList() {
  const orders = useSignal<PartsOrder[]>([]);
  const outcomeSummaries = useSignal<Record<string, LatestOutcomeSummary>>({});
  const loading = useSignal(true);
  const statusFilter = useSignal("");
  const failureFilter = useSignal("");
  const user = useSignal<User | null>(getUser());
  const selected = useSignal<Map<string, number>>(new Map());
  const showCreate = useSignal(false);
  const showBatchResult = useSignal(false);
  const batchResult = useSignal<BatchProcessResponse | null>(null);
  const lastFailures = useSignal<Map<string, BatchResultItem>>(new Map());

  const formTitle = useSignal("");
  const formCustomer = useSignal("");
  const formAddress = useSignal("");
  const formDevice = useSignal("");
  const formParts = useSignal("");
  const formQty = useSignal(1);
  const formNote = useSignal("");
  const formPriority = useSignal("normal");

  async function load() {
    loading.value = true;
    try {
      const params: Record<string, string> = {};
      if (statusFilter.value) params.status = statusFilter.value;
      const resp = await listPartsOrders(params);
      if (resp.success && resp.data) {
        orders.value = resp.data;
        const ids = resp.data.map(o => o.id);
        if (ids.length > 0) {
          try {
            const sr = await fetchOutcomeSummary(ids);
            if (sr.success && sr.data) outcomeSummaries.value = sr.data;
          } catch (_e) { /* ignore */ }
        }
      }
    } finally {
      loading.value = false;
    }
  }

  useEffect(() => {
    load();
    const handler = () => { user.value = getUser(); selected.value = new Map(); };
    window.addEventListener("user-changed", handler);
    return () => window.removeEventListener("user-changed", handler);
  }, []);

  useEffect(() => { load(); }, [statusFilter]);

  function toggleSelect(id: string, version: number) {
    const s = new Map(selected.value);
    if (s.has(id)) s.delete(id); else s.set(id, version);
    selected.value = s;
  }

  function toggleSelectAll() {
    if (selected.value.size === visibleOrders.value.length) {
      selected.value = new Map();
    } else {
      const s = new Map<string, number>();
      visibleOrders.value.forEach(o => s.set(o.id, o.version));
      selected.value = s;
    }
  }

  const visibleOrders = computed(() => {
    const ff = failureFilter.value;
    if (!ff) return orders.value;
    return orders.value.filter(o => {
      const sum = outcomeSummaries.value[o.id];
      if (ff === "no_failure") {
        return !sum || !sum.last_failure_code;
      }
      return sum?.last_failure_code === ff;
    });
  });

  function getRoleActions(): { action: string; label: string; cls: string }[] {
    const role = user.value?.role || "";
    if (role === "dispatcher") {
      return [
        { action: "process", label: "批量调度处理", cls: "btn-primary" },
        { action: "complete", label: "批量完成并转复核", cls: "btn-success" },
      ];
    }
    if (role === "service_manager" || role === "reviewer") {
      return [
        { action: "return", label: "批量退回补正", cls: "btn-warning" },
        { action: "approve", label: "批量复核通过", cls: "btn-success" },
      ];
    }
    if (role === "customer_service") {
      return [
        { action: "correct", label: "批量补正更新", cls: "btn-primary" },
      ];
    }
    return [];
  }

  async function doBatch(action: string) {
    if (selected.value.size === 0) {
      showToast("请先选择要处理的申请单", "error");
      return;
    }
    const items: { id: string; version: number }[] = [];
    selected.value.forEach((version, id) => items.push({ id, version }));
    const remark = prompt("输入备注（可选）：") || undefined;
    const resp = await batchProcess(items, action, remark);
    if (resp.success && resp.data) {
      const d: BatchProcessResponse = resp.data;
      batchResult.value = d;
      showBatchResult.value = true;
      // 把失败条目挂到 lastFailures，列表行显示
      const m = new Map<string, BatchResultItem>();
      d.results.forEach(r => { if (!r.success) m.set(r.id, r); });
      lastFailures.value = m;
      showToast(
        `批量处理完成：成功 ${d.success_count} 条，失败 ${d.failed_count} 条`,
        d.failed_count === 0 ? "success" : "info"
      );
      selected.value = new Map();
      load();
    } else {
      showToast(resp.message || "批量处理失败", "error");
    }
  }

  async function doCreate() {
    if (!formTitle.value || !formParts.value) {
      showToast("标题和备件名称必填", "error");
      return;
    }
    const resp = await createPartsOrder({
      title: formTitle.value,
      customer_name: formCustomer.value,
      service_address: formAddress.value,
      device_model: formDevice.value,
      parts_name: formParts.value,
      parts_quantity: formQty.value,
      repair_note: formNote.value,
      priority: formPriority.value,
      description: formNote.value,
    });
    if (resp.success) {
      showToast("备件申请单创建成功", "success");
      showCreate.value = false;
      resetForm();
      load();
    } else {
      showToast(resp.message || "创建失败", "error");
    }
  }

  function resetForm() {
    formTitle.value = ""; formCustomer.value = ""; formAddress.value = "";
    formDevice.value = ""; formParts.value = ""; formQty.value = 1;
    formNote.value = ""; formPriority.value = "normal";
  }

  const canCreate = user.value?.role === "customer_service";
  const actions = getRoleActions();

  return (
    <div>
      <div class="filter-bar">
        <span style={{ fontSize: 13, color: "#64748b" }}>状态筛选：</span>
        <select value={statusFilter.value} onChange={e => statusFilter.value = (e.target as HTMLSelectElement).value}>
          <option value="">全部</option>
          <option value="待签收">待签收</option>
          <option value="异常回传">异常回传</option>
          <option value="签收完成">签收完成</option>
        </select>
        <span style={{ fontSize: 13, color: "#64748b", marginLeft: 16 }}>失败回执类型：</span>
        <select value={failureFilter.value} onChange={e => failureFilter.value = (e.target as HTMLSelectElement).value}
                style={{ minWidth: 170 }}>
          {OUTCOME_REASON_FILTERS.map(f => (
            <option key={f.key} value={f.key}>{f.label}</option>
          ))}
        </select>
        <div style={{ flex: 1 }}></div>
        {canCreate && (
          <button class="btn btn-primary" onClick={() => { resetForm(); showCreate.value = true; }}>
            + 新建备件申请单
          </button>
        )}
      </div>

      {selected.value.size > 0 && actions.length > 0 && (
        <div class="action-bar">
          <div class="info">已选择 <b>{selected.value.size}</b> 条申请单</div>
          {actions.map(a => (
            <button key={a.action} class={`btn ${a.cls}`} onClick={() => doBatch(a.action)}>
              {a.label}
            </button>
          ))}
          <button class="btn btn-sm" onClick={() => selected.value = new Map()}>取消选择</button>
        </div>
      )}

      <div class="card">
        <div class="card-body" style={{ padding: 0 }}>
          {loading.value ? (
            <div class="empty-state">加载中...</div>
          ) : (
            <table class="data-table">
              <thead>
                <tr>
                  <th class="checkbox-cell">
                    {actions.length > 0 && (
                      <input
                        type="checkbox"
                        checked={selected.value.size === visibleOrders.value.length && visibleOrders.value.length > 0}
                        onChange={toggleSelectAll}
                      />
                    )}
                  </th>
                  <th>预警</th>
                  <th>单号</th>
                  <th>标题</th>
                  <th>客户</th>
                  <th>备件</th>
                  <th>状态</th>
                  <th style={{ color: "#1d4ed8" }}>📌 版本</th>
                  <th style={{ color: "#92400e" }}>👤 当前处理人</th>
                  <th style={{ color: "#b91c1c" }}>📋 最近回执</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {visibleOrders.value.map(o => {
                  const sum = outcomeSummaries.value[o.id];
                  const tempFail = lastFailures.value.get(o.id);
                  const hasSummaryFail = !!sum?.last_failure_code;
                  return (
                    <>
                  <tr key={o.id}>
                    <td class="checkbox-cell">
                      {actions.length > 0 && (
                        <input
                          type="checkbox"
                          checked={selected.value.has(o.id)}
                          onChange={() => toggleSelect(o.id, o.version)}
                        />
                      )}
                    </td>
                    <td>
                      <span class={`warning-tag ${WARNING_COLORS[o.warning_level] || ""}`}>
                        {WARNING_LABELS[o.warning_level] || o.warning_level}
                      </span>
                    </td>
                    <td style={{ fontFamily: "monospace" }}>{o.order_no}</td>
                    <td>
                      <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                        <span>{o.title}</span>
                        {sum && sum.total_count > 0 && (
                          <span style={{ fontSize: 11, color: "#64748b" }}>
                            ✅ {sum.success_count} · ❌ {sum.failure_count} · 共 {sum.total_count} 条回执
                          </span>
                        )}
                      </div>
                    </td>
                    <td>{o.customer_name || "-"}</td>
                    <td>{o.parts_name || "-"} x{o.parts_quantity}</td>
                    <td>
                      <span class={`status-tag ${STATUS_COLORS[o.status] || ""}`}>
                        {o.status}
                      </span>
                    </td>
                    <td style={{ fontFamily: "monospace", fontWeight: 600, color: "#1d4ed8" }}>v{o.version}</td>
                    <td style={{ fontWeight: 500, color: "#92400e" }}>{o.current_handler}</td>
                    <td>
                      {hasSummaryFail ? (
                        <span title={sum!.last_failure_reason}
                          style={{
                            display: "inline-block", padding: "2px 8px", fontSize: 11,
                            background: "#fee2e2", color: "#b91c1c",
                            borderRadius: 4, fontWeight: 600, whiteSpace: "nowrap"
                          }}>
                          {OUTCOME_REASON_LABELS[sum!.last_failure_code!] || sum!.last_failure_code}
                          {sum!.last_batch_id ? " 🗂" : ""}
                        </span>
                      ) : tempFail ? (
                        <span title={tempFail.reason}
                          style={{
                            display: "inline-block", padding: "2px 8px", fontSize: 11,
                            background: "#fff7ed", color: "#c2410c",
                            borderRadius: 4, fontWeight: 600, whiteSpace: "nowrap"
                          }}>
                          ⚡ {OUTCOME_REASON_LABELS[tempFail.reason_code || ""] || "批量失败"}
                        </span>
                      ) : sum && sum.success_count > 0 ? (
                        <span style={{ fontSize: 11, color: "#047857" }}>
                          ✅ {sum.success_count} 次成功
                        </span>
                      ) : (
                        <span style={{ fontSize: 11, color: "#94a3b8" }}>— 无回执</span>
                      )}
                    </td>
                    <td>
                      <a class="order-link" href={`/orders/${o.id}${hasSummaryFail ? "#outcomes" : ""}`}>
                        {hasSummaryFail ? "查看回执" : "查看 / 处理"}
                      </a>
                    </td>
                  </tr>
                  {(hasSummaryFail || tempFail) && (() => {
                    const code = sum?.last_failure_code || tempFail?.reason_code;
                    const reason = sum?.last_failure_reason || tempFail?.reason;
                    const operator = sum?.last_failure_operator;
                    const operation = sum?.last_failure_operation;
                    const at = sum?.last_failure_at;
                    const batchId = sum?.last_batch_id;
                    const isPersistent = hasSummaryFail;
                    return (
                      <tr key={o.id + "-fail"} style={{ background: isPersistent ? "#fef2f2" : "#fff7ed" }}>
                        <td></td>
                        <td colSpan={10} style={{ padding: "8px 14px", fontSize: 12 }}>
                          <span style={{
                            display: "inline-block", padding: "2px 8px", marginRight: 8,
                            background: "#fee2e2", color: "#dc2626", borderRadius: 4, fontWeight: 600
                          }}>
                            {OUTCOME_REASON_LABELS[code || ""] || "操作失败"}
                          </span>
                          {operation && (
                            <span style={{ color: "#475569", marginRight: 10 }}>
                              操作：<b>{OUTCOME_TYPE_LABELS[operation] || operation}</b>
                            </span>
                          )}
                          {operator && (
                            <span style={{ color: "#475569", marginRight: 10 }}>
                              操作人：<b>{operator}</b>
                            </span>
                          )}
                          <span style={{ color: "#b91c1c" }}>{reason}</span>
                          {batchId && (
                            <span style={{ marginLeft: 10, fontFamily: "monospace", fontSize: 11, color: "#6366f1" }}>
                              🗂 {batchId}
                            </span>
                          )}
                          {at && (
                            <span style={{ marginLeft: 10, color: "#94a3b8", fontSize: 11 }}>
                              {at.replace("T", " ").replace("Z", "")}
                            </span>
                          )}
                          <a href={`/orders/${o.id}#outcomes`}
                             style={{ marginLeft: 10, color: "#1d4ed8", textDecoration: "underline" }}>
                            查看回执详情 →
                          </a>
                          {!isPersistent && tempFail && (
                            <button
                              onClick={() => {
                                const m = new Map(lastFailures.value);
                                m.delete(o.id);
                                lastFailures.value = m;
                              }}
                              style={{
                                marginLeft: 10, background: "none", border: "none",
                                color: "#94a3b8", cursor: "pointer", fontSize: 14
                              }}
                              title="忽略本次临时失败"
                            >×</button>
                          )}
                        </td>
                      </tr>
                    );
                  })()}
                  </>
                );})}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {showCreate.value && (
        <div class="modal-mask" onClick={e => { if (e.target === e.currentTarget) showCreate.value = false; }}>
          <div class="modal">
            <div class="modal-header">
              <h3>新建备件申请单（客服专员）</h3>
              <button class="close-x" onClick={() => showCreate.value = false}>×</button>
            </div>
            <div class="modal-body">
              <div class="form-grid">
                <div class="form-item full">
                  <label>申请单标题 *</label>
                  <input type="text" value={formTitle.value} onInput={e => formTitle.value = (e.target as HTMLInputElement).value} placeholder="如：月底备件申请-北京朝阳区空调维修" />
                </div>
                <div class="form-item">
                  <label>客户姓名</label>
                  <input type="text" value={formCustomer.value} onInput={e => formCustomer.value = (e.target as HTMLInputElement).value} />
                </div>
                <div class="form-item">
                  <label>设备型号</label>
                  <input type="text" value={formDevice.value} onInput={e => formDevice.value = (e.target as HTMLInputElement).value} />
                </div>
                <div class="form-item full">
                  <label>服务地址</label>
                  <input type="text" value={formAddress.value} onInput={e => formAddress.value = (e.target as HTMLInputElement).value} />
                </div>
                <div class="form-item">
                  <label>备件名称 *</label>
                  <input type="text" value={formParts.value} onInput={e => formParts.value = (e.target as HTMLInputElement).value} />
                </div>
                <div class="form-item">
                  <label>数量</label>
                  <input type="text" value={String(formQty.value)} onInput={e => formQty.value = parseInt((e.target as HTMLInputElement).value) || 1} />
                </div>
                <div class="form-item">
                  <label>优先级</label>
                  <select class="form-input" value={formPriority.value} onInput={e => formPriority.value = (e.target as HTMLSelectElement).value}>
                    <option value="normal">普通</option>
                    <option value="urgent">紧急</option>
                    <option value="low">低</option>
                  </select>
                </div>
                <div class="form-item full">
                  <label>维修说明</label>
                  <textarea rows={3} value={formNote.value} onInput={e => formNote.value = (e.target as HTMLTextAreaElement).value} />
                </div>
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn" onClick={() => showCreate.value = false}>取消</button>
              <button class="btn btn-primary" onClick={doCreate}>提交创建</button>
            </div>
          </div>
        </div>
      )}

      {showBatchResult.value && batchResult.value && (
        <div class="modal-mask" onClick={e => { if (e.target === e.currentTarget) showBatchResult.value = false; }}>
          <div class="modal" style={{ width: 680, maxHeight: "80vh", overflowY: "auto" }}>
            <div class="modal-header">
              <h3>批量处理结果</h3>
              <button class="close-x" onClick={() => showBatchResult.value = false}>×</button>
            </div>
            <div class="modal-body">
              <div class="stats-grid" style={{ gridTemplateColumns: "repeat(3, 1fr)", marginBottom: 16 }}>
                <div class="stat-card">
                  <div class="label">处理总数</div>
                  <div class="value">{batchResult.value.total}</div>
                </div>
                <div class="stat-card success">
                  <div class="label">成功</div>
                  <div class="value">{batchResult.value.success_count}</div>
                </div>
                <div class="stat-card danger">
                  <div class="label">失败</div>
                  <div class="value">{batchResult.value.failed_count}</div>
                </div>
              </div>

              {batchResult.value.success_count > 0 && (
                <div style={{ marginBottom: 16 }}>
                  <h4 style={{ margin: "0 0 8px 0", fontSize: 14, color: "#059669" }}>✅ 成功项</h4>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {batchResult.value.results.filter(r => r.success).map(r => (
                      <div key={r.id} style={{ padding: "8px 12px", background: "#ecfdf5", borderRadius: 6, fontSize: 13 }}>
                        <span style={{ fontFamily: "monospace" }}>{r.order_no}</span>
                        <span style={{ marginLeft: 8, color: "#64748b" }}>{r.id}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {batchResult.value.failed_count > 0 && (
                <div>
                  <h4 style={{ margin: "0 0 8px 0", fontSize: 14, color: "#dc2626" }}>❌ 失败项（按原因分类）</h4>
                  {["evidence_insufficient", "permission_denied", "version_conflict", "status_conflict", "db_error", "not_found"].map(code => {
                    const items = batchResult.value!.results.filter(r => !r.success && r.reason_code === code);
                    if (items.length === 0) return null;
                    const label: Record<string, string> = {
                      evidence_insufficient: "📭 证据不足",
                      permission_denied: "🚫 越权操作",
                      version_conflict: "🔄 旧版本冲突",
                      status_conflict: "⚠️ 状态冲突",
                      db_error: "💾 数据库错误",
                      not_found: "❓ 单据不存在",
                    };
                    return (
                      <div key={code} style={{ marginBottom: 12 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: "#334155", marginBottom: 4 }}>
                          {label[code] || code} ({items.length} 条)
                        </div>
                        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                          {items.map(r => (
                            <div key={r.id} style={{ padding: "8px 12px", background: "#fef2f2", borderRadius: 6, fontSize: 12 }}>
                              <div>
                                <span style={{ fontFamily: "monospace", fontWeight: 500 }}>{r.order_no}</span>
                                <span style={{ marginLeft: 8, color: "#94a3b8" }}>{r.id}</span>
                              </div>
                              <div style={{ color: "#dc2626", marginTop: 2 }}>{r.reason}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <div class="modal-footer">
              <button class="btn btn-primary" onClick={() => showBatchResult.value = false}>知道了</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
