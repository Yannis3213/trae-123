import { createSignal, createEffect, For, Show } from "solid-js";
import { useNavigate } from "@solidjs/router";
import type { Bill, Evidence, ExceptionRecord, BillStatus, UserRole } from "~/lib/types";
import { api } from "~/lib/api";
import { StatusBadge } from "./StatusBadge";
import { EvidenceForm } from "./EvidenceForm";
import { ExceptionForm } from "./ExceptionForm";
import { AuditTrail } from "./AuditTrail";
import { useAuth } from "~/lib/auth";

interface BillDetailProps {
  billId: string;
}

type WorkflowCategory = "registration" | "verification" | "review";
type ModalType = "evidence" | "exception" | "status" | null;

export function BillDetail(props: BillDetailProps) {
  const [bill, setBill] = createSignal<Bill | null>(null);
  const [evidence, setEvidence] = createSignal<Evidence[]>([]);
  const [exceptions, setExceptions] = createSignal<ExceptionRecord[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [activeTab, setActiveTab] = createSignal<WorkflowCategory>("registration");
  const [modalType, setModalType] = createSignal<ModalType>(null);
  const [statusNote, setStatusNote] = createSignal("");
  const [newStatus, setNewStatus] = createSignal<BillStatus>("accepted");
  const [error, setError] = createSignal("");
  const { authState } = useAuth();
  const navigate = useNavigate();

  const role = () => authState().user?.role as UserRole;

  const fetchData = async () => {
    setLoading(true);
    try {
      const [billData, evidenceData, exceptionsData] = await Promise.all([
        api.bills.get(props.billId),
        api.evidence.list(props.billId),
        api.exceptions.list(props.billId),
      ]);
      setBill(billData.bill);
      setEvidence(evidenceData.evidence);
      setExceptions(exceptionsData.exceptions);
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载数据失败");
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    fetchData();
  });

  const handleStatusUpdate = async () => {
    if (!bill()) return;

    try {
      const result = await api.bills.updateStatus(props.billId, {
        status: newStatus(),
        remark: statusNote() || undefined,
      });
      setBill(result.bill);
      setModalType(null);
      setStatusNote("");
      fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "更新状态失败");
    }
  };

  const openStatusModal = (targetStatus: BillStatus) => {
    setNewStatus(targetStatus);
    setModalType("status");
  };

  const getEvidenceByCategory = (category: WorkflowCategory) => {
    return evidence().filter((e) => e.category === category);
  };

  const getExceptionsByCategory = (category: WorkflowCategory) => {
    return exceptions().filter((e) => e.category === category);
  };

  const canEditRegistration = () => {
    return role() === "registrant" && bill()?.status === "pending";
  };

  const canEditVerification = () => {
    return role() === "supervisor" && bill()?.status === "accepted";
  };

  const canEditReview = () => {
    return role() === "reviewer" && bill()?.status === "accepted";
  };

  const getTabStatus = (category: WorkflowCategory) => {
    switch (category) {
      case "registration":
        return bill()?.status === "pending" ? "待处理" : "已完成";
      case "verification":
        return bill()?.status === "accepted" ? "处理中" : bill()?.status === "verified" ? "已完成" : "待处理";
      case "review":
        return bill()?.status === "verified" ? "已完成" : "待处理";
    }
  };

  const getStatusDisplayName = (status: BillStatus) => {
    switch (status) {
      case "pending":
        return "待接单";
      case "accepted":
        return "已接单";
      case "verified":
        return "验收通过";
      default:
        return status;
    }
  };

  if (loading()) {
    return <div class="loading">加载中...</div>;
  }

  if (error() && !bill()) {
    return (
      <div class="card">
        <div class="alert alert-error">{error()}</div>
        <button class="btn btn-primary" onClick={() => navigate("/bills")}>
          返回列表
        </button>
      </div>
    );
  }

  return (
    <div>
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px;">
        <div>
          <h1 class="page-title" style="margin-bottom: 8px;">
            账单详情
          </h1>
          <div style="display: flex; align-items: center; gap: 16px;">
            <span style="color: #909399;">账单编号: {bill()?.bill_no}</span>
            <StatusBadge status={bill()?.status || "pending"} statusName={bill()?.status_name} />
          </div>
        </div>
        <button class="btn btn-outline" onClick={() => navigate("/bills")}>
          返回列表
        </button>
      </div>

      <div class="card">
        <h3 class="detail-section-title">基本信息</h3>
        <div class="detail-grid">
          <div class="detail-item">
            <span class="detail-label">客户名称</span>
            <span class="detail-value">{bill()?.client_name}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">案件编号</span>
            <span class="detail-value">{bill()?.case_no}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">账单金额</span>
            <span class="detail-value">¥{bill()?.amount.toLocaleString()}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">账单日期</span>
            <span class="detail-value">{bill()?.bill_date}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">到期日期</span>
            <span class="detail-value">{bill()?.due_date}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">批次编号</span>
            <span class="detail-value">{bill()?.batch_no}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">承办律师</span>
            <span class="detail-value">{bill()?.lawyer_name}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">数据来源</span>
            <span class="detail-value">{bill()?.source === "manual" ? "手动录入" : bill()?.source}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">创建时间</span>
            <span class="detail-value">{new Date(bill()?.created_at || "").toLocaleString("zh-CN")}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">更新时间</span>
            <span class="detail-value">{new Date(bill()?.updated_at || "").toLocaleString("zh-CN")}</span>
          </div>
        </div>
      </div>

      <div class="tab-container">
        <ul class="tab-list">
          <li
            class={`tab-item ${activeTab() === "registration" ? "active" : ""}`}
            onClick={() => setActiveTab("registration")}
          >
            法律服务账单登记
            <span style="margin-left: 8px; font-size: 12px; color: #909399;">
              [{getTabStatus("registration")}]
            </span>
          </li>
          <li
            class={`tab-item ${activeTab() === "verification" ? "active" : ""}`}
            onClick={() => setActiveTab("verification")}
          >
            过程核验
            <span style="margin-left: 8px; font-size: 12px; color: #909399;">
              [{getTabStatus("verification")}]
            </span>
          </li>
          <li
            class={`tab-item ${activeTab() === "review" ? "active" : ""}`}
            onClick={() => setActiveTab("review")}
          >
            复核归档
            <span style="margin-left: 8px; font-size: 12px; color: #909399;">
              [{getTabStatus("review")}]
            </span>
          </li>
        </ul>
      </div>

      <div class="workflow-card">
        <div class="workflow-header">
          <div>
            <h4 class="workflow-title">
              {activeTab() === "registration" && "法律服务账单登记"}
              {activeTab() === "verification" && "过程核验"}
              {activeTab() === "review" && "复核归档"}
            </h4>
            <p style="font-size: 13px; color: #909399; margin-top: 4px;">
              {activeTab() === "registration" && "登记员负责账单信息登记，核对基本信息完整性"}
              {activeTab() === "verification" && "审核主管负责核验服务过程，确认证据材料齐全"}
              {activeTab() === "review" && "复核负责人负责最终复核，完成验收归档"}
            </p>
          </div>
          <div class="workflow-status">
            <span style="font-size: 13px; color: #909399;">当前状态:</span>
            <StatusBadge status={bill()?.status || "pending"} statusName={bill()?.status_name} />
          </div>
        </div>

        <div class="detail-section" style="margin-top: 16px;">
          <h5 style="font-size: 14px; font-weight: 500; margin-bottom: 12px;">证据材料</h5>
          {getEvidenceByCategory(activeTab()).length === 0 ? (
            <div class="empty-state" style="padding: 30px;">
              <div class="empty-icon" style="font-size: 40px;">📎</div>
              <div>暂无证据材料</div>
            </div>
          ) : (
            <div class="evidence-list">
              <For each={getEvidenceByCategory(activeTab())}>
                {(item) => (
                  <div class="evidence-item">
                    <div class="evidence-header">
                      <span class="evidence-type">
                        【{item.type}】{item.description}
                      </span>
                      <span class="evidence-meta">
                        {item.stage_name || ""} · {item.uploaded_by} · {new Date(item.uploaded_at).toLocaleString("zh-CN")}
                      </span>
                    </div>
                    {item.file_name && (
                      <div style="margin-top: 8px; font-size: 13px; color: #409eff;">
                        📎 {item.file_name}
                      </div>
                    )}
                    {item.difference && (
                      <div style="margin-top: 4px; font-size: 13px; color: #e6a23c;">
                        差异: {item.difference}
                      </div>
                    )}
                    {item.audit_remark && (
                      <div style="margin-top: 4px; font-size: 12px; color: #909399;">
                        审计: {item.audit_remark}
                      </div>
                    )}
                  </div>
                )}
              </For>
            </div>
          )}
        </div>

        <div class="detail-section">
          <h5 style="font-size: 14px; font-weight: 500; margin-bottom: 12px;">异常记录</h5>
          {getExceptionsByCategory(activeTab()).length === 0 ? (
            <div class="empty-state" style="padding: 30px;">
              <div class="empty-icon" style="font-size: 40px;">✅</div>
              <div>暂无异常记录</div>
            </div>
          ) : (
            <div class="exception-list">
              <For each={getExceptionsByCategory(activeTab())}>
                {(item) => (
                  <div class="exception-item">
                    <div class="exception-header">
                      <span class="exception-type">
                        【{item.type}】{item.reason}
                      </span>
                      <span class="exception-meta">
                        {item.stage_name || ""} · {item.recorded_by} · {new Date(item.recorded_at).toLocaleString("zh-CN")}
                      </span>
                    </div>
                    {item.correction && (
                      <div class="exception-correction">
                        补正: {item.correction}
                      </div>
                    )}
                    {item.difference && (
                      <div style="margin-top: 4px; font-size: 13px; color: #e6a23c;">
                        差异: {item.difference}
                      </div>
                    )}
                    {item.audit_remark && (
                      <div style="margin-top: 4px; font-size: 12px; color: #909399;">
                        审计: {item.audit_remark}
                      </div>
                    )}
                  </div>
                )}
              </For>
            </div>
          )}
        </div>

        <div class="workflow-actions">
          <Show when={activeTab() === "registration" && canEditRegistration()}>
            <button class="btn btn-primary" onClick={() => openStatusModal("accepted")}>
              完成登记，接单
            </button>
          </Show>
          <Show when={activeTab() === "verification" && canEditVerification()}>
            <button class="btn btn-success" onClick={() => openStatusModal("verified")}>
              核验通过，提交复核
            </button>
          </Show>
          <Show when={activeTab() === "review" && canEditReview()}>
            <button class="btn btn-success" onClick={() => openStatusModal("verified")}>
              复核通过，完成归档
            </button>
          </Show>

          <Show
            when={
              (activeTab() === "registration" && canEditRegistration()) ||
              (activeTab() === "verification" && canEditVerification()) ||
              (activeTab() === "review" && canEditReview())
            }
          >
            <button class="btn btn-outline" onClick={() => setModalType("evidence")}>
              添加证据
            </button>
            <button class="btn btn-warning" onClick={() => setModalType("exception")}>
              记录异常
            </button>
          </Show>
        </div>
      </div>

      <div class="card">
        <AuditTrail billId={props.billId} />
      </div>

      <Show when={modalType() === "evidence"}>
        <div class="modal-overlay" onClick={() => setModalType(null)}>
          <div class="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3 class="modal-title">添加证据</h3>
            <EvidenceForm
              billId={props.billId}
              category={activeTab()}
              stage={activeTab()}
              onSuccess={() => {
                fetchData();
              }}
              onClose={() => setModalType(null)}
            />
          </div>
        </div>
      </Show>

      <Show when={modalType() === "exception"}>
        <div class="modal-overlay" onClick={() => setModalType(null)}>
          <div class="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3 class="modal-title">记录异常</h3>
            <ExceptionForm
              billId={props.billId}
              category={activeTab()}
              stage={activeTab()}
              onSuccess={() => {
                fetchData();
              }}
              onClose={() => setModalType(null)}
            />
          </div>
        </div>
      </Show>

      <Show when={modalType() === "status"}>
        <div class="modal-overlay" onClick={() => setModalType(null)}>
          <div class="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3 class="modal-title">
              更新状态至：<StatusBadge status={newStatus()} statusName={getStatusDisplayName(newStatus())} />
            </h3>
            {error() && <div class="alert alert-error">{error()}</div>}
            <div class="form-group">
              <label class="form-label">备注说明</label>
              <textarea
                class="form-textarea"
                placeholder="请输入状态变更说明（可选）"
                value={statusNote()}
                onInput={(e) => setStatusNote(e.currentTarget.value)}
              />
            </div>
            <div class="modal-footer">
              <button class="btn btn-outline" onClick={() => setModalType(null)}>
                取消
              </button>
              <button class="btn btn-primary" onClick={handleStatusUpdate}>
                确认更新
              </button>
            </div>
          </div>
        </div>
      </Show>
    </div>
  );
}
