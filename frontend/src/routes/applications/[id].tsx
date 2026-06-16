import { useParams } from "@solidjs/router";
import { createSignal, createEffect, Show, For } from "solid-js";
import { authStore } from "../../store/auth";
import { api } from "../../lib/api";
import {
  statusLabels,
  subStatusLabels,
  nodeLabels,
  warningLabels,
  formatDate,
  getDaysRemaining,
} from "../../lib/utils";

function getDocStatusTag(value: string | null | undefined, label: string) {
  if (!value || value === "待提交") {
    return <span class="tag tag-default">{label}: 待提交</span>;
  }
  if (value === "已核验" || value === "已提交") {
    return <span class="tag tag-green">{label}: {value}</span>;
  }
  return <span class="tag tag-blue">{label}: {value}</span>;
}

export default function ApplicationDetail() {
  const params = useParams();
  const [application, setApplication] = createSignal<any>(null);
  const [loading, setLoading] = createSignal(true);
  const [commissioners, setCommissioners] = createSignal<any[]>([]);
  const [confirmDialog, setConfirmDialog] = createSignal({
    open: false,
    title: "",
    content: "",
    action: "",
    onConfirm: (_inputValue?: string) => {},
    showInput: false,
    inputLabel: "",
    inputRequired: false,
  });
  const [dialogInput, setDialogInput] = createSignal("");
  const [selectedCommissioner, setSelectedCommissioner] = createSignal("");
  const [rejectReason, setRejectReason] = createSignal("");
  const [parkLocation, setParkLocation] = createSignal("");
  const [registerInfo, setRegisterInfo] = createSignal("");

  createEffect(() => {
    loadData();
    loadCommissioners();
  }, []);

  async function loadData() {
    try {
      setLoading(true);
      const app = await api.getApplication(params.id);
      setApplication(app);
      setParkLocation(app.registration?.parkArea || "");
      setRegisterInfo(app.registration?.registrationNo || "");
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

  function getCommissionerName(id: string): string {
    const c = commissioners().find((c) => c.id === id);
    return c?.name || "";
  }

  async function handleStateChange(promise: Promise<any>) {
    try {
      const result = await promise;
      if (result && result.id) {
        setApplication(result);
      } else {
        await loadData();
      }
    } catch (error) {
      console.error("操作失败:", error);
    }
  }

  function handleMarkVisited() {
    setDialogInput("");
    setConfirmDialog({
      open: true,
      title: "确认完成回访",
      content: "确认已完成对该企业的回访？请填写回访记录作为证据。",
      action: "完成回访",
      showInput: true,
      inputLabel: "回访记录（证据）",
      inputRequired: true,
      onConfirm: (inputValue?: string) => {
        handleStateChange(
          api.markVisited({
            applicationId: params.id,
            remark: "",
            evidence: inputValue || "",
          })
        );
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
      inputLabel: "",
      inputRequired: false,
      onConfirm: () => {
        handleStateChange(
          api.submitForReview({
            applicationId: params.id,
            businessLicense: "已提交",
            idCard: "已提交",
            proofOfCapital: "已提交",
            leaseContract: "已提交",
            otherMaterials: "",
            remark: "",
            evidence: "",
          })
        );
      },
    });
  }

  function handleAssign() {
    if (!selectedCommissioner()) {
      alert("请选择招商专员");
      return;
    }
    const commissionerName = getCommissionerName(selectedCommissioner());
    setConfirmDialog({
      open: true,
      title: "分派入驻单",
      content: `确认将该入驻单分派给${commissionerName}？`,
      action: "确认分派",
      showInput: false,
      inputLabel: "",
      inputRequired: false,
      onConfirm: () => {
        handleStateChange(
          api.assignApplications({
            applicationIds: [params.id],
            assignedTo: selectedCommissioner(),
            assignedToName: commissionerName,
            remark: "",
          })
        );
      },
    });
  }

  function handleTransfer() {
    if (!selectedCommissioner()) {
      alert("请选择转办的招商专员");
      return;
    }
    const commissionerName = getCommissionerName(selectedCommissioner());
    setDialogInput("");
    setConfirmDialog({
      open: true,
      title: "转办入驻单",
      content: `确认将该入驻单转办给${commissionerName}？请填写转办原因。`,
      action: "确认转办",
      showInput: true,
      inputLabel: "转办原因",
      inputRequired: true,
      onConfirm: (inputValue?: string) => {
        handleStateChange(
          api.transferApplication({
            applicationId: params.id,
            assignedTo: selectedCommissioner(),
            assignedToName: commissionerName,
            remark: inputValue || "",
            evidence: "",
          })
        );
      },
    });
  }

  function handleReviewPass() {
    setDialogInput("");
    setConfirmDialog({
      open: true,
      title: "审核通过",
      content: "确认审核通过？请填写审核意见。",
      action: "审核通过",
      showInput: true,
      inputLabel: "审核意见",
      inputRequired: true,
      onConfirm: (inputValue?: string) => {
        handleStateChange(
          api.reviewApplication({
            applicationId: params.id,
            reviewOpinion: inputValue || "",
            reviewResult: "approved",
            rejectReason: "",
            evidence: "",
          })
        );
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
      content: "确认将该入驻单退回？",
      action: "确认退回",
      showInput: false,
      inputLabel: "",
      inputRequired: false,
      onConfirm: () => {
        handleStateChange(
          api.reviewApplication({
            applicationId: params.id,
            reviewOpinion: "",
            reviewResult: "rejected",
            rejectReason: rejectReason(),
            evidence: "",
          })
        );
      },
    });
  }

  function handleReapply() {
    setDialogInput("");
    setConfirmDialog({
      open: true,
      title: "补正重新提交",
      content: "确认补正后重新提交审核？请填写补正说明。",
      action: "重新提交",
      showInput: true,
      inputLabel: "补正说明",
      inputRequired: true,
      onConfirm: (inputValue?: string) => {
        handleStateChange(
          api.reapplyApplication({
            applicationId: params.id,
            remark: inputValue || "",
            evidence: "",
          })
        );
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
      inputLabel: "",
      inputRequired: false,
      onConfirm: () => {
        handleStateChange(
          api.confirmRegistration({
            applicationId: params.id,
            registrationNo: registerInfo(),
            parkArea: parkLocation(),
            floor: "",
            roomNumber: "",
            confirmOpinion: "",
            remarks: "",
            evidence: "",
          })
        );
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
              placeholder="登记编号"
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

  function closeDialog() {
    setConfirmDialog({ ...confirmDialog(), open: false });
  }

  function confirmDialogAction() {
    const dlg = confirmDialog();
    if (dlg.showInput) {
      dlg.onConfirm(dialogInput());
    } else {
      dlg.onConfirm();
    }
    closeDialog();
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

                <Show when={app().warningStatus && app().warningStatus !== "normal"}>
                  <div class={`alert ${app().warningStatus === "overdue" ? "alert-danger" : app().warningStatus === "nearing" ? "alert-warning" : "alert-info"}`}>
                    <span class="badge">
                      <span class={`badge-dot ${app().warningStatus === "overdue" ? "danger" : app().warningStatus === "nearing" ? "warning" : ""}`}></span>
                      {warningLabels[app().warningStatus]}
                    </span>
                    <span style={{ marginLeft: "12px" }}>
                      节点截止日期: {formatDate(app().nodeDeadline)} - {getDaysRemaining(app().nodeDeadline)}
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
                      <span class="value">{app().enterpriseName}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">统一社会信用代码</span>
                      <span class="value">{app().unifiedCreditCode}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">法定代表人</span>
                      <span class="value">{app().legalPerson}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">联系人</span>
                      <span class="value">{app().contactPerson}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">联系电话</span>
                      <span class="value">{app().contactPhone}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">所属行业</span>
                      <span class="value">{app().industryCategory}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">注册资本</span>
                      <span class="value">{app().registeredCapital}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">意向园区区域</span>
                      <span class="value">{app().intendedParkArea}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">租赁面积</span>
                      <span class="value">{app().leaseArea}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">经营范围</span>
                      <span class="value">{app().businessScope}</span>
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
                      <span class="value">{app().assignedToName || "-"}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">提交人</span>
                      <span class="value">{app().submittedByName || "-"}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">提交时间</span>
                      <span class="value">{formatDate(app().submittedAt)}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">预计完成日期</span>
                      <span class="value">{formatDate(app().expectedFinishDate)}</span>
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
                          {getDocStatusTag(app().qualificationReview?.businessLicense, "营业执照")}
                          {getDocStatusTag(app().qualificationReview?.idCard, "法人身份证")}
                          {getDocStatusTag(app().qualificationReview?.proofOfCapital, "资金证明")}
                          {getDocStatusTag(app().qualificationReview?.leaseContract, "租赁合同")}
                          {getDocStatusTag(app().qualificationReview?.otherMaterials, "其他材料")}
                        </div>
                      </span>
                    </div>
                    <div class="detail-item full">
                      <span class="label">审核意见</span>
                      <span class="value">{app().qualificationReview?.reviewOpinion || "-"}</span>
                    </div>
                    <Show when={app().qualificationReview?.reviewResult}>
                      <div class="detail-item">
                        <span class="label">审核结果</span>
                        <span class="value">
                          <span class={`tag ${app().qualificationReview?.reviewResult === "approved" ? "tag-green" : "tag-red"}`}>
                            {app().qualificationReview?.reviewResult === "approved" ? "通过" : "退回"}
                          </span>
                        </span>
                      </div>
                    </Show>
                    <Show when={app().qualificationReview?.rejectReason}>
                      <div class="detail-item full">
                        <span class="label">退回原因</span>
                        <span class="value" style={{ color: "#f5222d" }}>{app().qualificationReview?.rejectReason}</span>
                      </div>
                    </Show>
                    <Show when={app().qualificationReview?.reviewedByName}>
                      <div class="detail-item">
                        <span class="label">审核人</span>
                        <span class="value">{app().qualificationReview?.reviewedByName}</span>
                      </div>
                    </Show>
                    <Show when={app().qualificationReview?.reviewedAt}>
                      <div class="detail-item">
                        <span class="label">审核时间</span>
                        <span class="value">{formatDate(app().qualificationReview?.reviewedAt)}</span>
                      </div>
                    </Show>
                  </div>
                </div>

                <div class="detail-section">
                  <h3>企业入驻单登记</h3>
                  <div class="detail-grid">
                    <div class="detail-item">
                      <span class="label">登记编号</span>
                      <span class="value">{app().registration?.registrationNo || "-"}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">园区区域</span>
                      <span class="value">{app().registration?.parkArea || "-"}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">楼层</span>
                      <span class="value">{app().registration?.floor || "-"}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">房间号</span>
                      <span class="value">{app().registration?.roomNumber || "-"}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">确认意见</span>
                      <span class="value">{app().registration?.confirmOpinion || "-"}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">确认人</span>
                      <span class="value">{app().registration?.confirmedByName || "-"}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">确认时间</span>
                      <span class="value">{formatDate(app().registration?.confirmedAt)}</span>
                    </div>
                    <div class="detail-item">
                      <span class="label">备注</span>
                      <span class="value">{app().registration?.remarks || "-"}</span>
                    </div>
                  </div>
                </div>

                <div class="detail-section">
                  <h3>审计轨迹</h3>
                  <div class="timeline">
                    <For each={app().auditTrails || []}>
                      {(trail: any) => (
                        <div class="timeline-item">
                          <div class="time">{formatDate(trail.createdAt)}</div>
                          <div class="title">
                            <span class="tag tag-blue">{trail.action}</span>
                            <Show when={trail.node}>
                              <span style={{ marginLeft: "8px" }}>{nodeLabels[trail.node] || trail.node}</span>
                            </Show>
                          </div>
                          <Show when={trail.fromStatus || trail.toStatus}>
                            <div class="content">
                              {statusLabels[trail.fromStatus] || trail.fromStatus} → {statusLabels[trail.toStatus] || trail.toStatus}
                            </div>
                          </Show>
                          <Show when={trail.remark}>
                            <div class="content">{trail.remark}</div>
                          </Show>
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

                <Show when={app().attachments && app().attachments.length > 0}>
                  <div class="detail-section">
                    <h3>附件</h3>
                    <div class="detail-grid">
                      <For each={app().attachments}>
                        {(att: any) => (
                          <div class="detail-item">
                            <span class="label">{att.fileName}</span>
                            <span class="value">
                              {att.fileType} · {(att.fileSize / 1024).toFixed(1)}KB
                              <span style={{ marginLeft: "8px", color: "#999" }}>
                                上传人: {att.uploadedByName} · {formatDate(att.uploadedAt)}
                              </span>
                            </span>
                          </div>
                        )}
                      </For>
                    </div>
                  </div>
                </Show>

                <div class="detail-section">
                  <h3>操作</h3>
                  {renderActionButtons()}
                </div>
              </>
            )}
          </Show>
        </div>
      </div>

      <Show when={confirmDialog().open}>
        <div class="modal-overlay" onClick={(e) => e.target === e.currentTarget && closeDialog()}>
          <div class="modal">
            <div class="modal-header">
              <div class="modal-title">{confirmDialog().title}</div>
              <button class="modal-close" onClick={closeDialog}>
                ×
              </button>
            </div>
            <div class="modal-body">
              <p>{confirmDialog().content}</p>
              <Show when={confirmDialog().showInput}>
                <div class="form-group">
                  <label>
                    {confirmDialog().inputLabel}
                    <Show when={confirmDialog().inputRequired}>
                      <span class="required">*</span>
                    </Show>
                  </label>
                  <textarea
                    class="textarea"
                    value={dialogInput()}
                    onInput={(e) => setDialogInput(e.target.value)}
                  />
                </div>
              </Show>
            </div>
            <div class="modal-footer">
              <button class="btn btn-default" onClick={closeDialog}>
                取消
              </button>
              <button class="btn btn-primary" onClick={confirmDialogAction}>
                {confirmDialog().action}
              </button>
            </div>
          </div>
        </div>
      </Show>
    </div>
  );
}
