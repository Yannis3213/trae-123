import { useNavigate } from "@solidjs/router";
import { Component, createResource, createSignal, For, Show } from "solid-js";
import { Layout } from "../components/Layout";
import {
  api, FosterApplication, formatDate, getUser,
  healthStatusDisplay, pickupStatusDisplay, statusColor, statusDisplay
} from "../lib/api";

const LedgerPage: Component = () => {
  const nav = useNavigate();
  const user = getUser();
  const [refresh, setRefresh] = createSignal(0);

  const [clue, setClue] = createSignal("");
  const [status, setStatus] = createSignal("");
  const [owner, setOwner] = createSignal("");
  const [health, setHealth] = createSignal("");
  const [pickup, setPickup] = createSignal("");
  const [overdueOnly, setOverdueOnly] = createSignal(false);

  const [apps] = createResource(
    () => ({ clue: clue(), status: status(), owner: owner(), health: health(), pickup: pickup(), overdue: overdueOnly(), refresh: refresh() }),
    async (p) => {
      if (!user) return [];
      const params: Record<string, any> = {};
      if (p.clue) params.clue_no = p.clue;
      if (p.status) params.status = p.status;
      if (p.owner) params.owner_name = p.owner;
      if (p.health) params.health_check_status = p.health;
      if (p.pickup) params.pickup_confirm_status = p.pickup;
      if (p.overdue) params.overdue_only = "true";
      const res = await api.listApplications(params);
      return res.code === 0 ? (res.data || []) : [];
    }
  );

  return (
    <Layout>
      <div class="page-title">📚 寄养申请台账 · 处理结果沉淀</div>

      <div class="alert-box alert-info">
        台账功能：支持按<strong>寄养预约线索编号</strong>筛选，能追到<strong>健康检查</strong>和<strong>接回确认</strong>的核验状态；
        所有状态变更、补正、退回、签收结果永久留痕在后端 SQLite 中。
      </div>

      <div class="card">
        <div class="card-title">筛选条件</div>
        <div class="filter-bar">
          <div class="form-item">
            <label>寄养预约线索编号</label>
            <input placeholder="如：线索-2026-0001" value={clue()} onInput={(e) => setClue(e.target.value)} />
          </div>
          <div class="form-item">
            <label>主人姓名</label>
            <input placeholder="模糊查询" value={owner()} onInput={(e) => setOwner(e.target.value)} />
          </div>
          <div class="form-item">
            <label>状态</label>
            <select value={status()} onChange={(e) => setStatus(e.target.value)}>
              <option value="">全部</option>
              <option value="pending_sign">待签收</option>
              <option value="abnormal_return">异常回传</option>
              <option value="signed">签收完成</option>
            </select>
          </div>
          <div class="form-item">
            <label>健康检查</label>
            <select value={health()} onChange={(e) => setHealth(e.target.value)}>
              <option value="">全部</option>
              <option value="pending">待检查</option>
              <option value="passed">已通过</option>
              <option value="rejected">未通过</option>
              <option value="missing">缺证据</option>
            </select>
          </div>
          <div class="form-item">
            <label>接回确认</label>
            <select value={pickup()} onChange={(e) => setPickup(e.target.value)}>
              <option value="">全部</option>
              <option value="pending">待确认</option>
              <option value="confirmed">已确认</option>
            </select>
          </div>
          <div class="form-item">
            <label>&nbsp;</label>
            <div class="btn-group">
              <label style={{ fontSize: 13, display: "flex", alignItems: "center", gap: 4, color: "#374151" }}>
                <input type="checkbox" checked={overdueOnly()} onChange={(e) => setOverdueOnly(e.target.checked)} />
                仅逾期
              </label>
              <button class="btn btn-primary btn-sm" onClick={() => setRefresh(refresh() + 1)}>🔍 查询</button>
              <button class="btn btn-outline btn-sm" onClick={() => {
                setClue(""); setStatus(""); setOwner(""); setHealth(""); setPickup(""); setOverdueOnly(false); setRefresh(refresh() + 1);
              }}>重置</button>
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-title">台账数据 · 共 {(apps() || []).length} 条</div>
        <div class="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>线索编号</th>
                <th>主人/宠物</th>
                <th>寄养区间</th>
                <th>时限</th>
                <th>状态</th>
                <th>健康检查</th>
                <th>接回确认</th>
                <th>更新时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <For each={apps()}>
                {(a: FosterApplication) => {
                  const hasConflict = !!a.last_conflict_reason && !!a.last_correction_target;
                  const rowCls =
                    hasConflict ? "row-warn"
                      : a.is_overdue === 1 ? "row-alert"
                        : a.status === "abnormal_return" ? "row-warn"
                          : "";
                  return (
                    <tr class={rowCls}>
                      <td style={{ fontWeight: 600 }}>
                        {a.clue_no}
                        <Show when={a.is_overdue === 1}>
                          <span class="tag tag-overdue" style={{ marginLeft: 6 }}>已逾期</span>
                        </Show>
                        <Show when={hasConflict}>
                          <span class="tag tag-conflict" style={{ marginLeft: 6 }}>⚡ 状态冲突</span>
                        </Show>
                      </td>
                      <td>
                        <div>{a.owner_name} ({a.owner_phone})</div>
                        <div style={{ color: "#6b7280", fontSize: 12, marginTop: 2 }}>
                          {a.pet_name} · {a.pet_type}/{a.pet_breed} · {a.pet_age}岁{a.pet_gender}
                        </div>
                      </td>
                      <td style={{ fontSize: 12 }}>
                        {formatDate(a.start_date)}
                        <div style={{ color: "#9ca3af" }}>至 {formatDate(a.end_date)}</div>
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
                        <span class={`badge ${a.health_check_status === "passed" ? "badge-green" : a.health_check_status === "missing" || a.health_check_status === "rejected" ? "badge-red" : "badge-gray"}`}>
                          {healthStatusDisplay(a.health_check_status)}
                        </span>
                      </td>
                      <td>
                        <span class={`badge ${a.pickup_confirm_status === "confirmed" ? "badge-green" : "badge-gray"}`}>
                          {pickupStatusDisplay(a.pickup_confirm_status)}
                        </span>
                      </td>
                      <td>{formatDate(a.updated_at)}</td>
                      <td>
                        <button class="btn btn-outline btn-sm" onClick={() => nav(`/application/${a.id}`)}>详情 / 追迹</button>
                      </td>
                    </tr>
                  );
                }}
              </For>
              <Show when={(apps() || []).length === 0}>
                <tr>
                  <td colspan="9"><div class="empty-state">无匹配记录</div></td>
                </tr>
              </Show>
            </tbody>
          </table>
        </div>
      </div>
    </Layout>
  );
};

export default LedgerPage;
