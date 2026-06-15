import { createLazyFileRoute, useNavigate, useParams } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import {
  getTaskDetail, transitionTask, addRisk, addFollowUp,
  saveConfirmation, addAuditNote,
} from "~/lib/api";
import type {
  TaskDetail,
} from "~/lib/types";
import {
  STATUS_LABELS, STATUS_COLORS, ROLE_LABELS,
  ANOMALY_LABELS, ANOMALY_COLORS,
} from "~/lib/types";
import { useAuth } from "~/lib/auth-context";
import TransitionDialog from "~/components/TransitionDialog";
import MaterialFormDialogs from "~/components/MaterialDialogs";

export const Route = createLazyFileRoute("/tasks/$id")({
  component: TaskDetailPage,
});

function fmtDate(s: string) {
  return new Date(s).toLocaleString("zh-CN");
}

function fmtD(s: string) {
  return new Date(s).toLocaleDateString("zh-CN");
}

function formatSize(s: string) {
  try {
    return (Number(s) / 1024).toFixed(1) + " KB";
  } catch {
    return String(s) + " B";
  }
}

function TaskDetailPage() {
  const { id } = useParams({ from: "/tasks/$id" });
  const navigate = useNavigate();
  const [detail, setDetail] = useState<TaskDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [transitionOpen, setTransitionOpen] = useState<string | null>(null);
  const [materialOpen, setMaterialOpen] = useState<"risk" | "followup" | "confirmation" | "audit" | null>(null);

  const { allowedActions, canEditRisk, canEditFollowUp, canEditConfirmation, currentUser } = useAuth();

  const load = useCallback(async () => {
    setLoading(true);
    const r = await getTaskDetail(id);
    if (r.success && r.data) {
      setDetail(r.data);
      setError(null);
    } else {
        setError(r.error || "加载失败");
      }
    setLoading(false);
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const myActions = detail ? allowedActions(detail.task.status) : [];

  const isArchived = detail && detail.task.status === "archived";
  const isCurrentHandler = detail && detail.task.current_handler === currentUser?.username;

  const canPatchRisk = !!(detail && !isArchived && isCurrentHandler && canEditRisk());
  const canPatchFollowUp = !!(detail && !isArchived && isCurrentHandler && canEditFollowUp());
  const canPatchConfirmation = !!(detail && !isArchived && isCurrentHandler && canEditConfirmation());
  const canAddAuditNote = !!(detail && !isArchived && isCurrentHandler);

  if (loading) return <div style={{ padding: 40, textAlign: "center" }}>加载中...</div>;
  if (!detail) return <div style={{ padding: 40 }}>加载失败：{error}</div>;

  const t = detail.task;

  return (
    <>
      <div>
        <div className="breadcrumbs">
          <a onClick={() => navigate({ to: "/" })}>任务列表</a>
          <span style={{ margin: "0 6px" }}>/</span>
          任务详情
        </div>
        <div className="page-title" style={{ marginBottom: 16 }}>
          <h2>{t.customer_name} · 续费任务详情</h2>
          <div className="btn-group">
            {myActions.map((a) => {
              const isDanger = a.includes("失败") || a.includes("退回");
              const isSuccess = a.includes("通过") || a.includes("归档");
              const cls = isDanger ? "btn-danger" : isSuccess ? "btn-success" : "btn-warning";
              return (
                <button key={a} className={`btn ${cls}`} onClick={() => setTransitionOpen(a)}>
                  {a}
                </button>
              );
            })}
            <button className="btn btn-secondary" onClick={() => navigate({ to: "/" })}>
              ← 返回列表
            </button>
          </div>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {successMsg && <div className="alert alert-success">{successMsg}</div>}

      {detail.last_opinion && (
        <div className="last-opinion-box">
          <div className="title">
            📋 上一处理人意见 {detail.last_handler && `(处理人：${detail.last_handler})`}
          </div>
          <div className="content">{detail.last_opinion}</div>
        </div>
      )}

      <div className="detail-grid">
        <div>
          <div className="panel" style={{ marginBottom: 20 }}>
            <div className="panel-header">
              <div className="panel-title">📑 任务基本信息</div>
              <span style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <span className="tag tag-status" style={{ background: STATUS_COLORS[t.status] }}>
                  {STATUS_LABELS[t.status]}
                </span>
                <span style={{ fontSize: 12, color: "#64748b" }}>
                  v{t.version}
                </span>
              </span>
            </div>
            <div className="panel-body">
              <div className="info-grid">
                <div className="info-item"><span className="k">任务编号</span><span className="v">{t.task_no}</span></div>
                <div className="info-item"><span className="k">合同编号</span><span className="v">{t.contract_no}</span></div>
                <div className="info-item"><span className="k">续费金额</span><span className="v amount money">{t.renewal_amount.toLocaleString()}</span></div>
                <div className="info-item"><span className="k">合同到期日</span><span className="v">{fmtD(t.expiry_date)}</span></div>
                <div className="info-item"><span className="k">办理截止日</span><span className="v">{fmtD(t.deadline)}</span></div>
                <div className="info-item"><span className="k">所属部门</span><span className="v">{t.owner_dept}</span></div>
                <div className="info-item"><span className="k">对接客户成功经理</span><span className="v">{t.assignee_csm || "-"}</span></div>
                <div className="info-item"><span className="k">对接交付顾问</span><span className="v">{t.assignee_consultant || "-"}</span></div>
                <div className="info-item"><span className="k">当前处理人</span><span className="v">
                  {t.current_handler
                    ? `${t.current_handler}${t.current_handler_role ? `（${ROLE_LABELS[t.current_handler_role as keyof typeof ROLE_LABELS]}）` : ""}`
                    : "-"}
                </span></div>
                <div className="info-item"><span className="k">创建时间</span><span className="v">{fmtDate(t.created_at)}</span></div>
              </div>
            </div>
          </div>

          <div className="panel" style={{ marginBottom: 20 }}>
            <div className="panel-header">
              <div className="panel-title">
                ⚠️ 续费风险评估
                {detail.risks.length === 0 ? (
                  <span style={{ fontSize: 11, color: "#dc2626", fontWeight: 400 }}>（缺项，请补正）</span>
                ) : null}
              </div>
              {canPatchRisk && (
                <button className="btn btn-primary btn-sm" onClick={() => setMaterialOpen("risk")}>
                  + 补正
                </button>
              )}
            </div>
            <div className="panel-body">
              {detail.risks.length === 0 ? (
                <div className="empty-hint">暂无风险评估记录</div>
              ) : (
                  detail.risks.map((r) => (
                    <div key={r.id} className="record-card risk">
                      <div className="record-head">
                      <div>
                        <span style={{
                          padding: "1px 6px",
                          borderRadius: 3,
                          background: r.risk_level === "高" ? "#fee2e2" : r.risk_level === "中" ? "#fef3c7" : "#dcfce7",
                          color: r.risk_level === "高" ? "#991b1b" : r.risk_level === "中" ? "#92400e" : "#166534",
                          marginRight: 6,
                          fontSize: 11,
                        }}>
                          {r.risk_level}风险
                        </span>
                        评估人：{r.assessor}
                      </div>
                      <div>{fmtDate(r.assessment_date)}</div>
                    </div>
                    <div className="record-body">
                      <div><b>风险描述：</b>{r.risk_description}</div>
                      <div style={{ marginTop: 4 }}><b>应对方案：</b>{r.mitigation_plan}</div>
                    </div>
                    </div>
                  ))
                )}
            </div>
          </div>

          <div className="panel" style={{ marginBottom: 20 }}>
            <div className="panel-header">
              <div className="panel-title">
                📞 客户跟进记录
                {detail.follow_ups.length === 0 ? (
                  <span style={{ fontSize: 11, color: "#dc2626", fontWeight: 400 }}>（缺项，请补正）</span>
                ) : null}
              </div>
              {canPatchFollowUp && (
                <button className="btn btn-primary btn-sm" onClick={() => setMaterialOpen("followup")}>
                  + 补正
                </button>
              )}
            </div>
            <div className="panel-body">
              {detail.follow_ups.length === 0 ? (
                <div className="empty-hint">暂无跟进记录</div>
              ) : (
                detail.follow_ups.map((f) => (
                  <div key={f.id} className="record-card follow">
                    <div className="record-head">
                      <div>跟进人：{f.handler}
                        {f.handler_role ? `（${ROLE_LABELS[f.handler_role as keyof typeof ROLE_LABELS]}）` : ""}
                      </div>
                      <div>{fmtDate(f.follow_up_date)}</div>
                    </div>
                    <div className="record-body">
                      <div><b>沟通内容：</b>{f.content}</div>
                      <div style={{ marginTop: 4 }}><b>客户反馈：</b>{f.customer_feedback}</div>
                      <div style={{ marginTop: 4 }}><b>下一步动作：</b>{f.next_step}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="panel" style={{ marginBottom: 20 }}>
            <div className="panel-header">
              <div className="panel-title">
                🤝 商务确认
                {!detail.business_confirmation?.confirmed ? (
                  <span style={{ fontSize: 11, color: "#dc2626", fontWeight: 400 }}>（缺项/未确认）</span>
                ) : (
                  <span style={{ fontSize: 11, color: "#059669", fontWeight: 400 }}>（已确认）</span>
                )}
              </div>
              {canPatchConfirmation && (
                <button className="btn btn-primary btn-sm" onClick={() => setMaterialOpen("confirmation")}>
                  {detail.business_confirmation ? "补正/修改" : "+ 补正"}
                </button>
              )}
            </div>
            <div className="panel-body">
              {!detail.business_confirmation ? (
                <div className="empty-hint">暂无商务确认信息</div>
              ) : (
                <>
                  <div className="info-grid">
                    <div className="info-item">
                      <span className="k">确认状态</span>
                      <span className="v">
                        {detail.business_confirmation.confirmed ? (
                          <span className="tag tag-mat ok">已确认</span>
                        ) : (
                          <span className="tag tag-mat miss">未确认</span>
                        )}
                      </span>
                    </div>
                    <div className="info-item">
                      <span className="k">确认人 / 时间</span>
                      <span className="v">
                        {detail.business_confirmation.confirmer || "-"}
                        {detail.business_confirmation.confirmation_date
                          ? ` / ${fmtD(detail.business_confirmation.confirmation_date)}`
                          : ""}
                      </span>
                    </div>
                    <div className="info-item"><span className="k">续费条款</span><span className="v">{detail.business_confirmation.renewal_terms}</span></div>
                    <div className="info-item"><span className="k">折扣率</span><span className="v">{(detail.business_confirmation.discount_rate * 100).toFixed(0)}%</span></div>
                    <div className="info-item full"><span className="k">备注</span><span className="v">{detail.business_confirmation.remarks || "-"}</span></div>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="panel" style={{ marginBottom: 20 }}>
            <div className="panel-header">
              <div className="panel-title">📎 附件材料</div>
              <button className="btn btn-secondary btn-sm" disabled>
                （示例系统中，上传功能预留）
              </button>
            </div>
            <div className="panel-body">
              {detail.attachments.length === 0 ? (
                <div className="empty-hint">暂无附件</div>
              ) : (
                <div className="attach-list">
                  {detail.attachments.map((a) => (
                    <div key={a.id} className="attach-item">
                      <span className="icon">
                        {a.file_type.includes("pdf") ? "📕" : a.file_type.startsWith("image") ? "🖼️" : "📄"}
                      </span>
                      <span>{a.file_name}</span>
                      <span style={{ color: "#94a3b8" }}>· {formatSize(String(a.file_size))}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div>
          <div className="panel" style={{ marginBottom: 20 }}>
            <div className="panel-header">
              <div className="panel-title">🔍 异常原因</div>
            </div>
            <div className="panel-body">
              {detail.anomalies.filter((a) => !a.resolved).length === 0 ? (
                <div className="empty-hint" style={{ color: "#10b981" }}>✅ 暂无未处理异常</div>
              ) : (
                detail.anomalies.filter((a) => !a.resolved).map((a) => (
                  <div key={a.id} className="record-card anomaly">
                    <div className="record-head">
                      <div>
                        <span className="tag tag-anomaly" style={{ background: ANOMALY_COLORS[a.category] }}>
                          {ANOMALY_LABELS[a.category]}
                        </span>
                      </div>
                      <div>{fmtDate(a.detected_at)}</div>
                    </div>
                    <div className="record-body" style={{ color: "#991b1b" }}>
                      {a.description}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="panel" style={{ marginBottom: 20 }}>
            <div className="panel-header">
              <div className="panel-title">📝 处理记录（按时间倒序）</div>
            </div>
            <div className="panel-body">
              {detail.processing_records.length === 0 ? (
                <div className="empty-hint">暂无处理记录</div>
              ) : (
                detail.processing_records.map((p) => (
                  <div key={p.id} className="record-card process">
                    <div className="record-head">
                      <div>
                        <b style={{ color: "#d97706" }}>{p.action}</b>
                        <span style={{ margin: "0 6px", color: "#94a3b8" }}>|</span>
                        <span style={{ color: "#64748b" }}>
                          {STATUS_LABELS[p.from_status as keyof typeof STATUS_LABELS]}
                          {" → "}
                          {STATUS_LABELS[p.to_status as keyof typeof STATUS_LABELS]}
                        </span>
                      </div>
                      <div>{fmtDate(p.processed_at)}</div>
                    </div>
                    <div className="record-body">
                      <div style={{ color: "#334155" }}>处理人：{p.handler}（{ROLE_LABELS[p.handler_role as keyof typeof ROLE_LABELS]}）</div>
                      {p.opinion && <div style={{ marginTop: 4 }}>意见：{p.opinion}</div>}
                      <div style={{ marginTop: 4, fontSize: 11, color: "#94a3b8" }}>
                        v{p.version_before} → v{p.version_after}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <div className="panel-title">📜 审计备注</div>
              {canAddAuditNote && (
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => setMaterialOpen("audit")}
                >
                  + 添加
                </button>
              )}
            </div>
            <div className="panel-body">
              {detail.audit_notes.length === 0 ? (
                <div className="empty-hint">暂无审计备注</div>
              ) : (
                detail.audit_notes.map((n) => (
                  <div key={n.id} className="record-card audit">
                    <div className="record-head">
                      <div>
                        {n.author}（{ROLE_LABELS[n.author_role as keyof typeof ROLE_LABELS]}）
                      </div>
                      <div>{fmtDate(n.created_at)}</div>
                    </div>
                    <div className="record-body">{n.content}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {transitionOpen && (
        <TransitionDialog
          detail={detail}
          action={transitionOpen}
          onClose={(resultMsg) => {
            setTransitionOpen(null);
            if (resultMsg.success) {
              setSuccessMsg(resultMsg.msg ?? null);
              setTimeout(() => setSuccessMsg(null), 3000);
            } else if (resultMsg.msg) {
              setError(resultMsg.msg ?? null);
              setTimeout(() => setError(null), 4000);
            }
            load();
          }}
        />
      )}

      {materialOpen && (
        <MaterialFormDialogs
          type={materialOpen}
          taskId={id}
          taskVersion={detail.task.version}
          existingBC={detail.business_confirmation}
          onClose={(result) => {
            setMaterialOpen(null);
            if (result.success) {
              setSuccessMsg(result.msg || "操作成功");
              setTimeout(() => setSuccessMsg(null), 2500);
            } else if (result.msg) {
              setError(result.msg);
              setTimeout(() => setError(null), 4000);
            }
            load();
          }}
        />
      )}
    </>
  );
}
