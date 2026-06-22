import { component$, useStore, $, useSignal, useVisibleTask$ } from "@builder.io/qwik";
import { useNavigate } from "@builder.io/qwik-city";
import {
  apiCall,
  getCurrentUser,
  setCurrentUser,
  setSimulatedRole,
  getEffectiveRole,
  getSimulatedRole,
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
interface StageVerify {
  verification_status?: string;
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
  enrollment_confirm?: StageVerify | null;
  departure_review?: StageVerify | null;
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
  const selected = useStore<{ ids: Set<string> }>({ ids: new Set() });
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
    simulatedRole: "",
  });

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

  const showToast = $((msg: string) => {
    ui.toast = msg;
    setTimeout(() => (ui.toast = ""), 2600);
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

  const switchRole = $((role: string) => {
    ui.simulatedRole = role;
    setSimulatedRole(role);
    // 切换角色后刷新按钮显示状态
    user.value = { ...(user.value as any) };
  });

  useVisibleTask$(async () => {
    const u = getCurrentUser();
    if (!u) {
      nav("/");
      return;
    }
    user.value = u;
    ui.simulatedRole = getSimulatedRole();
    await loadOrders();
    await loadUsers();
  });

  const toggleSelect = $((id: string) => {
    if (selected.ids.has(id)) selected.ids.delete(id);
    else selected.ids.add(id);
    orders.value = [...orders.value];
  });

  const toggleAll = $(() => {
    if (selected.ids.size === orders.value.length) {
      selected.ids.clear();
    } else {
      orders.value.forEach((o) => selected.ids.add(o.id));
    }
    orders.value = [...orders.value];
  });

  const canCreate = () => getEffectiveRole() === "planner";
  const canAssign = () =>
    getEffectiveRole() === "operator" && selected.ids.size > 0;
  const canBatchAdvance = () =>
    getEffectiveRole() === "operator" && selected.ids.size > 0;

  const doCreate = $(async () => {
    if (!newOrder.route_name) {
      showToast("请填写线路名称");
      return;
    }
    try {
      const u = getCurrentUser();
      await apiCall("/api/orders/", {
        method: "POST",
        body: JSON.stringify({
          route_name: newOrder.route_name,
          departure_date: newOrder.departure_date,
          return_date: newOrder.return_date,
          adult_price: Number(newOrder.adult_price),
          child_price: Number(newOrder.child_price),
          adult_count: Number(newOrder.adult_count),
          child_count: Number(newOrder.child_count),
          quotation_desc: newOrder.quotation_desc,
          evidence_urls: newOrder.evidence_urls
            ? newOrder.evidence_urls.split(/[,，\s]+/).filter(Boolean)
            : [],
          remark: newOrder.remark,
          created_by: u?.id,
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
    if (!ui.assignUserId) {
      showToast("请选择处理人");
      return;
    }
    try {
      const u = getCurrentUser();
      await apiCall("/api/orders/assign", {
        method: "POST",
        body: JSON.stringify({
          order_ids: Array.from(selected.ids),
          assigned_to: ui.assignUserId,
          operator: u?.id,
        }),
      });
      ui.showAssign = false;
      ui.assignUserId = "";
      selected.ids.clear();
      showToast("✅ 派发成功");
      loadOrders();
    } catch (e: any) {
      showToast("❌ 派发失败: " + e.message);
    }
  });

  const doBatchAdvance = $(async () => {
    try {
      const u = getCurrentUser();
      const results = await apiCall<any[]>("/api/orders/batch-advance", {
        method: "POST",
        body: JSON.stringify({
          order_ids: Array.from(selected.ids),
          operator: u?.id,
        }),
      });
      const ok = results.filter((r) => r.status === "success").length;
      const fail = results.filter((r) => r.status === "failed").length;
      selected.ids.clear();
      showToast(`✅ 推进完成：成功${ok}个，失败${fail}个`);
      loadOrders();
    } catch (e: any) {
      showToast("❌ 推进失败: " + e.message);
    }
  });

  const doException = $(async () => {
    const trimmed = ui.exceptionReason.trim();
    if (!ui.showException || !trimmed) {
      showToast("请填写异常说明（不能是空白）");
      return;
    }
    try {
      const u = getCurrentUser();
      await apiCall(`/api/orders/${ui.showException}/exception`, {
        method: "POST",
        body: JSON.stringify({
          exception_reason: trimmed,
          operator: u?.id,
        }),
      });
      ui.showException = null;
      ui.exceptionReason = "";
      showToast("✅ 已记录异常");
      await loadOrders();
    } catch (e: any) {
      showToast("❌ 操作失败: " + e.message);
      ui.exceptionReason = "";
      await loadOrders();
    }
  });

  const doClose = $(async () => {
    if (!ui.showClose || !ui.closeReason) {
      showToast("请填写关闭原因");
      return;
    }
    try {
      const u = getCurrentUser();
      await apiCall(`/api/orders/${ui.showClose}/close`, {
        method: "POST",
        body: JSON.stringify({
          close_reason: ui.closeReason,
          operator: u?.id,
        }),
      });
      ui.showClose = null;
      ui.closeReason = "";
      showToast("✅ 已关闭订单");
      loadOrders();
    } catch (e: any) {
      showToast("❌ 操作失败: " + e.message);
    }
  });

  const logout = $(() => {
    setCurrentUser(null);
    nav("/");
  });

  const stageProgress = (order: TravelOrder) => {
    const s = order.current_stage;
    return [
      { name: "线路报价", done: true, active: s === "线路报价" },
      {
        name: "报名确认",
        done: STAGES.indexOf(s) >= 1,
        active: s === "报名确认",
      },
      {
        name: "出团审核",
        done: STAGES.indexOf(s) >= 2 || order.status === "已关闭",
        active: s === "出团审核",
      },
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
    return (
      <div style={{ padding: 40, textAlign: "center" }}>加载中...</div>
    );
  }

  const effRole = ui.simulatedRole || user.value.role;
  const userName =
    users.value.find((u) => u.id === user.value?.id)?.real_name ||
    user.value.real_name;

  const vStatus = (stageName: string, order: TravelOrder) => {
    if (stageName === "线路报价")
      return order.route_quotation?.verification_status || "待核验";
    if (stageName === "报名确认") {
      const verifyStatus = order.enrollment_confirm?.verification_status;
      if (verifyStatus) return verifyStatus;
      if (STAGES.indexOf(order.current_stage) < 1) return "-";
      return "待核验";
    }
    if (stageName === "出团审核") {
      const verifyStatus = order.departure_review?.verification_status;
      if (verifyStatus) return verifyStatus;
      if (STAGES.indexOf(order.current_stage) < 2) return "-";
      return "待核验";
    }
    return "待核验";
  };

  return (
    <div>
      <div class="header-bar">
        <h1>🌏 旅行社-历史记录追溯旅游订单 · 处理工作台</h1>
        <div class="user-panel">
          <div
            class="role-switch"
            style={{ background: "rgba(255,255,255,0.2)", marginRight: 8 }}
          >
            {[
              { r: user.value.role, n: "当前" },
              { r: "planner", n: "计调" },
              { r: "guide_chief", n: "导游" },
              { r: "operator", n: "运营" },
            ].map((x, i) => {
              const isActive =
                (i === 0 && !ui.simulatedRole) || ui.simulatedRole === x.r;
              return (
                <button
                  key={i}
                  class={isActive ? "active" : ""}
                  style={{
                    color: isActive ? "var(--primary)" : "#fff",
                    opacity: isActive ? 1 : 0.75,
                  }}
                  onClick$={() => switchRole(i === 0 ? "" : x.r)}
                  title={
                    i === 0
                      ? `当前：${userName}（${getRoleName(user.value.role)}）`
                      : `模拟：${getRoleName(x.r)}`
                  }
                >
                  {x.n}
                </button>
              );
            })}
          </div>
          <div class="user-info">
            <span>👤 {userName}</span>
            <span
              class="badge"
              style={{ background: "rgba(255,255,255,0.25)", color: "#fff" }}
            >
              {getRoleName(effRole)}
            </span>
          </div>
          <button class="btn btn-sm" onClick$={logout}>
            退出
          </button>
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
            <select
              value={filters.status}
              onChange$={(ev: any) => {
                filters.status = (ev.target as HTMLSelectElement).value;
              }}
            >
              <option value="">全部</option>
              {ORDER_STATUS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div class="filter-group">
            <label>当前阶段</label>
            <select
              value={filters.stage}
              onChange$={(ev: any) => {
                filters.stage = (ev.target as HTMLSelectElement).value;
              }}
            >
              <option value="">全部</option>
              {STAGES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div class="filter-group">
            <label>线路名称（按线索筛选）</label>
            <input
              type="text"
              placeholder="如：云南、三亚..."
              value={filters.route_name}
              onInput$={(ev: any) =>
                (filters.route_name = (ev.target as HTMLInputElement).value)
              }
              onKeyDown$={(ev: any) => {
                if ((ev as KeyboardEvent).key === "Enter") loadOrders();
              }}
            />
          </div>
          <div class="filter-group">
            <label>&nbsp;</label>
            <div style={{ display: "flex", gap: 8 }}>
              <button class="btn btn-primary btn-sm" onClick$={() => loadOrders()}>
                🔍 查询
              </button>
              <button
                class="btn btn-sm"
                onClick$={() => {
                  filters.status = "";
                  filters.stage = "";
                  filters.route_name = "";
                  loadOrders();
                }}
              >
                重置
              </button>
            </div>
          </div>
        </div>

        <div class="toolbar">
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {canCreate() && (
              <button
                class="btn btn-primary"
                onClick$={() => (ui.showCreate = true)}
              >
                ➕ 新建订单（线路报价）
              </button>
            )}
            {canAssign() && (
              <button
                class="btn btn-warning"
                onClick$={() => (ui.showAssign = true)}
              >
                📋 派发 ({selected.ids.size})
              </button>
            )}
            {canBatchAdvance() && (
              <button class="btn btn-success" onClick$={() => doBatchAdvance()}>
                ⏭️ 批量推进 ({selected.ids.size})
              </button>
            )}
            {selected.ids.size > 0 && (
              <button
                class="btn btn-sm"
                onClick$={() => {
                  selected.ids.clear();
                  orders.value = [...orders.value];
                }}
              >
                取消选择
              </button>
            )}
          </div>
          <div class="spacer"></div>
          {selected.ids.size > 0 && (
            <span class="selected-counter">已选 {selected.ids.size} 项</span>
          )}
        </div>

        <div class="card">
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead>
                <tr>
                  <th style={{ width: 40 }}>
                    <input
                      type="checkbox"
                      checked={
                        orders.value.length > 0 &&
                        selected.ids.size === orders.value.length
                      }
                      onChange$={() => toggleAll()}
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
                  return (
                    <tr
                      key={o.id}
                      style={o.exception_reason ? { background: "#fff7ed" } : undefined}
                    >
                      <td>
                        <input
                          type="checkbox"
                          checked={selected.ids.has(o.id)}
                          onChange$={() => toggleSelect(o.id)}
                        />
                      </td>
                      <td class="fw-600 text-primary">{o.order_no}</td>
                      <td>
                        <div class="fw-600">{q?.route_name || "-"}</div>
                        {o.exception_reason && (
                          <div class="text-danger text-sm">
                            ⚠️ {o.exception_reason}
                          </div>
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
                                width: 22,
                                height: 22,
                                borderRadius: "50%",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontSize: 11,
                                fontWeight: 700,
                                color: "#fff",
                                background: p.active
                                  ? "#1e40af"
                                  : p.done
                                  ? "#16a34a"
                                  : "#d1d5db",
                              }}
                            >
                              {i + 1}
                            </div>
                          ))}
                        </div>
                        <div class="text-sm text-muted mt-2">
                          {o.current_stage}
                        </div>
                      </td>
                      <td>
                        {(() => {
                          const b = verifyBadge(vStatus("线路报价", o));
                          return b.txt === "-" ? (
                            "-"
                          ) : (
                            <span class={`badge ${b.cls}`}>{b.txt}</span>
                          );
                        })()}
                      </td>
                      <td>
                        {(() => {
                          const vs = vStatus("报名确认", o);
                          return vs === "-" ? (
                            "-"
                          ) : (
                            <span class={`badge ${verifyBadge(vs).cls}`}>
                              {verifyBadge(vs).txt}
                            </span>
                          );
                        })()}
                      </td>
                      <td>
                        {(() => {
                          const vs = vStatus("出团审核", o);
                          return vs === "-" ? (
                            "-"
                          ) : (
                            <span class={`badge ${verifyBadge(vs).cls}`}>
                              {verifyBadge(vs).txt}
                            </span>
                          );
                        })()}
                      </td>
                      <td>
                        <span class={`badge ${s.cls}`}>{s.txt}</span>
                      </td>
                      <td class="text-sm text-muted">{fmtDate(o.created_at)}</td>
                      <td>
                        <div class="action-links">
                          <button onClick$={() => nav(`/orders/${o.id}/`)}>
                            详情
                          </button>
                          {effRole === "operator" && o.status !== "已关闭" && (
                            <button
                              class="danger"
                              onClick$={() => {
                                ui.showClose = o.id;
                                ui.closeReason = "";
                              }}
                            >
                              关闭
                            </button>
                          )}
                          {effRole === "operator" && o.status !== "已关闭" && (
                            <button
                              class="warn"
                              onClick$={() => {
                                ui.showException = o.id;
                                ui.exceptionReason = "";
                              }}
                            >
                              异常
                            </button>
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

        <div
          style={{
            marginTop: 20,
            padding: "12px 16px",
            background: "#fffbeb",
            border: "1px solid #fde68a",
            borderRadius: 8,
            fontSize: 13,
            color: "#92400e",
          }}
        >
          💡 <strong>使用提示：</strong>
          顶部角色切换条可模拟不同角色体验；
          <strong>计调专员</strong>可创建订单、补正线路报价；
          <strong>导游主管</strong>可提交/补正报名确认和出团审核；
          <strong>运营负责人</strong>可派发、复核、批量推进、标记异常、关闭订单。
        </div>
      </div>

      {/* 新建 */}
      {ui.showCreate && (
        <div
          class="modal-backdrop"
          onClick$={() => (ui.showCreate = false)}
        >
          <div class="modal" onClick$={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h3>➕ 创建订单（线路报价）</h3>
              <button
                class="modal-close"
                onClick$={() => (ui.showCreate = false)}
              >
                ×
              </button>
            </div>
            <div class="modal-body">
              <div class="grid-2">
                <div class="form-row">
                  <label>线路名称 *</label>
                  <input
                    type="text"
                    placeholder="如：云南昆大丽6日5晚游"
                    value={newOrder.route_name}
                    onInput$={(ev: any) =>
                      (newOrder.route_name = (ev.target as HTMLInputElement).value)
                    }
                  />
                </div>
                <div class="form-row">
                  <label>出发日期</label>
                  <input
                    type="date"
                    value={newOrder.departure_date}
                    onInput$={(ev: any) =>
                      (newOrder.departure_date = (ev.target as HTMLInputElement).value)
                    }
                  />
                </div>
                <div class="form-row">
                  <label>返程日期</label>
                  <input
                    type="date"
                    value={newOrder.return_date}
                    onInput$={(ev: any) =>
                      (newOrder.return_date = (ev.target as HTMLInputElement).value)
                    }
                  />
                </div>
                <div class="form-row"></div>
                <div class="form-row">
                  <label>成人单价（元）</label>
                  <input
                    type="number"
                    value={newOrder.adult_price}
                    onInput$={(ev: any) =>
                      (newOrder.adult_price = Number(
                        (ev.target as HTMLInputElement).value
                      ))
                    }
                  />
                </div>
                <div class="form-row">
                  <label>儿童单价（元）</label>
                  <input
                    type="number"
                    value={newOrder.child_price}
                    onInput$={(ev: any) =>
                      (newOrder.child_price = Number(
                        (ev.target as HTMLInputElement).value
                      ))
                    }
                  />
                </div>
                <div class="form-row">
                  <label>成人数量</label>
                  <input
                    type="number"
                    value={newOrder.adult_count}
                    onInput$={(ev: any) =>
                      (newOrder.adult_count = Number(
                        (ev.target as HTMLInputElement).value
                      ))
                    }
                  />
                </div>
                <div class="form-row">
                  <label>儿童数量</label>
                  <input
                    type="number"
                    value={newOrder.child_count}
                    onInput$={(ev: any) =>
                      (newOrder.child_count = Number(
                        (ev.target as HTMLInputElement).value
                      ))
                    }
                  />
                </div>
              </div>
              <div class="form-row">
                <label>线路说明</label>
                <textarea
                  value={newOrder.quotation_desc}
                  onInput$={(ev: any) =>
                    (newOrder.quotation_desc = (ev.target as HTMLTextAreaElement).value)
                  }
                  placeholder="行程特色、包含项目等"
                />
              </div>
              <div class="form-row">
                <label>证据链接（多个用逗号分隔）</label>
                <input
                  type="text"
                  value={newOrder.evidence_urls}
                  onInput$={(ev: any) =>
                    (newOrder.evidence_urls = (ev.target as HTMLInputElement).value)
                  }
                  placeholder="/evidence/x1.pdf, /evidence/x2.jpg"
                />
              </div>
              <div class="form-row">
                <label>备注</label>
                <textarea
                  value={newOrder.remark}
                  onInput$={(ev: any) =>
                    (newOrder.remark = (ev.target as HTMLTextAreaElement).value)
                  }
                />
              </div>
              <div
                style={{
                  background: "#eff6ff",
                  padding: "10px 14px",
                  borderRadius: 6,
                  fontSize: 13,
                  color: "#1e40af",
                }}
              >
                预估总价：
                <strong>
                  {fmtMoney(
                    newOrder.adult_price * newOrder.adult_count +
                      newOrder.child_price * newOrder.child_count
                  )}
                </strong>
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn" onClick$={() => (ui.showCreate = false)}>
                取消
              </button>
              <button class="btn btn-primary" onClick$={() => doCreate()}>
                创建订单
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 派发 */}
      {ui.showAssign && (
        <div
          class="modal-backdrop"
          onClick$={() => (ui.showAssign = false)}
        >
          <div class="modal" onClick$={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h3>📋 批量派发订单（{selected.ids.size}个）</h3>
              <button
                class="modal-close"
                onClick$={() => (ui.showAssign = false)}
              >
                ×
              </button>
            </div>
            <div class="modal-body">
              <div class="form-row">
                <label>指定处理人 *</label>
                <select
                  value={ui.assignUserId}
                  onChange$={(ev: any) =>
                    (ui.assignUserId = (ev.target as HTMLSelectElement).value)
                  }
                >
                  <option value="">请选择...</option>
                  {users.value
                    .filter((u) => u.role === "guide_chief")
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {`${u.real_name}（${u.username}）`}
                      </option>
                    ))}
                </select>
                <div class="form-row-help">
                  派发后订单将进入「处理中」状态
                </div>
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn" onClick$={() => (ui.showAssign = false)}>
                取消
              </button>
              <button class="btn btn-warning" onClick$={() => doAssign()}>
                确认派发
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 异常 */}
      {ui.showException && (
        <div
          class="modal-backdrop"
          onClick$={() => (ui.showException = null)}
        >
          <div class="modal" onClick$={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h3>⚠️ 标记异常</h3>
              <button
                class="modal-close"
                onClick$={() => (ui.showException = null)}
              >
                ×
              </button>
            </div>
            <div class="modal-body">
              <div class="form-row">
                <label>异常原因说明 *（不能是空白）</label>
                <textarea
                  value={ui.exceptionReason}
                  onInput$={(ev: any) =>
                    (ui.exceptionReason = (ev.target as HTMLTextAreaElement).value)
                  }
                  onBlur$={() => (ui.exceptionReason = ui.exceptionReason.trim())}
                  placeholder="请描述异常情况，如：客户临时取消、证件信息不符、天气延误等"
                  rows={4}
                />
                {!ui.exceptionReason.trim() && (
                  <div style={{ color: "#dc2626", fontSize: 12, marginTop: 4 }}>⚠️ 请填写有效的异常说明（不能是空白）</div>
                )}
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn" onClick$={() => (ui.showException = null)}>
                取消
              </button>
              <button
                class="btn btn-warning"
                disabled={!ui.exceptionReason.trim()}
                onClick$={() => doException()}
              >
                确认提交
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 关闭 */}
      {ui.showClose && (
        <div
          class="modal-backdrop"
          onClick$={() => (ui.showClose = null)}
        >
          <div class="modal" onClick$={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h3>🏁 关闭订单</h3>
              <button
                class="modal-close"
                onClick$={() => (ui.showClose = null)}
              >
                ×
              </button>
            </div>
            <div class="modal-body">
              <div class="form-row">
                <label>关闭原因 *</label>
                <textarea
                  value={ui.closeReason}
                  onInput$={(ev: any) =>
                    (ui.closeReason = (ev.target as HTMLTextAreaElement).value)
                  }
                  placeholder="关闭原因将沉淀至台账"
                />
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn" onClick$={() => (ui.showClose = null)}>
                取消
              </button>
              <button class="btn btn-danger" onClick$={() => doClose()}>
                确认关闭
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {ui.toast && (
        <div
          style={{
            position: "fixed",
            top: 24,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 1000,
            background: "#111827",
            color: "#fff",
            padding: "12px 24px",
            borderRadius: 8,
            boxShadow: "0 8px 24px rgba(0,0,0,0.25)",
            fontSize: 14,
            fontWeight: 500,
          }}
        >
          {ui.toast}
        </div>
      )}
    </div>
  );
});
