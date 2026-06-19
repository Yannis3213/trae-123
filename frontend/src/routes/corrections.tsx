import { useNavigate } from "@solidjs/router";
import { Component, createEffect, createResource, createSignal, For, Show } from "solid-js";
import { Layout } from "../components/Layout";
import {
  api, AuditLog, CorrectionRequest, FosterApplication, formatDate, getUser,
  statusColor, statusDisplay
} from "../lib/api";

const CorrectionsPage: Component = () => {
  const nav = useNavigate();
  const user = getUser();
  const [refresh, setRefresh] = createSignal(0);
  const [filter, setFilter] = createSignal<"all" | "my" | "pending" | "resolved">("all");

  const [apps] = createResource(
    () => refresh(),
    async () => {
      if (!user) return [];
      const r = await api.listApplications({});
      return r.code === 0 ? (r.data || []) : [];
    }
  );

  const [allCorrs, setAllCorrs] = createSignal<CorrectionRequest[]>([]);
  const [allApps, setAllApps] = createSignal<FosterApplication[]>([]);
  const [allLogs, setAllLogs] = createSignal<AuditLog[]>([]);

  createEffect(async () => {
    const list = apps();
    if (!list || list.length === 0) return;
    setAllApps(list);
    const cors: CorrectionRequest[] = [];
    const logs: AuditLog[] = [];
    for (const a of list) {
      const rc = await api.getCorrections(a.id);
      if (rc.code === 0 && rc.data) cors.push(...rc.data);
      const rl = await api.getAuditLogs(a.id);
      if (rl.code === 0 && rl.data) logs.push(...rl.data);
    }
    setAllCorrs(cors.sort((a, b) => b.created_at.localeCompare(a.created_at)));
    setAllLogs(logs.sort((a, b) => b.created_at.localeCompare(a.created_at)));
  });

  const filtered = () => {
    const me = user?.id || "";
    const list = allCorrs();
    return list.filter((c) => {
      if (filter() === "my") {
        return c.target_handler.includes(me) || c.requester_id === me;
      }
      if (filter() === "pending") return c.status === "pending";
      if (filter() === "resolved") return c.status === "resolved";
      return true;
    });
  };

  const abnormalApps = () => allApps().filter((a) => a.status === "abnormal_return" || a.is_overdue === 1);

  const conflictLogs = () => allLogs().filter((l) => l.status_conflict === 1);

  const resolveOne = async (cid: string) => {
    if (!user) return;
    const note = prompt("请输入补正完成说明：", "已按要求补正相关材料，请复核。");
    if (note === null) return;
    const r = await api.resolveCorrection(cid, { operator_id: user.id, note });
    if (r.code === 0) {
      alert("补正完成：" + (r.data || ""));
      setRefresh(refresh() + 1);
    } else {
      alert("操作失败：" + r.message);
    }
  };

  return (
    <Layout>
      <div class="page-title">📣 补正入口 · 异常与待办中心</div>

      <div class="alert-box alert-warning">
        <strong>说明：</strong>此处集中展示所有需要补正的申请：
        <br />① <strong>退回补正</strong>（status=异常回传，有 correction_requests 记录）；
        <br />② <strong>状态冲突保留原值</strong>（审计日志 status_conflict=1，need_correction_from 已明确目标人）；
        <br />③ <strong>已逾期未处理</strong>（is_overdue=1）。
        <br />所有<strong>异常原因</strong>均已落地到 SQLite（audit_logs.reason / correction_requests.reason），不仅存于前端状态。
      </div>

      <div class="stats-grid">
        <div class="stat-card red">
          <div class="stat-label">异常回传申请</div>
          <div class="stat-value">{abnormalApps().filter((a) => a.status === "abnormal_return").length}</div>
        </div>
        <div class="stat-card red">
          <div class="stat-label">已逾期未处理</div>
          <div class="stat-value">{abnormalApps().filter((a) => a.is_overdue === 1).length}</div>
        </div>
        <div class="stat-card yellow">
          <div class="stat-label">状态冲突次数</div>
          <div class="stat-value">{conflictLogs().length}</div>
        </div>
        <div class="stat-card yellow">
          <div class="stat-label">待解决补正请求</div>
          <div class="stat-value">{allCorrs().filter((c) => c.status === "pending").length}</div>
        </div>
        <div class="stat-card green">
          <div class="stat-label">已解决补正</div>
          <div class="stat-value">{allCorrs().filter((c) => c.status === "resolved").length}</div>
        </div>
      </div>

      <div class="card">
        <div class="card-title">异常申请列表（可直接跳转办理）</div>
        <div class="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>线索编号</th>
                <th>申请人/宠物</th>
                <th>当前状态</th>
                <th>异常类型</th>
                <th>异常原因（取自后端SQLite）</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <For each={abnormalApps()}>
                {(a) => {
                  const hasConflict = !!a.last_conflict_reason && !!a.last_correction_target;
                  const reasonLog = allLogs()
                    .filter((l) => l.application_id === a.id && (l.status_conflict === 1 || l.reason))
                    .sort((x, y) => y.created_at.localeCompare(x.created_at))[0];
                  const tag = a.is_overdue === 1 ? "已逾期" : (a.status === "abnormal_return" ? "退回补正中" : "状态冲突");
                  return (
                    <tr class={hasConflict ? "row-warn" : a.is_overdue === 1 ? "row-alert" : "row-warn"}>
                      <td style={{ fontWeight: 600 }}>
                        {a.clue_no}
                        <Show when={a.is_overdue === 1}>
                          <span class="tag tag-overdue" style={{ marginLeft: 6 }}>已逾期</span>
                        </Show>
                        <Show when={hasConflict}>
                          <span class="tag tag-conflict" style={{ marginLeft: 6 }}>⚡ 状态冲突</span>
                        </Show>
                      </td>
                      <td>{a.owner_name} / {a.pet_name}({a.pet_breed})</td>
                      <td>
                        <span class="badge" style={{ background: statusColor(a.status) + "22", color: statusColor(a.status) }}>
                          {statusDisplay(a.status)}
                        </span>
                        <Show when={hasConflict && a.last_preserved_status}>
                          <div style={{ fontSize: 11, color: "#b45309", marginTop: 2 }}>
                            🔒 原值保留：{statusDisplay(a.last_preserved_status)}
                          </div>
                        </Show>
                      </td>
                      <td>
                        <span class={`badge ${a.is_overdue === 1 ? "badge-red" : "badge-yellow"}`}>{tag}</span>
                      </td>
                      <td style={{ color: "#991b1b", fontSize: 12, maxWidth: 360 }}>
                        {a.last_conflict_reason || reasonLog?.reason || (a.is_overdue === 1 ? `超过处理时限：${formatDate(a.deadline)}` : "-")}
                        <Show when={a.last_correction_target || reasonLog?.correction_target}>
                          <div style={{ marginTop: 2, fontWeight: 600 }}>
                            🎯 通知补正人：{a.last_correction_target || reasonLog?.correction_target}
                          </div>
                        </Show>
                        <Show when={hasConflict}>
                          <div style={{ marginTop: 2 }}>
                            <span class="tag tag-conflict">状态冲突已保留原值</span>
                          </div>
                        </Show>
                      </td>
                      <td>
                        <button class="btn btn-primary btn-sm" onClick={() => nav(`/application/${a.id}`)}>去办理 / 补正</button>
                      </td>
                    </tr>
                  );
                }}
              </For>
              <Show when={abnormalApps().length === 0}>
                <tr>
                  <td colspan="6"><div class="empty-state">🎉 暂无异常申请，所有寄养申请流程正常</div></td>
                </tr>
              </Show>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-title">补正请求明细表（来自后端 correction_requests 表）
          <div class="tabs-switch" style={{ marginLeft: "auto", marginBottom: 0 }}>
            <button class={filter() === "all" ? "active" : ""} onClick={() => setFilter("all")}>全部</button>
            <button class={filter() === "my" ? "active" : ""} onClick={() => setFilter("my")}>与我相关</button>
            <button class={filter() === "pending" ? "active" : ""} onClick={() => setFilter("pending")}>待处理</button>
            <button class={filter() === "resolved" ? "active" : ""} onClick={() => setFilter("resolved")}>已解决</button>
          </div>
        </div>
        <div class="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>对应线索</th>
                <th>发起人</th>
                <th>目标补正人</th>
                <th>冲突类型</th>
                <th>异常/补正原因</th>
                <th>需补正字段</th>
                <th>状态</th>
                <th>时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <For each={filtered()}>
                {(c) => {
                  const typeMap: Record<string, string> = {
                    return: "退回补正",
                    handler_conflict: "处理人冲突",
                    missing_evidence: "材料缺失",
                    return_no_opinion: "退回无意见",
                    correction_no_reason: "补正无原因",
                  };
                  const typeLabel = (c.conflict_type && typeMap[c.conflict_type]) || c.conflict_type || "补正";
                  const typeBadge = c.conflict_type && c.conflict_type !== "return" ? "tag-conflict" : "tag-overdue";
                  return (
                    <tr class={c.status === "pending" ? "row-warn" : ""}>
                      <td style={{ fontWeight: 600 }}>
                        <a href="javascript:void(0)" onClick={() => nav(`/application/${c.application_id}`)}>
                          {c.clue_no} ↗
                        </a>
                      </td>
                      <td>{c.requester_name}</td>
                      <td style={{ color: "#b91c1c", fontWeight: 600 }}>{c.target_handler}</td>
                      <td>
                        <span class={`tag ${typeBadge}`}>{typeLabel}</span>
                      </td>
                      <td style={{ maxWidth: 320 }}>{c.reason}</td>
                    <td>
                      <For each={(() => { try { return JSON.parse(c.field_list); } catch { return []; } })()}>
                        {(f: string) => <span class="badge badge-red" style={{ marginRight: 4 }}>{f}</span>}
                      </For>
                    </td>
                    <td>
                      <span class={`badge ${c.status === "resolved" ? "badge-green" : "badge-yellow"}`}>
                        {c.status === "resolved" ? "✅ 已解决" : "⏳ 待处理"}
                      </span>
                    </td>
                    <td style={{ fontSize: 12 }}>
                      {formatDate(c.created_at)}
                      <Show when={c.resolved_at}>
                        <div style={{ color: "#059669" }}>解决: {formatDate(c.resolved_at)}</div>
                      </Show>
                    </td>
                    <td>
                      <Show when={c.status !== "resolved"}>
                        <button class="btn btn-success btn-sm" onClick={() => resolveOne(c.id)}>
                          标记补正完成
                        </button>
                      </Show>
                    </td>
                  </tr>
                )}
              </For>
              <Show when={filtered().length === 0}>
                <tr>
                  <td colspan="8"><div class="empty-state">没有匹配的补正请求</div></td>
                </tr>
              </Show>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-title">状态冲突日志（audit_logs status_conflict=1）</div>
        <div class="timeline">
          <For each={conflictLogs()}>
            {(l) => (
              <div class="timeline-item warning">
                <div class="timeline-dot"></div>
                <div class="timeline-head">
                  <span class="action">
                    <span class="tag tag-conflict" style={{ marginRight: 6 }}>状态冲突</span>
                    {l.action}
                  </span>
                  <span class="op">{l.operator_name}</span>
                  <span class="time">{formatDate(l.created_at)}</span>
                </div>
                <div class="timeline-body">
                  <div style={{ color: "#b91c1c", fontWeight: 600 }}>
                    ⚠️ 保留原值：{l.preserved_status ? statusDisplay(l.preserved_status) : l.to_status ? statusDisplay(l.to_status) : ""}（{l.clue_no || l.application_id}）
                  </div>
                  {l.reason && <div style={{ marginTop: 4 }}>冲突原因：{l.reason}</div>}
                  {l.correction_target && <div style={{ marginTop: 4, color: "#92400e", fontWeight: 600 }}>🎯 需要由 {l.correction_target} 补正后再继续</div>}
                </div>
              </div>
            )}
          </For>
          <Show when={conflictLogs().length === 0}>
            <div class="empty-state">暂无状态冲突记录</div>
          </Show>
        </div>
      </div>
    </Layout>
  );
};

export default CorrectionsPage;
