import { component$, useSignal, useStore, useVisibleTask$, $ } from "@builder.io/qwik";
import { useNavigate, routeLoader$ } from "@builder.io/qwik-city";
import {
  apiCall,
  getCurrentUser,
  setCurrentUser,
  setSimulatedRole,
  getEffectiveRole,
  getEffectiveUser,
  UserInfo,
  getRoleName,
  statusBadge,
  verifyBadge,
  fmtDate,
  fmtMoney,
  STAGES,
} from "~/api";

interface RouteQ {
  id: string;
  order_id: string;
  route_name: string;
  departure_date: string;
  return_date: string;
  adult_price: number;
  child_price: number;
  adult_count: number;
  child_count: number;
  total_amount: number;
  quotation_desc: string;
  evidence_urls: string[];
  remark: string;
  created_at: string;
  created_by: string;
  verification_status: string;
  verification_remark: string;
}
interface Enrollment {
  id: string;
  order_id: string;
  customer_name: string;
  customer_phone: string;
  id_card_list: string[];
  payment_status: string;
  payment_amount: number;
  sign_evidence_urls: string[];
  remark: string;
  created_at: string;
  created_by: string;
  verification_status: string;
  verification_remark: string;
}
interface Departure {
  id: string;
  order_id: string;
  guide_name: string;
  guide_phone: string;
  vehicle_plate: string;
  driver_name: string;
  departure_time: string;
  checklist_items: Record<string, boolean>;
  evidence_urls: string[];
  remark: string;
  created_at: string;
  created_by: string;
  verification_status: string;
  verification_remark: string;
}
interface OrderDetail {
  id: string;
  order_no: string;
  status: string;
  current_stage: string;
  exception_reason: string;
  close_reason: string;
  created_at: string;
  updated_at: string;
  created_by: string;
  assigned_to: string;
  reviewed_by: string;
  route_quotation: RouteQ | null;
  enrollment_confirm: Enrollment | null;
  departure_review: Departure | null;
}
interface OrderRecord {
  id: string;
  order_id: string;
  record_type: string;
  stage: string;
  content: string;
  source: string;
  submitted_by: string;
  submitted_at: string;
  evidence_urls: string[];
  fail_reason: string;
}
interface AllUser {
  id: string;
  username: string;
  role: string;
  real_name: string;
}

export const useOrderId = routeLoader$(({ params }) => params.id);

export default component$(() => {
  const orderIdSig = useOrderId();
  const nav = useNavigate();
  const user = useSignal<UserInfo | null>(null);
  const order = useSignal<OrderDetail | null>(null);
  const records = useSignal<OrderRecord[]>([]);
  const users = useSignal<AllUser[]>([]);
  const ui = useStore({
    loading: true,
    toast: "",
    simulatedRole: "",
    recordsTab: "all",
    showQuotationUpdate: false,
    showEnrollmentSubmit: false,
    showEnrollmentUpdate: false,
    showDepartureSubmit: false,
    showDepartureUpdate: false,
    showQuotationVerify: false,
    showEnrollmentVerify: false,
    showDepartureVerify: false,
    showException: false,
    exceptionReason: "",
  });

  const showToast = $((msg: string) => {
    ui.toast = msg;
    setTimeout(() => (ui.toast = ""), 2600);
  });

  useVisibleTask$(async () => {
    const u = getCurrentUser();
    if (!u) { nav("/"); return; }
    user.value = u;
    await loadAll();
    await loadUsers();
  });

  const loadAll = $(async () => {
    try {
      const [o, rs] = await Promise.all([
        apiCall<OrderDetail>("/api/orders/" + orderIdSig.value),
        apiCall<OrderRecord[]>("/api/orders/" + orderIdSig.value + "/records"),
      ]);
      order.value = o;
      records.value = rs || [];
    } catch (e: any) {
      await showToast("⚠️ " + e.message);
    } finally {
      ui.loading = false;
    }
  });

  const loadUsers = $(async () => {
    try { users.value = (await apiCall<AllUser[]>("/api/users")) || []; } catch {}
  });

  const realName = (uid: string) => users.value.find((u) => u.id === uid)?.real_name || uid || "-";

  const qForm = useStore<any>({});
  const openQUpdate = $(() => {
    if (!order.value?.route_quotation) return;
    const q = order.value.route_quotation;
    qForm.id = q.id;
    qForm.route_name = q.route_name;
    qForm.departure_date = q.departure_date;
    qForm.return_date = q.return_date;
    qForm.adult_price = q.adult_price;
    qForm.child_price = q.child_price;
    qForm.adult_count = q.adult_count;
    qForm.child_count = q.child_count;
    qForm.total_amount = q.total_amount;
    qForm.quotation_desc = q.quotation_desc;
    qForm.evidence_urls = (q.evidence_urls || []).join(", ");
    qForm.remark = q.remark;
    qForm.fail_reason = "";
    ui.showQuotationUpdate = true;
  });

  const ecForm = useStore<any>({
    customer_name: "", customer_phone: "", id_card_list: "",
    payment_status: "已支付", payment_amount: 0, sign_evidence_urls: "", remark: "",
  });
  const openEcSubmit = $(() => {
    if (!order.value) return;
    ecForm.customer_name = "";
    ecForm.customer_phone = "";
    ecForm.id_card_list = "";
    ecForm.payment_status = "已支付";
    ecForm.payment_amount = order.value.route_quotation?.total_amount || 0;
    ecForm.sign_evidence_urls = "";
    ecForm.remark = "";
    ui.showEnrollmentSubmit = true;
  });
  const openEcUpdate = $(() => {
    if (!order.value?.enrollment_confirm) return;
    const e = order.value.enrollment_confirm;
    ecForm.id = e.id;
    ecForm.customer_name = e.customer_name;
    ecForm.customer_phone = e.customer_phone;
    ecForm.id_card_list = (e.id_card_list || []).join(", ");
    ecForm.payment_status = e.payment_status;
    ecForm.payment_amount = e.payment_amount;
    ecForm.sign_evidence_urls = (e.sign_evidence_urls || []).join(", ");
    ecForm.remark = e.remark;
    ecForm.fail_reason = "";
    ui.showEnrollmentUpdate = true;
  });

  const drForm = useStore<any>({
    guide_name: "", guide_phone: "", vehicle_plate: "", driver_name: "",
    departure_time: "", evidence_urls: "", remark: "",
    checklist: { 保险: false, "车辆检查": false, "名单确认": false, 应急预案: false },
  });
  const openDrSubmit = $(() => {
    if (!order.value) return;
    drForm.guide_name = "";
    drForm.guide_phone = "";
    drForm.vehicle_plate = "";
    drForm.driver_name = "";
    drForm.departure_time = order.value.route_quotation?.departure_date + " 07:30";
    drForm.evidence_urls = "";
    drForm.remark = "";
    drForm.checklist = { 保险: false, "车辆检查": false, "名单确认": false, 应急预案: false };
    ui.showDepartureSubmit = true;
  });
  const openDrUpdate = $(() => {
    if (!order.value?.departure_review) return;
    const d = order.value.departure_review;
    drForm.id = d.id;
    drForm.guide_name = d.guide_name;
    drForm.guide_phone = d.guide_phone;
    drForm.vehicle_plate = d.vehicle_plate;
    drForm.driver_name = d.driver_name;
    drForm.departure_time = d.departure_time;
    drForm.evidence_urls = (d.evidence_urls || []).join(", ");
    drForm.remark = d.remark;
    drForm.checklist = Object.assign({ 保险: false, "车辆检查": false, "名单确认": false, 应急预案: false }, d.checklist_items || {});
    drForm.fail_reason = "";
    ui.showDepartureUpdate = true;
  });

  const verifyForm = useStore({ pass: true, remark: "" });
  const openVerify = $((stage: string) => {
    verifyForm.pass = true;
    verifyForm.remark = "";
    if (stage === "线路报价") ui.showQuotationVerify = true;
    if (stage === "报名确认") ui.showEnrollmentVerify = true;
    if (stage === "出团审核") ui.showDepartureVerify = true;
  });

  const switchRole = $((role: string) => {
    ui.simulatedRole = role;
    setSimulatedRole(role);
    user.value = { ...(user.value as any) };
  });

  const submitAction = $(async (endpoint: string, payload: any, stageLabel: string, action: () => void) => {
    try {
      const eu = getEffectiveUser();
      await apiCall(endpoint, { method: "POST", body: JSON.stringify({ ...payload, submitted_by: eu?.id, operator: eu?.id }) });
      action();
      await showToast(`✅ ${stageLabel}`);
      await loadAll();
    } catch (e: any) {
      await showToast("❌ " + e.message);
    }
  });

  const canPlanner = () => getEffectiveRole() === "planner";
  const canGuide = () => getEffectiveRole() === "guide_chief";
  const canOperator = () => getEffectiveRole() === "operator";
  const canEdit = () => canPlanner() || canGuide();

  if (ui.loading || !order.value) {
    return <div class="container" style={{ padding: 60, textAlign: "center" }}>🔄 加载中...</div>;
  }

  const o = order.value;
  const stages = [
    { key: "线路报价", status: o.route_quotation?.verification_status || "-", obj: o.route_quotation, has: !!o.route_quotation },
    { key: "报名确认", status: o.enrollment_confirm ? (o.enrollment_confirm.verification_status || "待核验") : "-", obj: o.enrollment_confirm, has: !!o.enrollment_confirm },
    { key: "出团审核", status: o.departure_review ? (o.departure_review.verification_status || "待核验") : "-", obj: o.departure_review, has: !!o.departure_review },
  ];

  const originalRecords = records.value.filter((r) => r.record_type === "original");
  const suppRecords = records.value.filter((r) => r.record_type === "supplementary");
  const displayRecords =
    ui.recordsTab === "original" ? originalRecords :
    ui.recordsTab === "supplementary" ? suppRecords : records.value;

  const sb = statusBadge(o.status);
  const stageIdx = STAGES.indexOf(o.current_stage);

  const userName = users.value.find((u) => u.id === user.value?.id)?.real_name || user.value?.real_name || "";
  const effRole = getEffectiveRole();

  return (
    <div>
      <div class="header-bar">
        <h1 style={{ cursor: "pointer" }} onClick$={() => nav("/orders")}>
          ← 🌏 订单详情 · {o.order_no}
        </h1>
        <div class="user-panel">
          <div class="role-switch" style={{ background: "rgba(255,255,255,0.2)", marginRight: 8 }}>
            {[
              { r: user.value?.role || "", n: "当前" },
              { r: "planner", n: "计调" },
              { r: "guide_chief", n: "导游" },
              { r: "operator", n: "运营" },
            ].map((x, i) => (
              <button
                key={i}
                class={(i === 0 && !ui.simulatedRole) || ui.simulatedRole === x.r ? "active" : ""}
                style={{
                  color: (i === 0 && !ui.simulatedRole) || ui.simulatedRole === x.r ? "var(--primary)" : "#fff",
                  opacity: (i === 0 && !ui.simulatedRole) || ui.simulatedRole === x.r ? 1 : 0.75,
                }}
                onClick$={() => switchRole(i === 0 ? "" : x.r)}
              >{x.n}</button>
            ))}
          </div>
          <div class="user-info">
            <span>👤 {userName}</span>
            <span class="badge" style={{ background: "rgba(255,255,255,0.25)", color: "#fff" }}>
              {getRoleName(effRole)}
            </span>
          </div>
          <button class="btn btn-sm" onClick$={() => { setCurrentUser(null); nav("/"); }}>退出</button>
        </div>
      </div>

      <div class="container">
        {/* 概览卡 */}
        <div class="card mb-4">
          <div class="card-header">
            <h2>📋 订单概览</h2>
            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              {o.exception_reason && <span class="badge badge-red">⚠️ 有异常</span>}
              <span class={`badge ${sb.cls}`} style={{ fontSize: 14 }}>{sb.txt}</span>
              {canOperator() && o.status !== "已关闭" && (
                <button class="btn btn-sm btn-warn" onClick$={() => { ui.showException = true; ui.exceptionReason = o.exception_reason || ""; }}>
                  ⚠️ 标记异常
                </button>
              )}
              {canOperator() && o.status !== "已关闭" && (
                <button class="btn btn-sm btn-danger" onClick$={() => {
                  if (confirm("确认关闭订单？三段需全部通过核验")) {
                    (async () => {
                      try {
                        const eu = getEffectiveUser();
                        await apiCall(`/api/orders/${o.id}/close`, {
                          method: "POST",
                          body: JSON.stringify({ close_reason: "详情页关闭", operator: eu?.id }),
                        });
                        await showToast("✅ 订单已关闭");
                        await loadAll();
                      } catch (e: any) { await showToast("❌ " + e.message); }
                    })();
                  }
                }}>
                  🏁 关闭订单
                </button>
              )}
            </div>
          </div>
          <div class="card-body">
            <div class="grid-4">
              <div class="field-row"><span class="field-label">订单号</span><span class="field-value fw-600">{o.order_no}</span></div>
              <div class="field-row"><span class="field-label">线路名称</span><span class="field-value">{o.route_quotation?.route_name || "-"}</span></div>
              <div class="field-row"><span class="field-label">当前阶段</span><span class="field-value text-primary fw-600">{o.current_stage}</span></div>
              <div class="field-row"><span class="field-label">报价总额</span><span class="field-value fw-600">{fmtMoney(o.route_quotation?.total_amount || 0)}</span></div>
              <div class="field-row"><span class="field-label">创建人</span><span class="field-value">{realName(o.created_by)}</span></div>
              <div class="field-row"><span class="field-label">派发处理</span><span class="field-value">{o.assigned_to ? realName(o.assigned_to) : "<未派发>"}</span></div>
              <div class="field-row"><span class="field-label">复核人</span><span class="field-value">{o.reviewed_by ? realName(o.reviewed_by) : "-"}</span></div>
              <div class="field-row"><span class="field-label">创建时间</span><span class="field-value">{fmtDate(o.created_at)}</span></div>
            </div>
            {o.exception_reason && (
              <div style={{ marginTop: 14, padding: "10px 14px", background: "#fef2f2", borderRadius: 6, color: "#991b1b", fontSize: 13 }}>
                <strong>⚠️ 异常说明：</strong>{o.exception_reason}
              </div>
            )}
            {o.close_reason && (
              <div style={{ marginTop: 10, padding: "10px 14px", background: "#f0fdf4", borderRadius: 6, color: "#166534", fontSize: 13 }}>
                <strong>🏁 关闭原因：</strong>{o.close_reason}
              </div>
            )}
          </div>
        </div>

        {/* 三段流程时间条 */}
        <div class="card mb-4">
          <div class="card-header">
            <h2>🚩 流程进度（三段联动）</h2>
          </div>
          <div class="card-body">
            <div class="stage-timeline">
              {stages.map((st, i) => {
                const done = st.has && st.status === "已通过";
                const active = stageIdx === i && !done;
                const vb = verifyBadge(st.status === "-" ? "待核验" : st.status);
                return (
                  <div key={st.key} class={`stage-step ${active ? "active" : ""} ${done ? "done" : ""}`}>
                    <div class="stage-icon">{i + 1}</div>
                    <div class="stage-label">{st.key}</div>
                    <div class="stage-status">
                      {st.status === "-" ? (
                        <span class="badge badge-gray">未提交</span>
                      ) : (
                        <span class={`badge ${vb.cls}`}>{vb.txt}</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* 三段详情卡片 */}
        <div class="grid-3 mb-4">
          {stages.map((st, i) => {
            const done = st.status === "已通过";
            const active = stageIdx === i;
            return (
              <div key={st.key} class={`stage-card ${active && !done ? "current" : ""} ${done ? "done" : ""}`}>
                <h4>
                  <span style={{ fontSize: 18 }}>{["📝", "✅", "🚀"][i]}</span>
                  第{i + 1}段 · {st.key}
                  {st.status !== "-" && (() => { const v = verifyBadge(st.status); return <span class={`badge ${v.cls}`} style={{ marginLeft: "auto" }}>{v.txt}</span>; })()}
                </h4>

                {st.key === "线路报价" && o.route_quotation && (
                  <div>
                    <div class="field-row"><span class="field-label">线路</span><span class="field-value">{o.route_quotation.route_name}</span></div>
                    <div class="field-row"><span class="field-label">日期</span><span class="field-value">{o.route_quotation.departure_date || "-"} 至 {o.route_quotation.return_date || "-"}</span></div>
                    <div class="field-row"><span class="field-label">成人</span><span class="field-value">{o.route_quotation.adult_count}人 × {fmtMoney(o.route_quotation.adult_price)}</span></div>
                    <div class="field-row"><span class="field-label">儿童</span><span class="field-value">{o.route_quotation.child_count}人 × {fmtMoney(o.route_quotation.child_price)}</span></div>
                    <div class="field-row"><span class="field-label">总价</span><span class="field-value fw-600">{fmtMoney(o.route_quotation.total_amount)}</span></div>
                    {o.route_quotation.quotation_desc && <div class="field-row"><span class="field-label">说明</span><span class="field-value text-sm">{o.route_quotation.quotation_desc}</span></div>}
                    {o.route_quotation.verification_remark && <div class="field-row"><span class="field-label">复核意见</span><span class={`field-value text-sm ${st.status === "已通过" ? "text-success" : "text-danger"}`}>{o.route_quotation.verification_remark}</span></div>}
                  </div>
                )}
                {st.key === "线路报价" && !o.route_quotation && (
                  <div class="text-muted text-sm">暂未提交线路报价</div>
                )}

                {st.key === "报名确认" && o.enrollment_confirm && (
                  <div>
                    <div class="field-row"><span class="field-label">客户</span><span class="field-value">{o.enrollment_confirm.customer_name}</span></div>
                    <div class="field-row"><span class="field-label">电话</span><span class="field-value">{o.enrollment_confirm.customer_phone}</span></div>
                    <div class="field-row"><span class="field-label">付款状态</span><span class="field-value">{o.enrollment_confirm.payment_status}</span></div>
                    <div class="field-row"><span class="field-label">金额</span><span class="field-value fw-600">{fmtMoney(o.enrollment_confirm.payment_amount)}</span></div>
                    <div class="field-row"><span class="field-label">身份证</span><span class="field-value text-sm">{(o.enrollment_confirm.id_card_list || []).length}份</span></div>
                    {o.enrollment_confirm.verification_remark && <div class="field-row"><span class="field-label">复核意见</span><span class={`field-value text-sm ${st.status === "已通过" ? "text-success" : "text-danger"}`}>{o.enrollment_confirm.verification_remark}</span></div>}
                  </div>
                )}
                {st.key === "报名确认" && !o.enrollment_confirm && (
                  <div class="text-muted text-sm">暂未提交报名确认（需先完成线路报价核验）</div>
                )}

                {st.key === "出团审核" && o.departure_review && (
                  <div>
                    <div class="field-row"><span class="field-label">导游</span><span class="field-value">{o.departure_review.guide_name}</span></div>
                    <div class="field-row"><span class="field-label">电话</span><span class="field-value">{o.departure_review.guide_phone}</span></div>
                    <div class="field-row"><span class="field-label">车牌</span><span class="field-value">{o.departure_review.vehicle_plate}</span></div>
                    <div class="field-row"><span class="field-label">司机</span><span class="field-value">{o.departure_review.driver_name}</span></div>
                    <div class="field-row"><span class="field-label">出发</span><span class="field-value">{o.departure_review.departure_time}</span></div>
                    <div class="field-row"><span class="field-label">检查项</span>
                      <span class="field-value text-sm">
                        {Object.entries(o.departure_review.checklist_items || {}).map(([k, v]) => (
                          <span key={k} class={`badge ${v ? "badge-green" : "badge-gray"}`} style={{ marginRight: 4 }}>{k}{v ? "✓" : ""}</span>
                        ))}
                      </span>
                    </div>
                    {o.departure_review.verification_remark && <div class="field-row"><span class="field-label">复核意见</span><span class={`field-value text-sm ${st.status === "已通过" ? "text-success" : "text-danger"}`}>{o.departure_review.verification_remark}</span></div>}
                  </div>
                )}
                {st.key === "出团审核" && !o.departure_review && (
                  <div class="text-muted text-sm">暂未提交出团审核（需先完成报名确认核验）</div>
                )}

                {/* 操作按钮 */}
                <div style={{ marginTop: 14, display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {st.key === "线路报价" && canPlanner() && o.route_quotation && o.status !== "已关闭" && (
                    <button class="btn btn-sm" onClick$={openQUpdate}>✏️ 补正报价</button>
                  )}
                  {st.key === "线路报价" && canOperator() && o.route_quotation && st.status !== "已通过" && o.status !== "已关闭" && (
                    <button class="btn btn-sm btn-primary" onClick$={() => openVerify("线路报价")}>🔍 复核</button>
                  )}

                  {st.key === "报名确认" && canGuide() && !o.enrollment_confirm && st.status === "-" && stageIdx >= 0 && o.status === "处理中" && (
                    <button class="btn btn-sm btn-success" onClick$={openEcSubmit}>➕ 提交报名</button>
                  )}
                  {st.key === "报名确认" && canGuide() && o.enrollment_confirm && o.status !== "已关闭" && (
                    <button class="btn btn-sm" onClick$={openEcUpdate}>✏️ 补正确认</button>
                  )}
                  {st.key === "报名确认" && canOperator() && o.enrollment_confirm && st.status !== "已通过" && o.status !== "已关闭" && (
                    <button class="btn btn-sm btn-primary" onClick$={() => openVerify("报名确认")}>🔍 复核</button>
                  )}

                  {st.key === "出团审核" && canGuide() && !o.departure_review && st.status === "-" && stageIdx >= 1 && o.status === "处理中" && (
                    <button class="btn btn-sm btn-success" onClick$={openDrSubmit}>➕ 提交审核</button>
                  )}
                  {st.key === "出团审核" && canGuide() && o.departure_review && o.status !== "已关闭" && (
                    <button class="btn btn-sm" onClick$={openDrUpdate}>✏️ 补正审核</button>
                  )}
                  {st.key === "出团审核" && canOperator() && o.departure_review && st.status !== "已通过" && o.status !== "已关闭" && (
                    <button class="btn btn-sm btn-primary" onClick$={() => openVerify("出团审核")}>🔍 复核</button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* 原始/补录记录分栏 */}
        <div class="card">
          <div class="card-header">
            <h2>📜 历史追溯记录（来源 · 时间 · 提交人）</h2>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span class="badge badge-blue">原始 {originalRecords.length}</span>
              <span class="badge badge-amber">补录 {suppRecords.length}</span>
              <span class="badge badge-gray">合计 {records.value.length}</span>
            </div>
          </div>
          <div class="card-body">
            <div class="tabs">
              <div class={`tab ${ui.recordsTab === "all" ? "active" : ""}`} onClick$={() => (ui.recordsTab = "all")}>全部记录</div>
              <div class={`tab ${ui.recordsTab === "original" ? "active" : ""}`} onClick$={() => (ui.recordsTab = "original")}>
                🔵 原始记录（{originalRecords.length}）
              </div>
              <div class={`tab ${ui.recordsTab === "supplementary" ? "active" : ""}`} onClick$={() => (ui.recordsTab = "supplementary")}>
                🟠 补录/补正记录（{suppRecords.length}）
              </div>
            </div>

            {displayRecords.length === 0 && <div class="empty-state">📭 暂无记录</div>}

            {displayRecords.map((r) => {
              const rTypeLabel = r.record_type === "original" ? "原始记录" : "补录/补正";
              const rTypeBadge = r.record_type === "original" ? "badge-blue" : "badge-amber";
              return (
                <div key={r.id} class={`record-item ${r.record_type}`}>
                  <div class="record-header">
                    <div class="record-title">
                      <span class={`badge ${rTypeBadge}`} style={{ marginRight: 8 }}>{rTypeLabel}</span>
                      <span class="badge badge-purple" style={{ marginRight: 8 }}>{r.stage}</span>
                      {r.content}
                    </div>
                  </div>
                  <div class="record-meta">
                    <span>📌 来源：{r.source || "-"}</span>
                    <span>👤 提交人：{realName(r.submitted_by)}</span>
                    <span>🕒 {fmtDate(r.submitted_at)}</span>
                    {r.evidence_urls && r.evidence_urls.length > 0 && (
                      <span>📎 证据：{r.evidence_urls.length}份</span>
                    )}
                  </div>
                  {r.fail_reason && (
                    <div class="record-fail">❌ 失败/退回原因：{r.fail_reason}</div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 补正报价 */}
      {ui.showQuotationUpdate && (
        <div class="modal-backdrop" onClick$={() => (ui.showQuotationUpdate = false)}>
          <div class="modal" onClick$={(e) => e.stopPropagation()}>
            <div class="modal-header"><h3>✏️ 补正线路报价</h3><button class="modal-close" onClick$={() => (ui.showQuotationUpdate = false)}>×</button></div>
            <div class="modal-body">
              <div class="grid-2">
                <div class="form-row"><label>线路名称</label>
                  <input type="text" value={qForm.route_name}
                    onInput$={(ev: any) => (qForm.route_name = (ev.target as HTMLInputElement).value)} />
                </div>
                <div class="form-row"></div>
                <div class="form-row"><label>出发日期</label>
                  <input type="date" value={qForm.departure_date}
                    onInput$={(ev: any) => (qForm.departure_date = (ev.target as HTMLInputElement).value)} />
                </div>
                <div class="form-row"><label>返程日期</label>
                  <input type="date" value={qForm.return_date}
                    onInput$={(ev: any) => (qForm.return_date = (ev.target as HTMLInputElement).value)} />
                </div>
                <div class="form-row"><label>成人单价</label>
                  <input type="number" value={qForm.adult_price}
                    onInput$={(ev: any) => (qForm.adult_price = Number((ev.target as HTMLInputElement).value))} />
                </div>
                <div class="form-row"><label>儿童单价</label>
                  <input type="number" value={qForm.child_price}
                    onInput$={(ev: any) => (qForm.child_price = Number((ev.target as HTMLInputElement).value))} />
                </div>
                <div class="form-row"><label>成人数量</label>
                  <input type="number" value={qForm.adult_count}
                    onInput$={(ev: any) => (qForm.adult_count = Number((ev.target as HTMLInputElement).value))} />
                </div>
                <div class="form-row"><label>儿童数量</label>
                  <input type="number" value={qForm.child_count}
                    onInput$={(ev: any) => (qForm.child_count = Number((ev.target as HTMLInputElement).value))} />
                </div>
              </div>
              <div class="form-row"><label>线路说明</label>
                <textarea value={qForm.quotation_desc}
                  onInput$={(ev: any) => (qForm.quotation_desc = (ev.target as HTMLTextAreaElement).value)} />
              </div>
              <div class="form-row"><label>证据链接（逗号分隔）</label>
                <input type="text" value={qForm.evidence_urls}
                  onInput$={(ev: any) => (qForm.evidence_urls = (ev.target as HTMLInputElement).value)} />
              </div>
              <div class="form-row"><label>备注</label>
                <textarea value={qForm.remark}
                  onInput$={(ev: any) => (qForm.remark = (ev.target as HTMLTextAreaElement).value)} />
              </div>
              <div class="form-row"><label>如果此补正因为之前被退回，请简述失败/退回原因</label>
                <textarea value={qForm.fail_reason} placeholder="可选，将沉淀到追溯记录"
                  onInput$={(ev: any) => (qForm.fail_reason = (ev.target as HTMLTextAreaElement).value)} />
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn" onClick$={() => (ui.showQuotationUpdate = false)}>取消</button>
              <button class="btn btn-primary" onClick$={async () => {
                const eu = getEffectiveUser();
                if (!qForm.route_name) { await showToast("请填写线路名"); return; }
                submitAction("/api/orders/quotation/update", {
                  ...qForm,
                  evidence_urls: (qForm.evidence_urls || "").split(/[,，\s]+/).filter(Boolean),
                  submitted_by: eu?.id,
                  total_amount: qForm.adult_count * qForm.adult_price + qForm.child_count * qForm.child_price,
                }, "报价补正已提交", () => (ui.showQuotationUpdate = false));
              }}>提交补正</button>
            </div>
          </div>
        </div>
      )}

      {/* 提交报名 */}
      {ui.showEnrollmentSubmit && (
        <div class="modal-backdrop" onClick$={() => (ui.showEnrollmentSubmit = false)}>
          <div class="modal" onClick$={(e) => e.stopPropagation()}>
            <div class="modal-header"><h3>➕ 提交报名确认</h3><button class="modal-close" onClick$={() => (ui.showEnrollmentSubmit = false)}>×</button></div>
            <div class="modal-body">
              <div class="grid-2">
                <div class="form-row"><label>客户姓名 *</label>
                  <input type="text" value={ecForm.customer_name}
                    onInput$={(ev: any) => (ecForm.customer_name = (ev.target as HTMLInputElement).value)} />
                </div>
                <div class="form-row"><label>联系电话 *</label>
                  <input type="text" value={ecForm.customer_phone}
                    onInput$={(ev: any) => (ecForm.customer_phone = (ev.target as HTMLInputElement).value)} />
                </div>
                <div class="form-row"><label>付款状态</label>
                  <select value={ecForm.payment_status}
                    onChange$={(ev: any) => (ecForm.payment_status = (ev.target as HTMLSelectElement).value)}>
                    <option value="未支付">未支付</option>
                    <option value="部分支付">部分支付</option>
                    <option value="已支付">已支付</option>
                  </select>
                </div>
                <div class="form-row"><label>付款金额</label>
                  <input type="number" value={ecForm.payment_amount}
                    onInput$={(ev: any) => (ecForm.payment_amount = Number((ev.target as HTMLInputElement).value))} />
                </div>
              </div>
              <div class="form-row"><label>身份证号（多人用逗号分隔）</label>
                <textarea value={ecForm.id_card_list}
                  onInput$={(ev: any) => (ecForm.id_card_list = (ev.target as HTMLTextAreaElement).value)} />
              </div>
              <div class="form-row"><label>签约/付款证据（链接，逗号分隔）</label>
                <input type="text" value={ecForm.sign_evidence_urls}
                  onInput$={(ev: any) => (ecForm.sign_evidence_urls = (ev.target as HTMLInputElement).value)} />
              </div>
              <div class="form-row"><label>备注</label>
                <textarea value={ecForm.remark}
                  onInput$={(ev: any) => (ecForm.remark = (ev.target as HTMLTextAreaElement).value)} />
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn" onClick$={() => (ui.showEnrollmentSubmit = false)}>取消</button>
              <button class="btn btn-success" onClick$={async () => {
                if (!ecForm.customer_name || !ecForm.customer_phone) { await showToast("请填写客户信息"); return; }
                const eu = getEffectiveUser();
                submitAction("/api/orders/enrollment/submit", {
                  order_id: o.id,
                  customer_name: ecForm.customer_name,
                  customer_phone: ecForm.customer_phone,
                  id_card_list: (ecForm.id_card_list || "").split(/[,，\s]+/).filter(Boolean),
                  payment_status: ecForm.payment_status,
                  payment_amount: Number(ecForm.payment_amount),
                  sign_evidence_urls: (ecForm.sign_evidence_urls || "").split(/[,，\s]+/).filter(Boolean),
                  remark: ecForm.remark,
                  submitted_by: eu?.id,
                }, "报名确认已提交", () => (ui.showEnrollmentSubmit = false));
              }}>提交</button>
            </div>
          </div>
        </div>
      )}

      {/* 补正报名 */}
      {ui.showEnrollmentUpdate && (
        <div class="modal-backdrop" onClick$={() => (ui.showEnrollmentUpdate = false)}>
          <div class="modal" onClick$={(e) => e.stopPropagation()}>
            <div class="modal-header"><h3>✏️ 补正报名确认</h3><button class="modal-close" onClick$={() => (ui.showEnrollmentUpdate = false)}>×</button></div>
            <div class="modal-body">
              <div class="grid-2">
                <div class="form-row"><label>客户姓名</label>
                  <input type="text" value={ecForm.customer_name}
                    onInput$={(ev: any) => (ecForm.customer_name = (ev.target as HTMLInputElement).value)} />
                </div>
                <div class="form-row"><label>联系电话</label>
                  <input type="text" value={ecForm.customer_phone}
                    onInput$={(ev: any) => (ecForm.customer_phone = (ev.target as HTMLInputElement).value)} />
                </div>
                <div class="form-row"><label>付款状态</label>
                  <select value={ecForm.payment_status}
                    onChange$={(ev: any) => (ecForm.payment_status = (ev.target as HTMLSelectElement).value)}>
                    <option value="未支付">未支付</option><option value="部分支付">部分支付</option><option value="已支付">已支付</option>
                  </select>
                </div>
                <div class="form-row"><label>付款金额</label>
                  <input type="number" value={ecForm.payment_amount}
                    onInput$={(ev: any) => (ecForm.payment_amount = Number((ev.target as HTMLInputElement).value))} />
                </div>
              </div>
              <div class="form-row"><label>身份证号（逗号分隔）</label>
                <textarea value={ecForm.id_card_list}
                  onInput$={(ev: any) => (ecForm.id_card_list = (ev.target as HTMLTextAreaElement).value)} />
              </div>
              <div class="form-row"><label>签约/付款证据</label>
                <input type="text" value={ecForm.sign_evidence_urls}
                  onInput$={(ev: any) => (ecForm.sign_evidence_urls = (ev.target as HTMLInputElement).value)} />
              </div>
              <div class="form-row"><label>备注</label>
                <textarea value={ecForm.remark}
                  onInput$={(ev: any) => (ecForm.remark = (ev.target as HTMLTextAreaElement).value)} />
              </div>
              <div class="form-row"><label>失败/退回原因（可选）</label>
                <textarea value={ecForm.fail_reason}
                  onInput$={(ev: any) => (ecForm.fail_reason = (ev.target as HTMLTextAreaElement).value)} />
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn" onClick$={() => (ui.showEnrollmentUpdate = false)}>取消</button>
              <button class="btn btn-primary" onClick$={() => {
                const eu = getEffectiveUser();
                submitAction("/api/orders/enrollment/update", {
                  id: ecForm.id,
                  order_id: o.id,
                  customer_name: ecForm.customer_name,
                  customer_phone: ecForm.customer_phone,
                  id_card_list: (ecForm.id_card_list || "").split(/[,，\s]+/).filter(Boolean),
                  payment_status: ecForm.payment_status,
                  payment_amount: Number(ecForm.payment_amount),
                  sign_evidence_urls: (ecForm.sign_evidence_urls || "").split(/[,，\s]+/).filter(Boolean),
                  remark: ecForm.remark,
                  fail_reason: ecForm.fail_reason,
                  submitted_by: eu?.id,
                }, "报名确认补正已提交", () => (ui.showEnrollmentUpdate = false));
              }}>提交补正</button>
            </div>
          </div>
        </div>
      )}

      {/* 提交出团 */}
      {ui.showDepartureSubmit && (
        <div class="modal-backdrop" onClick$={() => (ui.showDepartureSubmit = false)}>
          <div class="modal" onClick$={(e) => e.stopPropagation()}>
            <div class="modal-header"><h3>➕ 提交出团审核</h3><button class="modal-close" onClick$={() => (ui.showDepartureSubmit = false)}>×</button></div>
            <div class="modal-body">
              <div class="grid-2">
                <div class="form-row"><label>导游姓名 *</label>
                  <input type="text" value={drForm.guide_name}
                    onInput$={(ev: any) => (drForm.guide_name = (ev.target as HTMLInputElement).value)} />
                </div>
                <div class="form-row"><label>导游电话 *</label>
                  <input type="text" value={drForm.guide_phone}
                    onInput$={(ev: any) => (drForm.guide_phone = (ev.target as HTMLInputElement).value)} />
                </div>
                <div class="form-row"><label>车牌号 *</label>
                  <input type="text" value={drForm.vehicle_plate}
                    onInput$={(ev: any) => (drForm.vehicle_plate = (ev.target as HTMLInputElement).value)} />
                </div>
                <div class="form-row"><label>司机姓名</label>
                  <input type="text" value={drForm.driver_name}
                    onInput$={(ev: any) => (drForm.driver_name = (ev.target as HTMLInputElement).value)} />
                </div>
              </div>
              <div class="form-row"><label>出发时间</label>
                <input type="text" value={drForm.departure_time} placeholder="如 2026-07-10 07:30"
                  onInput$={(ev: any) => (drForm.departure_time = (ev.target as HTMLInputElement).value)} />
              </div>
              <div class="form-row">
                <label>出团前检查项</label>
                <div class="checkbox-list">
                  {Object.keys(drForm.checklist).map((k) => (
                    <label key={k}>
                      <input type="checkbox" checked={!!drForm.checklist[k]}
                        onChange$={(ev: any) => (drForm.checklist[k] = ev.target.checked)} />
                      {k}
                    </label>
                  ))}
                </div>
              </div>
              <div class="form-row"><label>证据链接（逗号分隔）</label>
                <input type="text" value={drForm.evidence_urls}
                  onInput$={(ev: any) => (drForm.evidence_urls = (ev.target as HTMLInputElement).value)} />
              </div>
              <div class="form-row"><label>备注</label>
                <textarea value={drForm.remark}
                  onInput$={(ev: any) => (drForm.remark = (ev.target as HTMLTextAreaElement).value)} />
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn" onClick$={() => (ui.showDepartureSubmit = false)}>取消</button>
              <button class="btn btn-success" onClick$={async () => {
                if (!drForm.guide_name || !drForm.guide_phone || !drForm.vehicle_plate) { await showToast("请填写必填项"); return; }
                const eu = getEffectiveUser();
                submitAction("/api/orders/departure/submit", {
                  order_id: o.id,
                  guide_name: drForm.guide_name, guide_phone: drForm.guide_phone,
                  vehicle_plate: drForm.vehicle_plate, driver_name: drForm.driver_name,
                  departure_time: drForm.departure_time,
                  checklist_items: drForm.checklist,
                  evidence_urls: (drForm.evidence_urls || "").split(/[,，\s]+/).filter(Boolean),
                  remark: drForm.remark,
                  submitted_by: eu?.id,
                }, "出团审核已提交", () => (ui.showDepartureSubmit = false));
              }}>提交</button>
            </div>
          </div>
        </div>
      )}

      {/* 补正出团 */}
      {ui.showDepartureUpdate && (
        <div class="modal-backdrop" onClick$={() => (ui.showDepartureUpdate = false)}>
          <div class="modal" onClick$={(e) => e.stopPropagation()}>
            <div class="modal-header"><h3>✏️ 补正出团审核</h3><button class="modal-close" onClick$={() => (ui.showDepartureUpdate = false)}>×</button></div>
            <div class="modal-body">
              <div class="grid-2">
                <div class="form-row"><label>导游姓名</label>
                  <input type="text" value={drForm.guide_name}
                    onInput$={(ev: any) => (drForm.guide_name = (ev.target as HTMLInputElement).value)} />
                </div>
                <div class="form-row"><label>导游电话</label>
                  <input type="text" value={drForm.guide_phone}
                    onInput$={(ev: any) => (drForm.guide_phone = (ev.target as HTMLInputElement).value)} />
                </div>
                <div class="form-row"><label>车牌号</label>
                  <input type="text" value={drForm.vehicle_plate}
                    onInput$={(ev: any) => (drForm.vehicle_plate = (ev.target as HTMLInputElement).value)} />
                </div>
                <div class="form-row"><label>司机姓名</label>
                  <input type="text" value={drForm.driver_name}
                    onInput$={(ev: any) => (drForm.driver_name = (ev.target as HTMLInputElement).value)} />
                </div>
              </div>
              <div class="form-row"><label>出发时间</label>
                <input type="text" value={drForm.departure_time}
                  onInput$={(ev: any) => (drForm.departure_time = (ev.target as HTMLInputElement).value)} />
              </div>
              <div class="form-row">
                <label>出团前检查项</label>
                <div class="checkbox-list">
                  {Object.keys(drForm.checklist).map((k) => (
                    <label key={k}>
                      <input type="checkbox" checked={!!drForm.checklist[k]}
                        onChange$={(ev: any) => (drForm.checklist[k] = ev.target.checked)} />
                      {k}
                    </label>
                  ))}
                </div>
              </div>
              <div class="form-row"><label>证据链接</label>
                <input type="text" value={drForm.evidence_urls}
                  onInput$={(ev: any) => (drForm.evidence_urls = (ev.target as HTMLInputElement).value)} />
              </div>
              <div class="form-row"><label>备注</label>
                <textarea value={drForm.remark}
                  onInput$={(ev: any) => (drForm.remark = (ev.target as HTMLTextAreaElement).value)} />
              </div>
              <div class="form-row"><label>失败/退回原因（可选）</label>
                <textarea value={drForm.fail_reason}
                  onInput$={(ev: any) => (drForm.fail_reason = (ev.target as HTMLTextAreaElement).value)} />
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn" onClick$={() => (ui.showDepartureUpdate = false)}>取消</button>
              <button class="btn btn-primary" onClick$={() => {
                const eu = getEffectiveUser();
                submitAction("/api/orders/departure/update", {
                  id: drForm.id,
                  order_id: o.id,
                  guide_name: drForm.guide_name, guide_phone: drForm.guide_phone,
                  vehicle_plate: drForm.vehicle_plate, driver_name: drForm.driver_name,
                  departure_time: drForm.departure_time,
                  checklist_items: drForm.checklist,
                  evidence_urls: (drForm.evidence_urls || "").split(/[,，\s]+/).filter(Boolean),
                  remark: drForm.remark,
                  fail_reason: drForm.fail_reason,
                  submitted_by: eu?.id,
                }, "出团审核补正已提交", () => (ui.showDepartureUpdate = false));
              }}>提交补正</button>
            </div>
          </div>
        </div>
      )}

      {/* 复核 */}
      {(ui.showQuotationVerify || ui.showEnrollmentVerify || ui.showDepartureVerify) && (() => {
        const stage = ui.showQuotationVerify ? "线路报价" : ui.showEnrollmentVerify ? "报名确认" : "出团审核";
        const ep = ui.showQuotationVerify ? "/api/orders/quotation/verify" : ui.showEnrollmentVerify ? "/api/orders/enrollment/verify" : "/api/orders/departure/verify";
        const closeFn = ui.showQuotationVerify ? () => (ui.showQuotationVerify = false) : ui.showEnrollmentVerify ? () => (ui.showEnrollmentVerify = false) : () => (ui.showDepartureVerify = false);
        return (
          <div class="modal-backdrop" onClick$={closeFn}>
            <div class="modal" onClick$={(e) => e.stopPropagation()}>
              <div class="modal-header"><h3>🔍 运营复核 · {stage}</h3><button class="modal-close" onClick$={closeFn}>×</button></div>
              <div class="modal-body">
                <div class="form-row">
                  <label>复核结论</label>
                  <div style={{ display: "flex", gap: 16 }}>
                    <label style={{ cursor: "pointer" }}>
                      <input type="radio" checked={verifyForm.pass}
                        onChange$={() => (verifyForm.pass = true)} style={{ marginRight: 6 }} />通过
                    </label>
                    <label style={{ cursor: "pointer" }}>
                      <input type="radio" checked={!verifyForm.pass}
                        onChange$={() => (verifyForm.pass = false)} style={{ marginRight: 6 }} />不通过（退回补正）
                    </label>
                  </div>
                </div>
                <div class="form-row">
                  <label>复核说明 *</label>
                  <textarea value={verifyForm.remark}
                    placeholder={verifyForm.pass ? "请简要说明复核通过意见" : "请详细说明不通过的原因，便于补正人参考"}
                    onInput$={(ev: any) => (verifyForm.remark = (ev.target as HTMLTextAreaElement).value)} />
                </div>
              </div>
              <div class="modal-footer">
                <button class="btn" onClick$={closeFn}>取消</button>
                <button class={`btn ${verifyForm.pass ? "btn-success" : "btn-danger"}`} onClick$={async () => {
                  if (!verifyForm.remark) { await showToast("请填写复核说明"); return; }
                  const eu = getEffectiveUser();
                  submitAction(ep, {
                    order_id: o.id, stage,
                    pass: verifyForm.pass, remark: verifyForm.remark, reviewed_by: eu?.id,
                  }, `复核已${verifyForm.pass ? "通过" : "退回"}`, closeFn);
                }}>提交复核结论</button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 标记异常 */}
      {ui.showException && (
        <div class="modal-backdrop" onClick$={() => (ui.showException = false)}>
          <div class="modal" onClick$={(e) => e.stopPropagation()}>
            <div class="modal-header"><h3>⚠️ 标记异常（运营负责人）</h3><button class="modal-close" onClick$={() => (ui.showException = false)}>×</button></div>
            <div class="modal-body">
              <div class="form-row">
                <label>异常说明 *（不能是空白）</label>
                <textarea value={ui.exceptionReason}
                  placeholder="请详细描述异常原因，例如：客户临时取消、证件信息不符、天气原因延误等"
                  rows={4}
                  onInput$={(ev: any) => (ui.exceptionReason = (ev.target as HTMLTextAreaElement).value)}
                  onBlur$={() => (ui.exceptionReason = ui.exceptionReason.trim())} />
                {!ui.exceptionReason.trim() && (
                  <div style={{ color: "#dc2626", fontSize: 12, marginTop: 4 }}>⚠️ 请填写有效的异常说明（不能是空白）</div>
                )}
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn" onClick$={() => (ui.showException = false)}>取消</button>
              <button class="btn btn-danger" disabled={!ui.exceptionReason.trim()} onClick$={async () => {
                const trimmed = ui.exceptionReason.trim();
                if (!trimmed) { await showToast("请填写异常说明（不能是空白）"); return; }
                try {
                  const eu = getEffectiveUser();
                  await apiCall(`/api/orders/${o.id}/exception`, {
                    method: "POST",
                    body: JSON.stringify({
                      exception_reason: trimmed,
                      operator: eu?.id,
                    }),
                  });
                  ui.showException = false;
                  ui.exceptionReason = "";
                  await showToast("✅ 异常已标记");
                  await loadAll();
                } catch (e: any) {
                  await showToast("❌ " + e.message);
                  ui.exceptionReason = "";
                  await loadAll();
                }
              }}>确认标记</button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {ui.toast && (
        <div style={{
          position: "fixed", top: 24, left: "50%", transform: "translateX(-50%)", zIndex: 1000,
          background: "#111827", color: "#fff", padding: "12px 24px", borderRadius: 8, fontSize: 14, fontWeight: 500,
        }}>{ui.toast}</div>
      )}
    </div>
  );
});
