import { useParams } from "@solidjs/router";
import { createSignal, createEffect, Show, For } from "solid-js";
import { authStore } from "../../store/auth";
import { api } from "../../lib/api";
import {
  statusLabels,
  subStatusLabels,
  nodeLabels,
  warningLabels,
  warningColors,
  formatDate,
  getDaysRemaining,
} from "../../lib/utils";
import ConfirmDialog from "../../components/ConfirmDialog";

export default function ApplicationDetail() {
  const params = useParams();
  const [application, setApplication] = createSignal<any>(null);
  const [auditTrails, setAuditTrails] = createSignal<any[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [commissioners, setCommissioners] = createSignal<any[]>([]);
  const [confirmDialog, setConfirmDialog] = createSignal({
    open: false,
    title: "",
    content: "",
    action: "",
    onConfirm: () => {},
    showInput: false,
    inputLabel: "",
    inputValue: "",
    inputRequired: false,
  });
  const [selectedCommissioner, setSelectedCommissioner] = createSignal("");
  const [transferRemark, setTransferRemark] = createSignal("");
  const [reviewOpinion, setReviewOpinion] = createSignal("");
  const [rejectReason, setRejectReason] = createSignal("");
  const [parkLocation, setParkLocation] = createSignal("");
  const [registerInfo, setRegisterInfo] = createSignal("");
  const [evidence, setEvidence] = createSignal("");

  createEffect(() => {
    loadData();
    loadCommissioners();
  }, []);

  async function loadData() {
    try {
      setLoading(true);
      const [app, trails] = await Promise.all([
        api.getApplication(params.id),
        api.getAuditTrails(params.id),
      ]);
      setApplication(app);
      setAuditTrails(trails);
      setParkLocation(app.parkLocation || "");
      setRegisterInfo(app.registerInfo || "");
    } catch (error) {
      console.error("加载数据失败:", error);
    } finally {
      setLoading(false);
    }
  }

  async function loadCommissioners() {
    try {
      const data = await api.getCommissioners();
      setCommissioners(data);
    } catch (error) {
      console.error("加载招商专员失败:", error);
    }
  }

  function getWarningStatus() {
    const app = application();
    if (!app?.deadline) return null;
    const diff = Math.ceil(
      (new Date(app.deadline).getTime() - new Date().getTime()) /
        (1000 * 60 * 60 * 24)
    );
    if (diff < 0) return "overdue";
    if (diff <= 3) return "nearing";
    return "normal";
  }

  function getWarningClass() {
    const status = getWarningStatus();
    if (status === "overdue") return "alert-danger";
    if (status === "nearing") return "alert-warning";
    return "alert-info";
  }

  function handleMarkVisited() {
    setConfirmDialog({
      open: true,
      title: "确认完成回访",
      content: "确认已完成对该企业的回访？请填写回访记录作为证据。",
      action: "完成回访",
      showInput: true,
      inputLabel: "回访记录（证据）",
      inputValue: "",
      inputRequired: true,
      onConfirm: async (inputValue: string) => {
        try {
          await api.markVisited({
            applicationId: params.id,
            evidence: inputValue,
          });
          await loadData();
        } catch (error) {
          console.error("标记回访失败:", error);
        }
      },
    });
  }

  function handleSubmitReview() {
    setConfirmDialog({
      open: true,
      title: "提交审核",
      content: "确认提交该企业入驻单进行资质审核？",
      action: "提交审核",
      showInput: false,
      onConfirm: async () => {
        try {
          await api.submitForReview({
            applicationId: params.id,
          });
          await loadData();
        } catch (error) {
          console.error("提交审核失败:", error);
        }
      },
    });
  }

  function handleAssign() {
    if (!selectedCommissioner()) {
      alert("请选择招商专员");
      return;
    }
    setConfirmDialog({
      open: true,
      title: "分派入驻单",
      content: `确认将该入驻单分派给指定的招商专员？`,
      action: "确认分派",
      showInput: false,
      onConfirm: async () => {
        try {
          await api.assignApplications({
            applicationIds: [params.id],
            commissionerId: selectedCommissioner(),
          });
          await loadData();
        } catch (error) {
          console.error("分派失败:", error);
        }
      },
    });
  }

  function handleTransfer() {
    if (!selectedCommissioner()) {
      alert("请选择转办的招商专员");
      return;
    }
    setConfirmDialog({
      open: true,
      title: "转办入驻单",
      content: "确认将该入驻单转办给指定的招商专员？请填写转办原因。",
      action: "确认转办",
      showInput: true,
      inputLabel: "转办原因",
      inputValue: transferRemark(),
      inputRequired: true,
      onConfirm: async (inputValue: string) => {
        try {
          await api.transferApplication({
            applicationId: params.id,
            targetCommissionerId: selectedCommissioner(),
            remark: inputValue,
          });
          await loadData();
        } catch (error) {
          console.error("转办失败:", error);
        }
      },
    });
  }

  function handleReviewPass() {
    setConfirmDialog({
      open: true,
      title: "审核通过",
      content: "确认审核通过？请填写审核意见。",
      action: "审核通过",
      showInput: true,
      inputLabel: "审核意见",
      inputValue: reviewOpinion(),
      inputRequired: true,
      onConfirm: async (inputValue: string) => {
        try {
          await api.reviewApplication({
            applicationId: params.id,
            passed: true,
            opinion: inputValue,
          });
          await loadData();
        } catch (error) {
          console.error("审核失败:", error);
        }
      },
    });
  }

  function handleReviewReject() {
    if (!rejectReason()) {
      alert("请填写退回原因");
      return;
    }
    setConfirmDialog({
      open: true,
      title: "审核退回",
      content: "确认将该入驻单退回？请填写退回原因。",
      action: "确认退回",
      showInput: true,
      inputLabel: "退回原因",
      inputValue: rejectReason(),
      inputRequired: true,
      onConfirm: async (inputValue: string) => {
        try {
          await api.rejectApplication({
            applicationId: params.id,
            reason: inputValue,
          });
          await loadData();
        } catch (error) {
          console.error("退回失败:", error);
        }
      },
    });
  }

  function handleReapply() {
    setConfirmDialog({
      open: true,
      title: "补正重新提交",
      content: "确认补正后重新提交审核？请填写补正说明。",
      action: "重新提交",
      showInput: true,
      inputLabel: "补正说明",
      inputValue: "",
      inputRequired: true,
      onConfirm: async (inputValue: string) => {
        try {
          await api.reapplyApplication({
            applicationId: params.id,
            remark: inputValue,
          });
          await loadData();
        } catch (error) {
          console.error("重新提交失败:", error);
        }
      },
    });
  }

  function handleConfirmRegistration() {
    if (!parkLocation()) {
      alert("请填写园区位置");
      return;
    }
    setConfirmDialog({
      open: true,
      title: "确认登记",
      content: "确认完成该企业的入驻登记？",
      action: "确认登记",
      showInput: false,
      onConfirm: async () => {
        try {
          await api.confirmRegistration({
            applicationId: params.id,
            parkLocation: parkLocation(),
            registerInfo: registerInfo(),
          });
          await loadData();
        } catch (error) {
          console.error("确认登记失败:", error);
        }
      },
    });
  }

  function renderActionButtons() {
    const app = application();
    if (!app) return null;

    const isCommissioner = authStore.isCommissioner();
    const isSupervisor = authStore.isSupervisor();
    const isDirector = authStore.isDirector();

    return (
      <div class="btn-group">
        <Show when={isCommissioner}>
          <Show when={app.subStatus === "assigned" || app.subStatus === "transferred"}>
            <button class="btn btn-success" onClick={handleMarkVisited}>
              完成回访
            </button>
          </Show>
          <Show when={app.subStatus === "visited"}>
            <button class="btn btn-primary" onClick={handleSubmitReview}>
              提交审核
            </button>
          </Show>
          <Show when={app.subStatus === "rejected"}>
            <button class="btn btn-warning" onClick={handleReapply}>
              补正重新提交
            </button>
          </Show>
        </Show>

        <Show when={isSupervisor}>
          <Show when={app.subStatus === "to_assign"}>
            <div class="btn-group">
              <select
                value={selectedCommissioner()}
                onChange={(e) => setSelectedCommissioner(e.target.value)}
              >
                <option value="">选择招商专员</option>
                <For each={commissioners()}>
                  {(c) => (
                    <option value={c.id}>{c.name}</option>
                  )}
                </For>
              </select>
              <button class="btn btn-primary" onClick={handleAssign}>
                分派
              </button>
            </div>
          </Show>
          <Show when={app.subStatus === "assigned" || app.subStatus === "transferred" || app.subStatus === "visited"}>
            <div class="btn-group">
              <select
                value={selectedCommissioner()}
                onChange={(e) => setSelectedCommissioner(e.target.value)}
              >
                <option value="">选择转办人员</option>
                <For each={commissioners()}>
                  {(c) => (
                    <option value={c.id}>{c.name}</option>
                  )}
                </For>
              </select>
              <button class="btn btn-default" onClick={handleTransfer}>
                转办
              </button>
            </div>
          </Show>
          <Show when={app.subStatus === "to_review" || app.subStatus === "reviewing"}>
            <button class="btn btn-success" onClick={handleReviewPass}>
              审核通过
            </button>
            <div class="btn-group">
              <textarea
                class="textarea"
                style={{ width: "200px" }}
                placeholder="填写退回原因"
                value={rejectReason()}
                onChange={(e) => setRejectReason(e.target.value)}
              />
              <button class="btn btn-danger" onClick={handleReviewReject}>
                审核退回
              </button>
            </div>
          </Show>
        </Show>

        <Show when={isDirector && app.subStatus === "to_confirm"}>
          <div class="btn-group">
            <input
              type="text"
              placeholder="园区位置"
              value={parkLocation()}
              onChange={(e) => setParkLocation(e.target.value)}
            />
            <input
              type="text"
              placeholder="登记信息"
              value={registerInfo()}
              onChange={(e) => setRegisterInfo(e.target.value)}
            />
            <button class="btn btn-success" onClick={handleConfirmRegistration}>
              确认登记
            </button>
          </div>
        </Show>

        <button class="btn btn-default" onClick={() => window.history.back()}>
          返回
        </button>
      </div>
    );
  }

  return (
    <div class="page">
      <div class="header">
        <div class="container header-content">
          <div class="logo">企业入驻管理系统</div>
          <div class="user-info">
            <span class="user-name">
              {authStore.user()?.name} ({authStore.user()?.role === "commissioner" ? "招商专员" : authStore.user()?.role === "supervisor" ? "招商主管" : "园区负责人"})
            </span>
            <button class="logout-btn" onClick={authStore.logout}>
              退出
            </button>
          </div>
        </div>
      </div>

      <div class="main">
        <div class="container">
          <Show when={loading()}>
            <div class="empty">加载中...</div>
          </Show>

          <Show when={!loading() && application()}>
            {(app) => (
              <>
                <div class="node-header">
                  <h2 class="section-title">入驻单详情 - {app().applicationNo}</h2>
                </div>

                <Show when={getWarningStatus()}>
                  <div class={`alert ${getWarningClass()}`}>
                    <span class="badge">
                      <span class={`badge-dot ${getWarningStatus() === "overdue" ? "danger" : getWarningStatus() === "nearing" ? "warning" : ""}`}></span>
                      {warningLabels[getWarningStatus()!]} - {getDaysRemaining(app().deadline)}
                    </span>
                    <span style={{ marginLeft: "12px" }}>
                      截止日期: {formatDate(app().deadline)}
                    </span>
                  </div>
                </Show>

                <div class="detail-section">
                  <h3>基本信息</h3>
                  <div class="detail-grid">
                    <div class="detail-item">
                      <span class="label">入驻单编号</span>
                      <span class="value">{app().applicationNo}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">企业名称</span>
                      <span class="value">{app().companyName}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">统一社会信用代码</span>
                      <span class="value">{app().creditCode}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">法定代表人</span>
                      <span class="value">{app().legalPerson}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">联系电话</span>
                      <span class="value">{app().contactPhone}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">企业类型</span>
                      <span class="value">{app().companyType}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">所属行业</span>
                      <span class="value">{app().industry}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">注册资本</span>
                      <span class="value">{app().registeredCapital}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">注册地址</span>
                      <span class="value">{app().registeredAddress}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">当前节点</span>
                      <span class="value">
                        <span class="tag tag-blue">{nodeLabels[app().currentNode]}</span>
                      </span>
                    </div>
                    <div class="detail-item">
                      <span class="label">状态</span>
                      <span class="value">
                        <span class="tag tag-blue">{statusLabels[app().status]}</span>
                      </span>
                    </div>
                    <div class="detail-item">
                      <span class="label">子状态</span>
                      <span class="value">
                        <span class="tag tag-cyan">{subStatusLabels[app().subStatus]}</span>
                      </span>
                    </div>
                    <div class="detail-item">
                      <span class="label">招商专员</span>
                      <span class="value">{app().commissionerName || "-"}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">创建时间</span>
                      <span class="value">{formatDate(app().createdAt)}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">更新时间</span>
                      <span class="value">{formatDate(app().updatedAt)}</span>
                    </div>
                  </div>
                </div>

                <div class="detail-section">
                  <h3>资质审核</h3>
                  <div class="detail-grid">
                    <div class="detail-item full">
                      <span class="label">资料核验情况</span>
                      <span class="value">
                        <div style={{ display: "flex", gap: "16px", flexWrap: "wrap" }}>
                          <span class={`tag ${app().businessLicenseVerified ? "tag-green" : "tag-red"}`}>
                            营业执照: {app().businessLicenseVerified ? "已核验" : "未核验"}
                          </span>
                          <span class={`tag ${app().idCardVerified ? "tag-green" : "tag-red"}`}>
                            法人身份证: {app().idCardVerified ? "已核验" : "未核验"}
                          </span>
                          <span class={`tag ${app().taxCertificateVerified ? "tag-green" : "tag-red"}`}>
                            税务登记证: {app().taxCertificateVerified ? "已核验" : "未核验"}
                          </span>
                          <span class={`tag ${app().orgCodeVerified ? "tag-green" : "tag-red"}`}>
                            组织机构代码证: {app().orgCodeVerified ? "已核验" : "未核验"}
                          </span>
                        </div>
                      </span>
                    </div>
                    <div class="detail-item full">
                      <span class="label">审核意见</span>
                      <span class="value">{app().reviewOpinion || "-"}</span>
                    </div>
                    <Show when={app().rejectReason}>
                      <div class="detail-item full">
                        <span class="label">退回原因</span>
                        <span class="value" style={{ color: "#f5222d" }}>{app().rejectReason}</span>
                      </div>
                    </Show>
                  </div>
                </div>

                <div class="detail-section">
                  <h3>企业入驻单登记</h3>
                  <div class="detail-grid">
                    <div class="detail-item">
                      <span class="label">园区位置</span>
                      <span class="value">{app().parkLocation || "-"}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">登记信息</span>
                      <span class="value">{app().registerInfo || "-"}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">登记时间</span>
                      <span class="value">{formatDate(app().registeredAt)}</span>
                    </div>
                  </div>
                </div>

                <div class="detail-section">
                  <h3>审计轨迹</h3>
                  <div class="timeline">
                    <For each={auditTrails()}>
                      {(trail) => (
                        <div class="timeline-item">
                          <div class="time">{formatDate(trail.createdAt)}</div>
                          <div class="title">
                            <span class="tag tag-blue">{trail.action}</span>
                            <span style={{ marginLeft: "8px" }}>{trail.title}</span>
                          </div>
                          <div class="content">{trail.content}</div>
                          <Show when={trail.evidence}>
                            <div class="evidence-section">
                              <div class="label">证据</div>
                              <div class="value">{trail.evidence}</div>
                            </div>
                          </Show>
                          <Show when={trail.rejectReason}>
                            <div class="evidence-section" style={{ background: "#fff1f0" }}>
                              <div class="label" style={{ color: "#f5222d" }}>退回原因</div>
                              <div class="value" style={{ color: "#f5222d" }}>{trail.rejectReason}</div>
                            </div>
                          </Show>
                          <div class="operator">
                            操作人: {trail.operatorName} ({trail.operatorRole})
                          </div>
                        </div>
                      )}
                    </For>
                  </div>
                </div>

                <div class="detail-section">
                  <h3>操作</h3>
                  {renderActionButtons()}
                </div>
              </>
            )}
          </Show>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDialog().open}
        title={confirmDialog().title}
        content={confirmDialog().content}
        action={confirmDialog().action}
        showInput={confirmDialog().showInput}
        inputLabel={confirmDialog().inputLabel}
        inputRequired={confirmDialog().inputRequired}
        onConfirm={confirmDialog().onConfirm}
        onCancel={() => setConfirmDialog({ ...confirmDialog(), open: false })}
      />
    </div>
  );
}
