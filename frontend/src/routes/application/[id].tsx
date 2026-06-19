import { useNavigate, useParams } from "@solidjs/router";
import { Component, createEffect, createResource, createSignal, For, Show } from "solid-js";
import { Layout } from "../../components/Layout";
import {
  api, AuditLog, CorrectionRequest, formatDate, FosterApplication, getUser,
  healthStatusDisplay, pickupStatusDisplay, statusColor, statusDisplay
} from "../../lib/api";

const ApplicationDetail: Component = () => {
  const params = useParams();
  const nav = useNavigate();
  const user = getUser();
  const id = () => params.id;
  const [refresh, setRefresh] = createSignal(0);
  const [resultMsg, setResultMsg] = createSignal<{ type: "ok" | "warn" | "err"; text: string; correction?: string } | null>(null);

  const [app] = createResource(
    () => ({ id: id(), refresh: refresh() }),
    async (p) => {
      const r = await api.getApplication(p.id);
      return r.code === 0 ? (r.data as FosterApplication) : null;
    }
  );
  const [logs] = createResource(() => ({ id: id(), refresh: refresh() }),
    async (p) => { const r = await api.getAuditLogs(p.id); return r.code === 0 ? (r.data as AuditLog[]) : []; });
  const [corrs] = createResource(() => ({ id: id(), refresh: refresh() }),
    async (p) => { const r = await api.getCorrections(p.id); return r.code === 0 ? (r.data as CorrectionRequest[]) : []; });

  const [action, setAction] = createSignal<"sign" | "return" | "correction" | null>(null);

  const [toHealth, setToHealth] = createSignal("");
  const [toPickup, setToPickup] = createSignal("");
  const [evidence, setEvidence] = createSignal('{\n  "vaccine_cert": "",\n  "health_report": "",\n  "blood_test": "",\n  "pickup_signature": ""\n}');
  const [returnOpinion, setReturnOpinion] = createSignal("");
  const [correctionReason, setCorrectionReason] = createSignal("");
  const [prevResult, setPrevResult] = createSignal("");

  createEffect(() => {
    if (app()) {
      setToHealth(app()!.health_check_status);
      setToPickup(app()!.pickup_confirm_status);
    }
  });

  const doStatusChange = async (target: "pending_sign" | "abnormal_return" | "signed") => {
    setResultMsg(null);
    let evidenceObj: any = undefined;
    if (target === "signed") {
      try { evidenceObj = JSON.parse(evidence()); }
      catch { return setResultMsg({ type: "err", text: "❌ 证据链 JSON 格式错误，请修正后提交" }); }
    }
    const res = await api.updateStatus(id(), {
      operator_id: user!.id,
      to_status: target,
      correction_reason: target === "pending_sign" ? correctionReason() || undefined : undefined,
      return_opinion: target === "abnormal_return" ? returnOpinion() || undefined : undefined,
      previous_handler_result: prevResult() || undefined,
      evidence: evidenceObj,
      health_check_status: toHealth() || undefined,
      pickup_confirm_status: toPickup() || undefined,
    });
    if (res.code !== 0 || !res.data) {
      setResultMsg({ type: "err", text: "❌ " + (res.message || "操作失败") });
    } else if (res.data.conflict) {
      setResultMsg({
        type: "warn",
        text: "⚠️ " + res.data.message,
        correction: res.data.need_correction_from,
      });
    } else {
      setResultMsg({ type: "ok", text: "✅ " + res.data.message });
      setAction(null);
      setRefresh(refresh() + 1);
    }
  };

  const resolveCorrection = async (cid: string, note: string) => {
    if (!confirm("确认将此补正请求标记为已完成？")) return;
    const res = await api.resolveCorrection(cid, { operator_id: user!.id, note });
    if (res.code === 0) {
      setResultMsg({ type: "ok", text: "✅ " + (res.data || "补正已完成") });
      setRefresh(refresh() + 1);
    } else {
      setResultMsg({ type: "err", text: "❌ " + res.message });
    }
  };

  if (!app()) {
    return (
      <Layout>
        <div class="page-title">加载中...</div>
        <div class="empty-state">申请不存在或加载失败</div>
      </Layout>
    );
  }

  const a = app()!;
  const hasConflict = !!a.last_conflict_reason && !!a.last_correction_target;

  return (
    <Layout>
      <div class="page-title">
        <button class="btn btn-outline btn-sm" onClick={() => nav(-1)} style={{ marginRight: 12 }}>← 返回</button>
        寄养申请详情 · {a.clue_no}
        <span class="badge" style={{ background: statusColor(a.status) + "22", color: statusColor(a.status), marginLeft: 12 }}>
          {statusDisplay(a.status)}
        </span>
        <Show when={a.is_overdue === 1}>
          <span class="tag tag-overdue" style={{ marginLeft: 8 }}>⚠️ 已逾期</span>
        </Show>
        <Show when={hasConflict}>
          <span class="tag tag-conflict" style={{ marginLeft: 8 }}>⚡ 状态冲突</span>
        </Show>
      </div>

      <Show when={hasConflict}>
        <div class="alert-box alert-warning" style={{ borderLeft: "4px solid #d97706" }}>
          <div>
            <strong>⚡ 状态冲突告警 · 原值已保留</strong>
            <div style={{ marginTop: 6 }}>
              📌 保留状态：<code style={{ background: "#fef3c7", padding: "2px 6px", borderRadius: 4 }}>
                {a.last_preserved_status ? statusDisplay(a.last_preserved_status) : statusDisplay(a.status)}
              </code>
            </div>
            <div style={{ marginTop: 4 }}>
              🎯 需要补正：<span style={{ fontWeight: 600, color: "#b91c1c" }}>{a.last_correction_target}</span>
            </div>
            <div style={{ marginTop: 4 }}>
              📝 冲突原因：{a.last_conflict_reason}
            </div>
          </div>
        </div>
      </Show>

      <Show when={resultMsg()}>
        <div class={`alert-box ${resultMsg()!.type === "ok" ? "alert-success" : resultMsg()!.type === "warn" ? "alert-warning" : "alert-danger"}`}>
          <div>
            <strong>{resultMsg()!.text}</strong>
            <Show when={resultMsg()!.correction}>
              <div style={{ marginTop: 6 }}>
                🎯 需要补正人员：<span style={{ fontWeight: 600, color: "#b91c1c" }}>{resultMsg()!.correction}</span>
              </div>
            </Show>
          </div>
        </div>
      </Show>

      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-label">健康检查状态</div>
          <div style={{ fontSize: 16, fontWeight: 600, color: "#1f2937" }}>
            {healthStatusDisplay(a.health_check_status)}
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-label">接回确认状态</div>
          <div style={{ fontSize: 16, fontWeight: 600, color: "#1f2937" }}>
            {pickupStatusDisplay(a.pickup_confirm_status)}
          </div>
        </div>
        <div class="stat-card yellow">
          <div class="stat-label">处理时限截止</div>
          <div style={{ fontSize: 14, fontWeight: 600, color: "#92400e" }}>{formatDate(a.deadline)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">登记时间</div>
          <div style={{ fontSize: 14, fontWeight: 600, color: "#374151" }}>{formatDate(a.created_at)}</div>
        </div>
      </div>

      <div class="card">
        <div class="card-title">基本信息</div>
        <div class="info-grid">
          <div class="info-item"><span class="info-label">线索编号</span><span class="info-value">{a.clue_no}</span></div>
          <div class="info-item"><span class="info-label">寄养主人</span><span class="info-value">{a.owner_name}</span></div>
          <div class="info-item"><span class="info-label">联系电话</span><span class="info-value">{a.owner_phone}</span></div>
          <div class="info-item"><span class="info-label">宠物名字</span><span class="info-value">{a.pet_name}</span></div>
          <div class="info-item"><span class="info-label">类别/品种</span><span class="info-value">{a.pet_type} · {a.pet_breed}</span></div>
          <div class="info-item"><span class="info-label">年龄/性别</span><span class="info-value">{a.pet_age}岁 · {a.pet_gender}</span></div>
          <div class="info-item"><span class="info-label">预约到院</span><span class="info-value">{formatDate(a.appointment_date)}</span></div>
          <div class="info-item"><span class="info-label">寄养区间</span><span class="info-value">{formatDate(a.start_date)} ~ {formatDate(a.end_date)}</span></div>
          <div class="info-item"><span class="info-label">当前处理人</span><span class="info-value">{a.current_handler_name || a.current_handler || "-"}</span></div>
          <Show when={hasConflict}>
            <div class="info-item"><span class="info-label">冲突保留状态</span><span class="info-value" style={{ color: "#d97706", fontWeight: 600 }}>
              {a.last_preserved_status ? statusDisplay(a.last_preserved_status) : statusDisplay(a.status)}
            </span></div>
            <div class="info-item"><span class="info-label">需补正人员</span><span class="info-value" style={{ color: "#b91c1c", fontWeight: 600 }}>{a.last_correction_target}</span></div>
            <div class="info-item" style={{ gridColumn: "span 2" }}><span class="info-label">冲突原因</span><span class="info-value" style={{ color: "#991b1b" }}>{a.last_conflict_reason}</span></div>
          </Show>
        </div>
      </div>

      <div class="card">
        <div class="card-title">🎯 状态流转操作区</div>

        <Show when={a.status !== "signed"}>
          <div class="alert-box alert-info" style={{ marginTop: 0 }}>
            <strong>校验规则：</strong>
            <div>1. 退回「异常回传」：必须填写 <strong>退回意见</strong>（否则状态冲突保留原值）</div>
            <div>2. 改为「待签收（补正）」：必须填写 <strong>补正原因</strong>（否则状态冲突保留原值）</div>
            <div>3. 进入「签收完成」：<strong>健康检查=已通过 &amp; 接回确认=已确认 &amp; 证据链已上传 &amp; 上一处理人结果已确认</strong>（否则状态冲突保留原值）</div>
          </div>
        </Show>

        <div class="tabs-switch">
          <button class={action() === null ? "active" : ""} onClick={() => setAction(null)}>🔒 操作选择</button>
          <button class={action() === "sign" ? "active" : ""} onClick={() => setAction("sign")} disabled={a.status === "signed"}>✅ 办理签收完成</button>
          <button class={action() === "return" ? "active" : ""} onClick={() => setAction("return")} disabled={a.status === "signed"}>🔴 退回补正</button>
          <button class={action() === "correction" ? "active" : ""} onClick={() => setAction("correction")} disabled={a.status === "signed"}>📝 记录补正（恢复待签收）</button>
        </div>

        <Show when={a.status === "signed"}>
          <div class="alert-box alert-success">
            该申请已完成签收并归档。如需修改，请走退回补正流程（会自动进入异常回传）。
          </div>
        </Show>

        <Show when={action() === "sign" && a.status !== "signed"}>
          <div class="form-row" style={{ marginTop: 8 }}>
            <div class="form-item">
              <label>健康检查结果</label>
              <select value={toHealth()} onChange={(e) => setToHealth(e.target.value)}>
                <option value="">不修改</option>
                <option value="pending">待检查</option>
                <option value="passed">已通过</option>
                <option value="rejected">未通过</option>
                <option value="missing">缺证据</option>
              </select>
            </div>
            <div class="form-item">
              <label>接回确认结果</label>
              <select value={toPickup()} onChange={(e) => setToPickup(e.target.value)}>
                <option value="">不修改</option>
                <option value="pending">待确认</option>
                <option value="confirmed">已确认</option>
              </select>
            </div>
            <div class="form-item">
              <label>上一处理人结果<span style={{ color: "#b91c1c" }}>（多人操作时必须填）</span></label>
              <input placeholder="如：张医师已完成初步检查，结果通过"
                value={prevResult()} onInput={(e) => setPrevResult(e.target.value)} />
            </div>
          </div>
          <div class="form-item">
            <label>证据链 JSON（疫苗/体检报告/血常规/接回签名）<span style={{ color: "#b91c1c" }}>*</span></label>
            <textarea style={{ fontFamily: "monospace", fontSize: 12, minHeight: 120 }}
              value={evidence()} onInput={(e) => setEvidence(e.target.value)} />
          </div>
          <div class="btn-group" style={{ marginTop: 8 }}>
            <button class="btn btn-success" onClick={() => doStatusChange("signed")}>✅ 提交签收完成</button>
            <button class="btn btn-outline" onClick={() => setAction(null)}>取消</button>
          </div>
        </Show>

        <Show when={action() === "return" && a.status !== "signed"}>
          <div class="form-item" style={{ marginTop: 8 }}>
            <label>退回意见（补正要求）<span style={{ color: "#b91c1c" }}>* 必填，否则状态冲突保留原值</span></label>
            <textarea placeholder="例如：宠物健康检查报告中血常规指标异常，需要重新提交；接回确认电子签名缺失"
              value={returnOpinion()} onInput={(e) => setReturnOpinion(e.target.value)} />
          </div>
          <div class="btn-group" style={{ marginTop: 8 }}>
            <button class="btn btn-danger" onClick={() => doStatusChange("abnormal_return")}>🔴 提交退回（异常回传）</button>
            <button class="btn btn-outline" onClick={() => setAction(null)}>取消</button>
          </div>
        </Show>

        <Show when={action() === "correction" && a.status !== "signed"}>
          <div class="form-item" style={{ marginTop: 8 }}>
            <label>补正原因说明<span style={{ color: "#b91c1c" }}>* 必填，否则状态冲突保留原值</span></label>
            <textarea placeholder="例如：已重新提交宠物疫苗接种证明原件照片；已补全家主身份证扫描件"
              value={correctionReason()} onInput={(e) => setCorrectionReason(e.target.value)} />
          </div>
          <div class="form-row">
            <div class="form-item">
              <label>健康检查结果同步更新</label>
              <select value={toHealth()} onChange={(e) => setToHealth(e.target.value)}>
                <option value="">不修改</option>
                <option value="pending">待检查</option>
                <option value="passed">已通过</option>
                <option value="rejected">未通过</option>
                <option value="missing">缺证据</option>
              </select>
            </div>
            <div class="form-item">
              <label>接回确认同步更新</label>
              <select value={toPickup()} onChange={(e) => setToPickup(e.target.value)}>
                <option value="">不修改</option>
                <option value="pending">待确认</option>
                <option value="confirmed">已确认</option>
              </select>
            </div>
          </div>
          <div class="btn-group" style={{ marginTop: 8 }}>
            <button class="btn btn-warning" onClick={() => doStatusChange("pending_sign")}>📝 提交补正（恢复待签收）</button>
            <button class="btn btn-outline" onClick={() => setAction(null)}>取消</button>
          </div>
        </Show>
      </div>

      <div class="card">
        <div class="card-title">📎 补正请求列表 · 异常原因落地数据库</div>
        <Show when={(corrs() || []).length === 0}>
          <div class="empty-state">暂无补正请求</div>
        </Show>
        <div class="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>发起人</th>
                <th>目标补正人</th>
                <th>补正原因 / 异常原因</th>
                <th>需补正字段</th>
                <th>状态</th>
                <th>发起时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <For each={corrs()}>
                {(c) => (
                  <tr>
                    <td>{c.requester_name} ({c.requester_id})</td>
                    <td style={{ color: "#b91c1c", fontWeight: 600 }}>{c.target_handler}</td>
                    <td>{c.reason}</td>
                    <td>
                      <For each={(() => { try { return JSON.parse(c.field_list); } catch { return []; } })()}>
                        {(f: string) => <span class="badge badge-red" style={{ marginRight: 4 }}>{f}</span>}
                      </For>
                    </td>
                    <td>
                      <span class={`badge ${c.status === "resolved" ? "badge-green" : "badge-yellow"}`}>
                        {c.status === "resolved" ? "已解决" : "待处理"}
                      </span>
                    </td>
                    <td>{formatDate(c.created_at)}</td>
                    <td>
                      <Show when={c.status !== "resolved"}>
                        <button class="btn btn-success btn-sm"
                          onClick={() => resolveCorrection(c.id, "已在前端提交补正，复核员通过")}>
                          标记补正完成
                        </button>
                      </Show>
                    </td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-title">🧾 审计时间轴 · 状态、证据、异常原因全留痕</div>
        <div class="timeline">
          <For each={logs()}>
            {(l: AuditLog) => {
              const cls =
                l.status_conflict === 1 ? "warning"
                  : l.to_status === "signed" ? "success"
                    : l.to_status === "abnormal_return" ? "danger"
                      : l.action.includes("补正") ? "primary"
                        : "";
              return (
                <div class={`timeline-item ${cls}`}>
                  <div class="timeline-dot"></div>
                  <div class="timeline-head">
                    <span class="action">{l.action}</span>
                    <Show when={l.status_conflict === 1}>
                      <span class="tag tag-conflict">状态冲突</span>
                    </Show>
                    <span class="op">{l.operator_name} ({l.operator_id})</span>
                    <span class="time">{formatDate(l.created_at)}</span>
                  </div>
                  <div class="timeline-body">
                    <Show when={l.from_status || l.to_status}>
                      <div>
                        状态流转：
                        <Show when={l.from_status}><code>{statusDisplay(l.from_status!)}</code></Show>
                        <Show when={l.from_status && l.to_status}> → </Show>
                        <Show when={l.to_status}><code style={{ color: l.to_status === "signed" ? "#059669" : l.to_status === "abnormal_return" ? "#dc2626" : "#d97706" }}>{statusDisplay(l.to_status!)}</code></Show>
                      </div>
                    </Show>
                    <Show when={l.preserved_status && l.status_conflict === 1}>
                      <div style={{ marginTop: 4, color: "#b45309" }}>
                        🔒 原值保留：<code>{statusDisplay(l.preserved_status!)}</code>
                      </div>
                    </Show>
                    <Show when={l.reason}>
                      <div style={{ marginTop: 4, color: "#991b1b" }}>
                        📝 异常 / 原因：{l.reason}
                      </div>
                    </Show>
                    <Show when={l.previous_result}>
                      <div style={{ marginTop: 4, color: "#1e40af" }}>
                        🔗 上一处理人结果：{l.previous_result}
                      </div>
                    </Show>
                    <Show when={l.correction_target}>
                      <div style={{ marginTop: 4, color: "#b91c1c", fontWeight: 600 }}>
                        🎯 补正通知对象：{l.correction_target}
                      </div>
                    </Show>
                    <Show when={l.evidence}>
                      <div style={{ marginTop: 6 }}>
                        📎 证据链：
                        <div class="json-display" style={{ marginTop: 4 }}>
                          {(() => { try { return JSON.stringify(JSON.parse(l.evidence!), null, 2); } catch { return l.evidence!; } })()}
                        </div>
                      </div>
                    </Show>
                  </div>
                </div>
              );
            }}
          </For>
        </div>
      </div>
    </Layout>
  );
};

export default ApplicationDetail;
