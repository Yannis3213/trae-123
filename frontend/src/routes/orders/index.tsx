import { component$, useStore, useTask$, $, useSignal, useVisibleTask$ } from "@builder.io/qwik";
import { useNavigate } from "@builder.io/qwik-city";
import {
  apiCall,
  getCurrentUser,
  setCurrentUser,
  UserInfo,
  getRoleName,
  statusBadge,
  verifyBadge,
  fmtDate,
  fmtMoney,
  ORDER_STATUS,
  STAGES,
  API_BASE,
} from "~/api";

interface RouteQ {
  id: string;
  route_name: string;
  departure_date: string;
  return_date: string;
  total_amount: number;
  verification_status: string;
}
interface TravelOrder {
  id: string;
  order_no: string;
  status: string;
  current_stage: string;
  created_at: string;
  created_by: string;
  assigned_to: string;
  exception_reason: string;
  route_quotation: RouteQ | null;
}

interface AllUser {
  id: string;
  username: string;
  role: string;
  real_name: string;
}

export default component$(() => {
  const nav = useNavigate();
  const user = useSignal<UserInfo | null>(null);
  const orders = useSignal<TravelOrder[]>([]);
  const users = useSignal<AllUser[]>([]);
  const selected = useStore<Set<string>>(new Set());
  const filters = useStore({
    status: "",
    stage: "",
    route_name: "",
  });
  const ui = useStore({
    loading: false,
    showCreate: false,
    showAssign: false,
    showException: null as string | null,
    showClose: null as string | null,
    assignUserId: "",
    exceptionReason: "",
    closeReason: "",
    toast: "",
  });
  // 模拟角色切换（方便演示）
  const simulatedRole = useSignal<string>("");

  const newOrder = useStore({
    route_name: "",
    departure_date: "",
    return_date: "",
    adult_price: 2000,
    child_price: 1200,
    adult_count: 2,
    child_count: 0,
    quotation_desc: "",
    evidence_urls: "",
    remark: "",
  });

  const effectiveUser = $(() => {
    if (!user.value) return null;
    if (!simulatedRole.value) return user.value;
    return { ...user.value, role: simulatedRole.value };
  });

  const showToast = (msg: string) => {
    ui.toast = msg;
    setTimeout(() => (ui.toast = ""), 2600);
  };

  useVisibleTask$(async () => {
    const u = getCurrentUser();
    if (!u) {
      nav("/");
      return;
    }
    user.value = u;
    await loadOrders();
    await loadUsers();
  });

  const loadOrders = $(async () => {
    ui.loading = true;
    try {
      const params = new URLSearchParams();
      if (filters.status) params.set("status", filters.status);
      if (filters.stage) params.set("stage", filters.stage);
      if (filters.route_name) params.set("route_name", filters.route_name);
      const qs = params.toString() ? "?" + params.toString() : "";
      const list = await apiCall<TravelOrder[]>("/api/orders/" + qs);
      orders.value = list || [];
    } catch (e: any) {
      showToast("⚠️ 加载失败: " + e.message);
    } finally {
      ui.loading = false;
    }
  });

  const loadUsers = $(async () => {
    try {
      users.value = (await apiCall<AllUser[]>("/api/users")) || [];
    } catch {}
  });

  const toggleSelect = (id: string) => {
    if (selected.has(id)) selected.delete(id);
    else selected.add(id);
  };
  const toggleAll = () => {
    if (selected.size === orders.value.length) selected.clear();
    else orders.value.forEach((o) => selected.add(o.id));
  };

  const canCreate = () => {
    const eu = effectiveUser();
    return eu?.role === "planner";
  };
  const canAssign = () => {
    const eu = effectiveUser();
    return eu?.role === "operator" && selected.size > 0;
  };
  const canBatchAdvance = () => {
    const eu = effectiveUser();
    return eu?.role === "operator" && selected.size > 0;
  };

  const doCreate = $(async () => {
    if (!newOrder.route_name) { showToast("请填写线路名称"); return; }
    try {
      const eu = effectiveUser();
      await apiCall("/api/orders/", {
        method: "POST",
        body: JSON.stringify({
          ...newOrder,
          evidence_urls: newOrder.evidence_urls ? newOrder.evidence_urls.split(/[,，\s]+/).filter(Boolean) : [],
          created_by: eu?.id,
        }),
      });
      ui.showCreate = false;
      showToast("✅ 订单创建成功");
      loadOrders();
    } catch (e: any) {
      showToast("❌ 创建失败: " + e.message);
    }
  });

  const doAssign = $(async () => {
    if (!ui.assignUserId) { showToast("请选择处理人"); return; }
    try {
      const eu = effectiveUser();
      await apiCall("/api/orders/assign", {
        method: "POST",
        body: JSON.stringify({
          order_ids: Array.from(selected),
          assigned_to: ui.assignUserId,
          operator: eu?.id,
        }),
      });
      ui.showAssign = false;
      ui.assignUserId = "";
      selected.clear();
      showToast("✅ 派发成功");
      loadOrders();
    } catch (e: any) {
      showToast("❌ 派发失败: " + e.message);
    }
  });

  const doBatchAdvance = $(async () => {
    try {
      const eu = effectiveUser();
      const results = await apiCall<any[]>("/api/orders/batch-advance", {
        method: "POST",
        body: JSON.stringify({
          order_ids: Array.from(selected),
          operator: eu?.id,
        }),
      });
      const ok = results.filter((r) => r.status === "success").length;
      const fail = results.filter((r) => r.status === "failed").length;
      selected.clear();
      showToast(`✅ 推进完成：成功${ok}个，失败${fail}个`);
      loadOrders();
    } catch (e: any) {
      showToast("❌ 推进失败: " + e.message);
    }
  });

  const doException = $(async () => {
    if (!ui.showException || !ui.exceptionReason) { showToast("请填写异常说明"); return; }
    try {
      const eu = effectiveUser();
      await apiCall(`/api/orders/${ui.showException}/exception`, {
        method: "POST",
        body: JSON.stringify({ exception_reason: ui.exceptionReason, operator: eu?.id }),
      });
      ui.showException = null;
      ui.exceptionReason = "";
      showToast("✅ 已记录异常");
      loadOrders();
    } catch (e: any) {
      showToast("❌ 操作失败: " + e.message);
    }
  });

  const doClose = $(async () => {
    if (!ui.showClose || !ui.closeReason) { showToast("请填写关闭原因"); return; }
    try {
      const eu = effectiveUser();
      await apiCall(`/api/orders/${ui.showClose}/close`, {
        method: "POST",
        body: JSON.stringify({ close_reason: ui.closeReason, operator: eu?.id }),
      });
      ui.showClose = null;
      ui.closeReason = "";
      showToast("✅ 已关闭订单");
      loadOrders();
    } catch (e: any) {
      showToast("❌ 操作失败: " + e.message);
    }
  });

  const logout = () => {
    setCurrentUser(null);
    nav("/");
  };

  const stageProgress = (order: TravelOrder) => {
    const s = order.current_stage;
    return [
      { name: "线路报价", done: true, active: s === "线路报价" },
      { name: "报名确认", done: STAGES.indexOf(s) >= 1, active: s === "报名确认" },
      { name: "出团审核", done: STAGES.indexOf(s) >= 2 || order.status === "已关闭", active: s === "出团审核" },
    ];
  };

  const kpi = () => {
    const total = orders.value.length;
    const pending = orders.value.filter((o) => o.status === "待派发").length;
    const processing = orders.value.filter((o) => o.status === "处理中").length;
    const closed = orders.value.filter((o) => o.status === "已关闭").length;
    return [
      { label: "订单总数", value: total, cls: "blue" },
      { label: "待派发", value: pending, cls: "amber" },
      { label: "处理中", value: processing, cls: "blue" },
      { label: "已关闭", value: closed, cls: "green" },
    ];
  };

  if (!user.value) {
    return <div style={{ padding: 40, textAlign: "center" }}>加载中...</div>;
  }

  const userName = users.value.find((u) => u.id === user.value?.id)?.real_name || user.value.real_name;

  return (
    <div>
      <div class="header-bar">
        <h1>🌏 旅行社-历史记录追溯旅游订单 · 处理工作台</h1>
        <div class="user-panel">
          <div class="role-switch" style={{ background: "rgba(255,255,255,0.2)", marginRight: 8 }}>
            {[
              { r: user.value.role, n: "当前" },
              { r: "planner", n: "计调" },
              { r: "guide_chief", n: "导游" },
              { r: "operator", n: "运营" },
            ].map((x, i) => (
              <button
                key={i}
                class={(i === 0 && !simulatedRole.value) || simulatedRole.value === x.r ? "active" : ""}
                style={{ color: (i === 0 && !simulatedRole.value) || simulatedRole.value === x.r ? "var(--primary)" : "#fff", opacity: (i === 0 && !simulatedRole.value) || simulatedRole.value === x.r ? 1 : 0.75 }}
                onClick$={() => (simulatedRole.value = i === 0 ? "" : x.r)}
                title={i === 0 ? `当前：${userName}（${getRoleName(user.value.role)}）` : `模拟：${getRoleName(x.r)}`}
              >
                {x.n}
              </button>
            ))}
          </div>
          <div class="user-info">
            <span>👤 {userName}</span>
            <span class="badge" style={{ background: "rgba(255,255,255,0.25)", color: "#fff" }}>
              {getRoleName(simulatedRole.value || user.value.role)}
            </span>
          </div>
          <button class="btn btn-sm" onClick$={logout}>退出</button>
        </div>
      </div>

      <div class="container">
        <div class="kpi-row">
          {kpi().map((k, i) => (
            <div key={i} class={`kpi-card ${k.cls}`}>
              <div class="kpi-label">{k.label}</div>
              <div class="kpi-value">{k.value}</div>
            </div>
          ))}
        </div>

        <div class="filter-bar">
          <div class="filter-group">
            <label>订单状态</label>
            <select bind:value={filters.status} onChange$={loadOrders}>
              <option value="">全部</option>
              {ORDER_STATUS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div class="filter-group">
            <label>当前阶段</label>
            <select bind:value={filters.stage} onChange$={loadOrders}>
              <option value="">全部</option>
              {STAGES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div class="filter-group">
            <label>线路名称（按线索筛选）</label>
            <input
              type="text"
              placeholder="如：云南、三亚..."
              value={filters.route_name}
              onInput$={(e: any) => (filters.route_name = e.target.value)}
              onKeyDown$={(e: any) => e.key === "Enter" && loadOrders()}
            />
          </div>
          <div class="filter-group">
            <label>&nbsp;</label>
            <div style={{ display: "flex", gap: 8 }}>
              <button class="btn btn-primary btn-sm" onClick$={loadOrders}>🔍 查询</button>
              <button
                class="btn btn-sm"
                onClick$={() => {
                  filters.status = "";
                  filters.stage = "";
                  filters.route_name = "";
                  loadOrders();
                }}
              >重置</button>
            </div>
          </div>
        </div>

        <div class="toolbar">
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {canCreate() && (
              <button class="btn btn-primary" onClick$={() => (ui.showCreate = true)}>
                ➕ 新建订单（线路报价）
              </button>
            )}
            {canAssign() && (
              <button class="btn btn-warning" onClick$={() => (ui.showAssign = true)}>
                📋 派发 ({selected.size})
              </button>
            )}
            {canBatchAdvance() && (
              <button class="btn btn-success" onClick$={doBatchAdvance}>
                ⏭️ 批量推进 ({selected.size})
              </button>
            )}
            {selected.size > 0 && (
              <button class="btn btn-sm" onClick$={() => selected.clear()}>取消选择</button>
            )}
          </div>
          <div class="spacer"></div>
          {selected.size > 0 && <span class="selected-counter">已选 {selected.size} 项</span>}
        </div>

        <div class="card">
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead>
                <tr>
                  <th style={{ width: 40 }}>
                    <input
                      type="checkbox"
                      checked={orders.value.length > 0 && selected.size === orders.value.length}
                      onChange$={toggleAll}
                    />
                  </th>
                  <th>订单号</th>
                  <th>线路名称</th>
                  <th>出发/返程</th>
                  <th>报价金额</th>
                  <th>当前阶段</th>
                  <th>线路报价</th>
                  <th>报名确认</th>
                  <th>出团审核</th>
                  <th>状态</th>
                  <th>创建时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {orders.value.length === 0 && (
                  <tr>
                    <td colSpan={12}>
                      <div class="empty-state">
                        📭 {ui.loading ? "加载中..." : "暂无订单数据"}
                      </div>
                    </td>
                  </tr>
                )}
                {orders.value.map((o) => {
                  const s = statusBadge(o.status);
                  const q = o.route_quotation;
                  const vStatus = (stageName: string, order: TravelOrder) => {
                    if (stageName === "线路报价") return order.route_quotation?.verification_status || "待核验";
                    if (stageName === "报名确认") {
                      if (STAGES.indexOf(order.current_stage) < 1) return "-";
                      return "待核验";
                    }
                    if (stageName === "出团审核") {
                      if (STAGES.indexOf(order.current_stage) < 2) return "-";
                      return "待核验";
                    }
                    return "待核验";
                  };
                  return (
                    <tr key={o.id} style={o.exception_reason ? { background: "#fff7ed" } : undefined}>
                      <td>
                        <input
                          type="checkbox"
                          checked={selected.has(o.id)}
                          onChange$={() => toggleSelect(o.id)}
                        />
                      </td>
                      <td class="fw-600 text-primary">{o.order_no}</td>
                      <td>
                        <div class="fw-600">{q?.route_name || "-"}</div>
                        {o.exception_reason && (
                          <div class="text-danger text-sm">⚠️ {o.exception_reason}</div>
                        )}
                      </td>
                      <td class="text-sm text-muted">
                        <div>{q?.departure_date || "-"}</div>
                        <div>至 {q?.return_date || "-"}</div>
                      </td>
                      <td class="fw-600">{fmtMoney(q?.total_amount || 0)}</td>
                      <td>
                        <div style={{ display: "flex", gap: 3 }}>
                          {stageProgress(o).map((p, i) => (
                            <div
                              key={i}
                              title={p.name}
                              style={{
                                width: 22, height: 22, borderRadius: "50%",
                                display: "flex", alignItems: "center", justifyContent: "center",
                                fontSize: 11, fontWeight: 700, color: "#fff",
                                background: p.active ? "#1e40af" : p.done ? "#16a34a" : "#d1d5db",
                              }}
                            >{i + 1}</div>
                          ))}
                        </div>
                        <div class="text-sm text-muted mt-2">{o.current_stage}</div>
                      </td>
                      <td>
                        {(() => { const b = verifyBadge(vStatus("线路报价", o)); return b.txt === "-" ? "-" : <span class={`badge ${b.cls}`}>{b.txt}</span>; })()}
                      </td>
                      <td>
                        {(() => { const ss = STAGES.indexOf(o.current_stage) < 1 ? "-" : "已提交"; return ss === "-" ? "-" : <span class="badge badge-cyan">{ss}</span>; })()}
                      </td>
                      <td>
                        {(() => { const ss = STAGES.indexOf(o.current_stage) < 2 ? "-" : "已提交"; return ss === "-" ? "-" : <span class="badge badge-cyan">{ss}</span>; })()}
                      </td>
                      <td><span class={`badge ${s.cls}`}>{s.txt}</span></td>
                      <td class="text-sm text-muted">{fmtDate(o.created_at)}</td>
                      <td>
                        <div class="action-links">
                          <button onClick$={() => nav(`/orders/${o.id}`)}>详情</button>
                          {effectiveUser()?.role === "operator" && o.status !== "已关闭" && (
                            <button class="danger" onClick$={() => { ui.showClose = o.id; ui.closeReason = ""; }}>关闭</button>
                          )}
                          {(effectiveUser()?.role === "operator" || effectiveUser()?.role === "guide_chief") && o.status !== "已关闭" && (
                            <button class="warn" onClick$={() => { ui.showException = o.id; ui.exceptionReason = ""; }}>异常</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div style={{ marginTop: 20, padding: "12px 16px", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: 8, fontSize: 13, color: "#92400e" }}>
          💡 <strong>使用提示：</strong>
          顶部角色切换条可模拟不同角色体验；
          <strong>计调专员</strong>可创建订单和补正各阶段；
          <strong>导游主管</strong>可办理报名确认和出团审核；
          <strong>运营负责人</strong>可派发、复核、批量推进和关闭订单。
        </div>
      </div>

      {/* 新建 */}
      {ui.showCreate && (
        <div class="modal-backdrop" onClick$={() => (ui.showCreate = false)}>
          <div class="modal" onClick$={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h3>➕ 创建订单（线路报价）</h3>
              <button class="modal-close" onClick$={() => (ui.showCreate = false)}>×</button>
            </div>
            <div class="modal-body">
              <div class="grid-2">
                <div class="form-row">
                  <label>线路名称 *</label>
                  <input type="text" placeholder="如：云南昆大丽6日5晚游" bind:value={newOrder.route_name} />
                </div>
                <div class="form-row">
                  <label>出发日期</label>
                  <input type="date" bind:value={newOrder.departure_date} />
                </div>
                <div class="form-row">
                  <label>返程日期</label>
                  <input type="date" bind:value={newOrder.return_date} />
                </div>
                <div class="form-row"></div>
                <div class="form-row">
                  <label>成人单价（元）</label>
                  <input type="number" bind:value={newOrder.adult_price} />
                </div>
                <div class="form-row">
                  <label>儿童单价（元）</label>
                  <input type="number" bind:value={newOrder.child_price} />
                </div>
                <div class="form-row">
                  <label>成人数量</label>
                  <input type="number" bind:value={newOrder.adult_count} />
                </div>
                <div class="form-row">
                  <label>儿童数量</label>
                  <input type="number" bind:value={newOrder.child_count} />
                </div>
              </div>
              <div class="form-row">
                <label>线路说明</label>
                <textarea bind:value={newOrder.quotation_desc} placeholder="行程特色、包含项目等"></textarea>
              </div>
              <div class="form-row">
                <label>证据链接（多个用逗号分隔）</label>
                <input type="text" bind:value={newOrder.evidence_urls} placeholder="/evidence/x1.pdf, /evidence/x2.jpg" />
              </div>
              <div class="form-row">
                <label>备注</label>
                <textarea bind:value={newOrder.remark}></textarea>
              </div>
              <div style={{ background: "#eff6ff", padding: "10px 14px", borderRadius: 6, fontSize: 13, color: "#1e40af" }}>
                预估总价：<strong>{fmtMoney(newOrder.adult_price * newOrder.adult_count + newOrder.child_price * newOrder.child_count)}</strong>
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn" onClick$={() => (ui.showCreate = false)}>取消</button>
              <button class="btn btn-primary" onClick$={doCreate}>创建订单</button>
            </div>
          </div>
        </div>
      )}

      {/* 派发 */}
      {ui.showAssign && (
        <div class="modal-backdrop" onClick$={() => (ui.showAssign = false)}>
          <div class="modal" onClick$={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h3>📋 批量派发订单（{selected.size}个）</h3>
              <button class="modal-close" onClick$={() => (ui.showAssign = false)}>×</button>
            </div>
            <div class="modal-body">
              <div class="form-row">
                <label>指定处理人 *</label>
                <select bind:value={ui.assignUserId}>
                  <option value="">请选择...</option>
                  {users.value.filter((u) => u.role === "guide_chief").map((u) => (
                    <option key={u.id} value={u.id}>{u.real_name}（{u.username}）</option>
                  ))}
                </select>
                <div class="form-row-help">派发后订单将进入「处理中」状态</div>
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn" onClick$={() => (ui.showAssign = false)}>取消</button>
              <button class="btn btn-warning" onClick$={doAssign}>确认派发</button>
            </div>
          </div>
        </div>
      )}

      {/* 异常 */}
      {ui.showException && (
        <div class="modal-backdrop" onClick$={() => (ui.showException = null)}>
          <div class="modal" onClick$={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h3>⚠️ 标记异常</h3>
              <button class="modal-close" onClick$={() => (ui.showException = null)}>×</button>
            </div>
            <div class="modal-body">
              <div class="form-row">
                <label>异常原因说明 *</label>
                <textarea bind:value={ui.exceptionReason} placeholder="请描述异常情况，如：客户临时取消、资料缺失等"></textarea>
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn" onClick$={() => (ui.showException = null)}>取消</button>
              <button class="btn btn-warning" onClick$={doException}>确认提交</button>
            </div>
          </div>
        </div>
      )}

      {/* 关闭 */}
      {ui.showClose && (
        <div class="modal-backdrop" onClick$={() => (ui.showClose = null)}>
          <div class="modal" onClick$={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h3>🏁 关闭订单</h3>
              <button class="modal-close" onClick$={() => (ui.showClose = null)}>×</button>
            </div>
            <div class="modal-body">
              <div class="form-row">
                <label>关闭原因 *</label>
                <textarea bind:value={ui.closeReason} placeholder="关闭原因将沉淀至台账"></textarea>
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn" onClick$={() => (ui.showClose = null)}>取消</button>
              <button class="btn btn-danger" onClick$={doClose}>确认关闭</button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {ui.toast && (
        <div style={{
          position: "fixed", top: 24, left: "50%", transform: "translateX(-50%)", zIndex: 1000,
          background: "#111827", color: "#fff", padding: "12px 24px", borderRadius: 8,
          boxShadow: "0 8px 24px rgba(0,0,0,0.25)", fontSize: 14, fontWeight: 500,
        }}>
          {ui.toast}
        </div>
      )}
    </div>
  );
});
