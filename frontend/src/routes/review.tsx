import { useNavigate } from "@solidjs/router";
import { Component, createResource, createSignal, For, Show } from "solid-js";
import { Layout } from "../components/Layout";
import { api, FosterApplication, formatDate, getUser, healthStatusDisplay, pickupStatusDisplay, statusColor, statusDisplay } from "../lib/api";

const ReviewPage: Component = () => {
  const nav = useNavigate();
  const user = getUser();
  const [refresh, setRefresh] = createSignal(0);

  const [apps] = createResource(
    () => refresh(),
    async () => {
      if (!user) return [];
      const res = await api.listApplications({});
      return res.code === 0 ? (res.data || []) : [];
    }
  );

  const forReview = () => (apps() || []).filter((a) => a.status === "pending_sign");
  const archived = () => (apps() || []).filter((a) => a.status === "signed");
  const returned = () => (apps() || []).filter((a) => a.status === "abnormal_return");

  return (
    <Layout>
      <div class="page-title">✅ 复核归档工作区</div>

      <div class="alert-box alert-info">
        复核规则：<strong>进入下一步（签收完成）前</strong>，后端自动校验：补正原因是否齐全、退回意见是否已填写、上一处理人的处理结果是否确认；
        <br />健康检查状态=已通过 &amp; 接回确认=已确认 &amp; 证据链已上传 → 才能签收完成；<br />
        如发生<span style={{ color: "#dc2626", fontWeight: 600 }}>状态冲突</span>（多人并发操作），系统保留原值并提示需要谁补正。
      </div>

      <div class="card">
        <div class="card-title">📌 待复核 ({forReview().length})</div>
        <Show when={forReview().length === 0}>
          <div class="empty-state">暂无待复核申请</div>
        </Show>
        <ReviewTable list={forReview()} nav={nav} />
      </div>

      <div class="card">
        <div class="card-title">📥 退回中 · 需补正 ({returned().length})</div>
        <Show when={returned().length === 0}>
          <div class="empty-state">暂无退回补正中的申请</div>
        </Show>
        <ReviewTable list={returned()} nav={nav} rowClass="row-warn" />
      </div>

      <div class="card">
        <div class="card-title">📚 已归档 ({archived().length})</div>
        <Show when={archived().length === 0}>
          <div class="empty-state">暂无已归档申请</div>
        </Show>
        <ReviewTable list={archived()} nav={nav} />
      </div>
    </Layout>
  );
};

const ReviewTable: Component<{ list: FosterApplication[]; nav: any; rowClass?: string }> = (p) => (
  <div class="table-wrapper">
    <table>
      <thead>
        <tr>
          <th>线索</th>
          <th>寄养信息</th>
          <th>健康检查</th>
          <th>接回确认</th>
          <th>状态 / 冲突</th>
          <th>登记时间</th>
          <th>操作</th>
        </tr>
      </thead>
      <tbody>
        <For each={p.list}>
          {(a) => {
            const hasConflict = !!a.last_conflict_reason && !!a.last_correction_target;
            const rowCls = hasConflict ? "row-warn" : p.rowClass;
            return (
              <tr class={rowCls}>
                <td style={{ fontWeight: 600 }}>
                  {a.clue_no}
                  <Show when={hasConflict}>
                    <span class="tag tag-conflict" style={{ marginLeft: 6 }}>⚡ 冲突</span>
                  </Show>
                </td>
                <td>
                  <div>{a.owner_name} · {a.owner_phone}</div>
                  <div style={{ color: "#6b7280", fontSize: 12 }}>{a.pet_name} ({a.pet_breed} · {a.pet_age}岁)</div>
                </td>
                <td>
                  <span class={`badge ${a.health_check_status === "passed" ? "badge-green" : a.health_check_status === "rejected" || a.health_check_status === "missing" ? "badge-red" : "badge-gray"}`}>
                    {healthStatusDisplay(a.health_check_status)}
                  </span>
                </td>
                <td>
                  <span class={`badge ${a.pickup_confirm_status === "confirmed" ? "badge-green" : "badge-gray"}`}>
                    {pickupStatusDisplay(a.pickup_confirm_status)}
                  </span>
                </td>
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
                <td>{formatDate(a.created_at)}</td>
                <td>
                  <button class="btn btn-outline btn-sm" onClick={() => p.nav(`/application/${a.id}`)}>查看详情 / 复核</button>
                </td>
              </tr>
            );
          }}
        </For>
      </tbody>
    </table>
  </div>
);

export default ReviewPage;
