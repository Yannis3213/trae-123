import { useSignal, computed } from "@preact/signals";
import { useEffect } from "preact/hooks";
import type { PartsOrder, AuditTrail, Evidence, User } from "../types.ts";
import {
  STATUS_COLORS, WARNING_COLORS, WARNING_LABELS,
  ROLE_LABELS, EVIDENCE_TYPE_LABELS,
} from "../types.ts";
import {
  getPartsOrder, getAuditTrail, getEvidence,
  updateStatus, updatePartsOrder, createEvidence,
} from "../api.ts";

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

interface Props { id: string; }

export default function OrderDetail(props: Props) {
  const order = useSignal<PartsOrder | null>(null);
  const audits = useSignal<AuditTrail[]>([]);
  const evidences = useSignal<Evidence[]>([]);
  const loading = useSignal(true);
  const user = useSignal<User | null>(getUser());
  const showCorrect = useSignal(false);
  const showEvidence = useSignal(false);
  const showEvidenceDetail = useSignal(false);
  const evidenceFilter = useSignal("");

  const correctTitle = useSignal("");
  const correctCustomer = useSignal("");
  const correctAddress = useSignal("");
  const correctDevice = useSignal("");
  const correctParts = useSignal("");
  const correctQty = useSignal(1);
  const correctNote = useSignal("");
  const correctPriority = useSignal("normal");
  const correctWarning = useSignal("normal");
  const correctDeadline = useSignal("");
  const correctRemark = useSignal("");

  const evType = useSignal("parts_application");
  const evTitle = useSignal("");
  const evDesc = useSignal("");
  const evUrl = useSignal("");

  async function load() {
    loading.value = true;
    try {
      const [o, a, e] = await Promise.all([
        getPartsOrder(props.id),
        getAuditTrail(props.id),
        getEvidence(props.id),
      ]);
      if (o.success && o.data) order.value = o.data;
      if (a.success && a.data) audits.value = a.data;
      if (e.success && e.data) evidences.value = e.data;
    } finally {
      loading.value = false;
    }
  }

  useEffect(() => {
    load();
    const handler = () => { user.value = getUser(); };
    window.addEventListener("user-changed", handler);
    return () => window.removeEventListener("user-changed", handler);
  }, [props.id]);

  function openCorrect() {
    const o = order.value;
    if (!o) return;
    correctTitle.value = o.title;
    correctCustomer.value = o.customer_name || "";
    correctAddress.value = o.service_address || "";
    correctDevice.value = o.device_model || "";
    correctParts.value = o.parts_name || "";
    correctQty.value = o.parts_quantity;
    correctNote.value = o.repair_note || "";
    correctPriority.value = o.priority;
    correctWarning.value = o.warning_level;
    correctDeadline.value = o.deadline ? o.deadline.slice(0, 16) : "";
    correctRemark.value = "";
    showCorrect.value = true;
  }

  async function doCorrect() {
    const o = order.value;
    if (!o) return;
    const resp = await updatePartsOrder(props.id, {
      title: correctTitle.value,
      customer_name: correctCustomer.value,
      service_address: correctAddress.value,
      device_model: correctDevice.value,
      parts_name: correctParts.value,
      parts_quantity: correctQty.value,
      repair_note: correctNote.value,
      priority: correctPriority.value,
      warning_level: correctWarning.value,
      deadline: correctDeadline.value,
      remark: correctRemark.value,
      version: o.version,
    });
    if (resp.success) {
      showToast("补正成功", "success");
      showCorrect.value = false;
      load();
    } else {
      showToast(resp.message || "补正失败", "error");
    }
  }

  async function doAction(action: string) {
    const o = order.value;
    if (!o) return;
    const remark = prompt("请输入操作备注（可选）：") || undefined;
    const resp = await updateStatus(props.id, action, o.version, remark);
    if (resp.success) {
      showToast("操作成功", "success");
      load();
    } else {
      showToast(resp.message || "操作失败", "error");
    }
  }

  async function doAddEvidence() {
    if (!evTitle.value) {
      showToast("证据标题必填", "error");
      return;
    }
    const resp = await createEvidence({
      parts_order_id: props.id,
      evidence_type: evType.value,
      title: evTitle.value,
      description: evDesc.value,
      url: evUrl.value,
    });
    if (resp.success) {
      showToast("证据已添加", "success");
      showEvidence.value = false;
      evTitle.value = ""; evDesc.value = ""; evUrl.value = "";
      load();
    } else {
      showToast(resp.message || "添加失败", "error");
    }
  }

  if (loading.value) return <div class="empty-state">加载中...</div>;
  const o = order.value;
  if (!o) return <div class="empty-state">申请单不存在</div>;

  const role = user.value?.role || "";
  const isCS = role === "customer_service";
  const isDispatcher = role === "dispatcher";
  const isReviewer = role === "service_manager" || role === "reviewer";

  function getStatusActions() {
    if (isDispatcher && o.status === "待签收") {
      return [
        { action: "process", label: "调度处理 → 异常回传", cls: "btn-primary" },
        { action: "complete", label: "处理完成 → 提交复核", cls: "btn-success" },
      ];
    }
    if (isReviewer && o.status === "异常回传") {
      return [
        { action: "return", label: "【退回补正链路】复核退回：缺少质检报告", cls: "btn-warning" },
        { action: "approve", label: "复核通过 → 签收完成", cls: "btn-success" },
      ];
    }
    return [];
  }

  const statusActions = getStatusActions();
  const canCorrect = isCS && o.status === "待签收";

  const evidenceSummary = {
    parts: computed(() => evidences.value.filter(e => e.evidence_type === "parts_application").length),
    outbound: computed(() => evidences.value.filter(e => e.evidence_type === "warehouse_outbound").length),
    verify: computed(() => evidences.value.filter(e => e.evidence_type === "usage_verification").length),
    photo: computed(() => evidences.value.filter(e => e.evidence_type === "repair_photo").length),
  };

  function openEvidenceDetail(type = "") {
    evidenceFilter.value = type;
    showEvidenceDetail.value = true;
  }

  const filteredEvidences = computed(() => {
    if (!evidenceFilter.value) return evidences.value;
    return evidences.value.filter(e => e.evidence_type === evidenceFilter.value);
  });

  return (
    <div>
      <div style={{ marginBottom: 14 }}>
        <a href="/orders" style={{ color: "#3b82f6", textDecoration: "none", fontSize: 13 }}>
          ← 返回列表
        </a>
      </div>

      <div class="card" style={{ marginBottom: 18 }}>
        <div class="card-header">
          <div>
            <h3 style={{ margin: 0 }}>
              {o.order_no} · {o.title}
            </h3>
            <div style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>
              当前版本 v{o.version} · 创建于 {new Date(o.created_at).toLocaleString("zh-CN")}
              {o.updated_at !== o.created_at && (
                <> · 最后更新 {new Date(o.updated_at).toLocaleString("zh-CN")}</>
              )}
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span class={`warning-tag ${WARNING_COLORS[o.warning_level] || ""}`}>
              预警：{WARNING_LABELS[o.warning_level] || o.warning_level}
            </span>
            <span class={`status-tag ${STATUS_COLORS[o.status] || ""}`} style={{ fontSize: 14, padding: "5px 14px" }}>
              {o.status}
            </span>
          </div>
        </div>
        <div class="card-body">
          <div class="detail-grid">
            <div class="detail-item">
              <div class="label">客户姓名</div>
              <div class="value">{o.customer_name || "-"}</div>
            </div>
            <div class="detail-item">
              <div class="label">服务地址</div>
              <div class="value">{o.service_address || "-"}</div>
            </div>
            <div class="detail-item">
              <div class="label">设备型号</div>
              <div class="value">{o.device_model || "-"}</div>
            </div>
            <div class="detail-item">
              <div class="label">备件名称 / 数量</div>
              <div class="value">{o.parts_name || "-"} × {o.parts_quantity}</div>
            </div>
            <div class="detail-item">
              <div class="label">创建人</div>
              <div class="value">{o.owner}</div>
            </div>
            <div class="detail-item">
              <div class="label">当前处理人</div>
              <div class="value">{o.current_handler}</div>
            </div>
            <div class="detail-item">
              <div class="label">优先级</div>
              <div class="value">
                <span class={`priority-tag ${o.priority === "urgent" ? "urgent" : ""}`}>
                  {o.priority === "urgent" ? "紧急" : o.priority === "low" ? "低" : "普通"}
                </span>
              </div>
            </div>
            <div class="detail-item">
              <div class="label">截止时间</div>
              <div class="value">
                {o.deadline ? new Date(o.deadline).toLocaleString("zh-CN") : "-"}
              </div>
            </div>
            <div class="detail-item full">
              <div class="label">维修说明</div>
              <div class="value">{o.repair_note || "-"}</div>
            </div>
          </div>
        </div>
      </div>

      <div class="action-bar">
        <div class="info">
          您当前身份：<b>{ROLE_LABELS[role] || role}</b> - {user.value?.display_name}
          {statusActions.length === 0 && !canCorrect && (
            <span style={{ marginLeft: 10, color: "#dc2626" }}>
              （当前状态下此角色无可执行操作，请切换身份或状态）
            </span>
          )}
        </div>
        {statusActions.map(a => (
          <button key={a.action} class={`btn ${a.cls}`} onClick={() => doAction(a.action)}>
            {a.label}
          </button>
        ))}
        {canCorrect && (
          <button class="btn btn-primary" onClick={openCorrect}>
            ✎ 补正申请单（客服专员）
          </button>
        )}
        <button class="btn" onClick={() => showEvidence.value = true}>
          + 上传证据
        </button>
        <button class="btn btn-sm" onClick={load}>刷新</button>
      </div>

      <div class="stats-grid" style={{ gridTemplateColumns: "repeat(4, 1fr)" }}>
        <div class="stat-card" style={{ cursor: "pointer" }} onClick={() => openEvidenceDetail("parts_application")}>
          <div class="label">备件申请凭证</div>
          <div class="value" style={{ fontSize: 22 }}>
            {evidenceSummary.parts}
            {evidenceSummary.parts.value === 0 && <span class="badge-info" style={{ marginLeft: 8 }}>待补充</span>}
          </div>
          <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 2 }}>点击查看 →</div>
        </div>
        <div class="stat-card" style={{ cursor: "pointer" }} onClick={() => openEvidenceDetail("warehouse_outbound")}>
          <div class="label">仓库出库凭证</div>
          <div class="value" style={{ fontSize: 22 }}>
            {evidenceSummary.outbound}
            {evidenceSummary.outbound.value === 0 && <span class="badge-info" style={{ marginLeft: 8 }}>待补充</span>}
          </div>
          <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 2 }}>点击查看 →</div>
        </div>
        <div class="stat-card" style={{ cursor: "pointer" }} onClick={() => openEvidenceDetail("usage_verification")}>
          <div class="label">使用核销凭证</div>
          <div class="value" style={{ fontSize: 22 }}>
            {evidenceSummary.verify}
            {evidenceSummary.verify.value === 0 && <span class="badge-info" style={{ marginLeft: 8 }}>待补充</span>}
          </div>
          <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 2 }}>点击查看 →</div>
        </div>
        <div class="stat-card" style={{ cursor: "pointer" }} onClick={() => openEvidenceDetail("repair_photo")}>
          <div class="label">维修照片/其他</div>
          <div class="value" style={{ fontSize: 22 }}>{evidenceSummary.photo}</div>
          <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 2 }}>点击查看 →</div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr", gap: 18 }}>
        <div class="card">
          <div class="card-header">
            <h3>📋 证据材料（共 {evidences.value.length} 份）</h3>
            <button class="order-link" style={{ background: "none", border: "none", cursor: "pointer" }} onClick={() => openEvidenceDetail("")}>
              查看全部详情 →
            </button>
          </div>
          <div class="card-body">
            {evidences.value.length === 0 ? (
              <div class="empty-state">暂无证据材料</div>
            ) : (
              <div class="evidence-list">
                {evidences.value.map(e => (
                  <div class="evidence-card" key={e.id}>
                    <span class="ev-type">{EVIDENCE_TYPE_LABELS[e.evidence_type] || e.evidence_type}</span>
                    <div class="ev-title">{e.title}</div>
                    {e.description && <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>{e.description}</div>}
                    <div class="ev-meta" style={{ marginTop: 6 }}>
                      {e.uploaded_by} · {new Date(e.created_at).toLocaleDateString("zh-CN")}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3>🕘 审计轨迹</h3>
          </div>
          <div class="card-body">
            {audits.value.length === 0 ? (
              <div class="empty-state">暂无审计记录</div>
            ) : (
              <div class="timeline">
                {audits.value.map(a => (
                  <div class="timeline-item" key={a.id}>
                    <div class="time">
                      {new Date(a.created_at).toLocaleString("zh-CN")} · v{a.version}
                    </div>
                    <div class="content">
                      <span class="operator">{a.operator}</span>
                      <span class="badge-info" style={{ margin: "0 4px" }}>
                        {ROLE_LABELS[a.operator_role] || a.operator_role}
                      </span>
                      <span class="action-name">{a.action}</span>
                      {a.from_status && a.to_status && a.from_status !== a.to_status && (
                        <span style={{ color: "#64748b", fontSize: 12 }}>
                          {a.from_status} → {a.to_status}
                        </span>
                      )}
                    </div>
                    {a.remark && <div class="remark">💬 {a.remark}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {showCorrect.value && (
        <div class="modal-mask" onClick={e => { if (e.target === e.currentTarget) showCorrect.value = false; }}>
          <div class="modal" style={{ width: 640 }}>
            <div class="modal-header">
              <h3>补正备件申请单（客服专员） · 当前版本 v{o.version}</h3>
              <button class="close-x" onClick={() => showCorrect.value = false}>×</button>
            </div>
            <div class="modal-body">
              <div class="form-grid">
                <div class="form-item full">
                  <label>标题</label>
                  <input type="text" value={correctTitle.value} onInput={e => correctTitle.value = (e.target as HTMLInputElement).value} />
                </div>
                <div class="form-item">
                  <label>客户</label>
                  <input type="text" value={correctCustomer.value} onInput={e => correctCustomer.value = (e.target as HTMLInputElement).value} />
                </div>
                <div class="form-item">
                  <label>设备</label>
                  <input type="text" value={correctDevice.value} onInput={e => correctDevice.value = (e.target as HTMLInputElement).value} />
                </div>
                <div class="form-item full">
                  <label>地址</label>
                  <input type="text" value={correctAddress.value} onInput={e => correctAddress.value = (e.target as HTMLInputElement).value} />
                </div>
                <div class="form-item">
                  <label>备件</label>
                  <input type="text" value={correctParts.value} onInput={e => correctParts.value = (e.target as HTMLInputElement).value} />
                </div>
                <div class="form-item">
                  <label>数量</label>
                  <input type="text" value={String(correctQty.value)} onInput={e => correctQty.value = parseInt((e.target as HTMLInputElement).value) || 1} />
                </div>
                <div class="form-item">
                  <label>优先级</label>
                  <select class="form-input" value={correctPriority.value} onInput={e => correctPriority.value = (e.target as HTMLSelectElement).value}>
                    <option value="normal">普通</option>
                    <option value="urgent">紧急</option>
                    <option value="low">低</option>
                  </select>
                </div>
                <div class="form-item">
                  <label>预警等级</label>
                  <select class="form-input" value={correctWarning.value} onInput={e => correctWarning.value = (e.target as HTMLSelectElement).value}>
                    <option value="low">低</option>
                    <option value="normal">普通</option>
                    <option value="high">高</option>
                    <option value="critical">紧急</option>
                  </select>
                </div>
                <div class="form-item">
                  <label>截止时间</label>
                  <input type="datetime-local" value={correctDeadline.value} onInput={e => correctDeadline.value = (e.target as HTMLInputElement).value} />
                </div>
                <div class="form-item full">
                  <label>维修说明</label>
                  <textarea rows={3} value={correctNote.value} onInput={e => correctNote.value = (e.target as HTMLTextAreaElement).value} />
                </div>
                <div class="form-item full">
                  <label>补正备注（将写入审计轨迹）</label>
                  <textarea rows={2} value={correctRemark.value} onInput={e => correctRemark.value = (e.target as HTMLTextAreaElement).value} placeholder="如：补正客户地址和备件型号" />
                </div>
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn" onClick={() => showCorrect.value = false}>取消</button>
              <button class="btn btn-primary" onClick={doCorrect}>提交补正</button>
            </div>
          </div>
        </div>
      )}

      {showEvidence.value && (
        <div class="modal-mask" onClick={e => { if (e.target === e.currentTarget) showEvidence.value = false; }}>
          <div class="modal">
            <div class="modal-header">
              <h3>上传证据材料</h3>
              <button class="close-x" onClick={() => showEvidence.value = false}>×</button>
            </div>
            <div class="modal-body">
              <div class="form-grid">
                <div class="form-item full">
                  <label>证据类型</label>
                  <select class="form-input" value={evType.value} onInput={e => evType.value = (e.target as HTMLSelectElement).value}>
                    <option value="parts_application">备件申请</option>
                    <option value="warehouse_outbound">仓库出库</option>
                    <option value="usage_verification">使用核销</option>
                    <option value="repair_photo">维修照片</option>
                    <option value="other">其他</option>
                  </select>
                </div>
                <div class="form-item full">
                  <label>证据标题 *</label>
                  <input type="text" value={evTitle.value} onInput={e => evTitle.value = (e.target as HTMLInputElement).value} placeholder="如：客户签字的备件申请单扫描件" />
                </div>
                <div class="form-item full">
                  <label>描述</label>
                  <textarea rows={2} value={evDesc.value} onInput={e => evDesc.value = (e.target as HTMLTextAreaElement).value} />
                </div>
                <div class="form-item full">
                  <label>链接/路径</label>
                  <input type="text" value={evUrl.value} onInput={e => evUrl.value = (e.target as HTMLInputElement).value} placeholder="/uploads/xxx.pdf" />
                </div>
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn" onClick={() => showEvidence.value = false}>取消</button>
              <button class="btn btn-primary" onClick={doAddEvidence}>提交</button>
            </div>
          </div>
        </div>
      )}

      {showEvidenceDetail.value && (
        <div class="modal-mask" onClick={e => { if (e.target === e.currentTarget) showEvidenceDetail.value = false; }}>
          <div class="modal" style={{ width: 720, maxHeight: "85vh", overflowY: "auto" }}>
            <div class="modal-header">
              <h3>📋 证据明细
                {evidenceFilter.value && (
                  <span style={{ fontSize: 13, fontWeight: 400, color: "#64748b", marginLeft: 8 }}>
                    （{EVIDENCE_TYPE_LABELS[evidenceFilter.value] || evidenceFilter.value}）
                  </span>
                )}
              </h3>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <select
                  class="form-input"
                  style={{ width: 150, padding: "4px 8px" }}
                  value={evidenceFilter.value}
                  onChange={e => evidenceFilter.value = (e.target as HTMLSelectElement).value}
                >
                  <option value="">全部类型</option>
                  <option value="parts_application">备件申请</option>
                  <option value="warehouse_outbound">仓库出库</option>
                  <option value="usage_verification">使用核销</option>
                  <option value="repair_photo">维修照片</option>
                  <option value="other">其他</option>
                </select>
                <button class="close-x" onClick={() => showEvidenceDetail.value = false}>×</button>
              </div>
            </div>
            <div class="modal-body">
              {filteredEvidences.value.length === 0 ? (
                <div class="empty-state">
                  {evidenceFilter.value
                    ? `暂无「${EVIDENCE_TYPE_LABELS[evidenceFilter.value] || evidenceFilter.value}」类型的证据`
                    : "暂无证据材料"}
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {filteredEvidences.value.map(e => (
                    <div key={e.id} class="evidence-card" style={{ padding: 12 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                        <div style={{ flex: 1 }}>
                          <span class="ev-type" style={{ marginRight: 8 }}>
                            {EVIDENCE_TYPE_LABELS[e.evidence_type] || e.evidence_type}
                          </span>
                          <span class="ev-title">{e.title}</span>
                        </div>
                      </div>
                      {e.description && <div style={{ fontSize: 12, color: "#64748b", marginTop: 6 }}>{e.description}</div>}
                      {e.url && <div style={{ fontSize: 12, color: "#3b82f6", marginTop: 4, wordBreak: "break-all" }}>🔗 {e.url}</div>}
                      <div class="ev-meta" style={{ marginTop: 8 }}>
                        上传人：{e.uploaded_by} · {new Date(e.created_at).toLocaleString("zh-CN")}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div class="modal-footer">
              <button class="btn" onClick={() => showEvidenceDetail.value = false}>关闭</button>
              <button class="btn btn-primary" onClick={() => { showEvidenceDetail.value = false; showEvidence.value = true; }}>
                + 上传新证据
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
