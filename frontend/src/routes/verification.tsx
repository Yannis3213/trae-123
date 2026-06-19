import { A, useNavigate } from "@solidjs/router";
import { Component, createResource, createSignal, For, Show } from "solid-js";
import { Layout } from "../components/Layout";
import { api, FosterApplication, formatDate, getUser, healthStatusDisplay, pickupStatusDisplay, statusColor, statusDisplay } from "../lib/api";

const VerificationPage: Component = () => {
  const nav = useNavigate();
  const user = getUser();
  const [refresh, setRefresh] = createSignal(0);

  const [apps] = createResource(
    () => refresh(),
    async () => {
      if (!user) return [];
      const params: Record<string, any> = {};
      if (user.role === "veterinarian") params.handler_id = user.id;
      const res = await api.listApplications(params);
      const all = res.code === 0 ? (res.data || []) : [];
      return all.filter((a) => a.status !== "signed");
    }
  );

  const pendingItems = () => (apps() || []).filter((a) => a.status === "pending_sign" && a.is_overdue === 0);
  const overdueItems = () => (apps() || []).filter((a) => a.is_overdue === 1);
  const abnormalItems = () => (apps() || []).filter((a) => a.status === "abnormal_return");

  return (
    <Layout>
      <div class="page-title">📋 过程核验 · 办理工作区</div>

      <div class="alert-box alert-info">
        说明：从兽医师接手寄养申请开始，系统自动检查材料完整度和时限。办理时同步留下<span style={{ fontWeight: 600 }}>状态、证据、异常原因</span>；
        进入下一步前校验<span style={{ fontWeight: 600 }}>补正原因、退回意见、上一处理人结果</span>，
        发生<span style={{ fontWeight: 600, color: "#dc2626" }}>状态冲突时保留原值</span>，提示谁需要补正。
      </div>

      <div class="card">
        <div class="card-title">🔴 已逾期 · 超时限未处理申请 ({overdueItems().length})</div>
        <Show when={overdueItems().length === 0}>
          <div class="empty-state">暂无逾期</div>
        </Show>
        <ListTable data={overdueItems()} rowClass="row-alert" nav={nav} onRefresh={() => setRefresh(refresh() + 1)} />
      </div>

      <div class="card">
        <div class="card-title">🟡 待签收 · 材料核验 ({pendingItems().length})</div>
        <Show when={pendingItems().length === 0}>
          <div class="empty-state">暂无待签收</div>
        </Show>
        <ListTable data={pendingItems()} nav={nav} onRefresh={() => setRefresh(refresh() + 1)} />
      </div>

      <div class="card">
        <div class="card-title">🔴 异常回传 · 等待补正 ({abnormalItems().length})</div>
        <Show when={abnormalItems().length === 0}>
          <div class="empty-state">暂无异常回传</div>
        </Show>
        <ListTable data={abnormalItems()} rowClass="row-warn" nav={nav} onRefresh={() => setRefresh(refresh() + 1)} />
        <div style={{ marginTop: 12 }}>
          <A href="/corrections" class="btn btn-warning btn-sm">📣 前往补正入口处理 →</A>
        </div>
      </div>
    </Layout>
  );
};

const ListTable: Component<{ data: FosterApplication[]; rowClass?: string; nav: any; onRefresh: () => void }> = (p) => {
  return (
    <div class="table-wrapper">
      <table>
        <thead>
          <tr>
            <th>线索编号</th>
            <th>主人/宠物</th>
            <th>时限截止</th>
            <th>状态 / 冲突</th>
            <th>健康检查</th>
            <th>接回确认</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <For each={p.data}>
            {(a) => {
              const hasConflict = !!a.last_conflict_reason && !!a.last_correction_target;
              const rowCls = hasConflict ? "row-warn" : p.rowClass;
              return (
                <tr class={rowCls}>
                  <td style={{ fontWeight: 600 }}>
                    {a.clue_no}
                    <Show when={a.is_overdue === 1}>
                      <span class="tag tag-overdue" style={{ marginLeft: 6 }}>逾期</span>
                    </Show>
                    <Show when={hasConflict}>
                      <span class="tag tag-conflict" style={{ marginLeft: 6 }}>⚡ 冲突</span>
                    </Show>
                  </td>
                  <td>
                    <div>{a.owner_name} ({a.owner_phone})</div>
                    <div style={{ color: "#6b7280", fontSize: 12, marginTop: 2 }}>
                      {a.pet_name} · {a.pet_breed} · {a.pet_age}岁
                    </div>
                  </td>
                  <td>{formatDate(a.deadline)}</td>
                  <td>
                    <span class="badge" style={{ background: statusColor(a.status) + "22", color: statusColor(a.status) }}>
                      {statusDisplay(a.status)}
                    </span>
                    <Show when={hasConflict}>
                      <div style={{ marginTop: 4, fontSize: 11, color: "#b45309", lineHeight: 1.4 }}>
                        <div>🔒 原值：{a.last_preserved_status ? statusDisplay(a.last_preserved_status) : statusDisplay(a.status)}</div>
                        <div>🎯 补正：{a.last_correction_target}</div>
                      </div>
                    </Show>
                  </td>
                <td>
                  <span class={`badge ${a.health_check_status === "passed" ? "badge-green" : a.health_check_status === "missing" ? "badge-red" : a.health_check_status === "rejected" ? "badge-red" : "badge-gray"}`}>
                    {healthStatusDisplay(a.health_check_status)}
                  </span>
                </td>
                <td>
                  <span class={`badge ${a.pickup_confirm_status === "confirmed" ? "badge-green" : "badge-gray"}`}>
                    {pickupStatusDisplay(a.pickup_confirm_status)}
                  </span>
                </td>
                <td>
                  <div class="btn-group">
                    <button class="btn btn-primary btn-sm" onClick={() => p.nav(`/application/${a.id}`)}>核验办理</button>
                  </div>
                </td>
              </tr>
            )}
          </For>
        </tbody>
      </table>
    </div>
  );
};

export default VerificationPage;
