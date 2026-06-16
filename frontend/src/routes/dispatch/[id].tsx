import { Component, createSignal, onMount } from "solid-js";
import { useNavigate, useParams, A } from "@solidjs/router";
import { useAuth } from "../../lib/auth";
import { Layout } from "../../components/Layout";
import { StatusBadge } from "../../components/StatusBadge";
import { api } from "../../lib/api";
import {
  STATUS_LABELS,
  MAIN_STATUS_LABELS,
  ROLE_LABELS,
} from "../../types";
import type { DispatchOrder, AuditLog } from "../../types";

const DispatchDetailPage: Component = () => {
  const params = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [dispatch, setDispatch] = createSignal<DispatchOrder | null>(null);
  const [auditLogs, setAuditLogs] = createSignal<AuditLog[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [actionLoading, setActionLoading] = createSignal(false);
  const [actionRemark, setActionRemark] = createSignal("");
  const [abnormalReason, setAbnormalReason] = createSignal("");
  const [visitEvidence, setVisitEvidence] = createSignal("");
  const [visitEvaluation, setVisitEvaluation] = createSignal("");
  const [validationErrors, setValidationErrors] = createSignal<string[]>([]);
  const [showActionPanel, setShowActionPanel] = createSignal(false);
  const [currentAction, setCurrentAction] = createSignal("");

  const [conflictError, setConflictError] = createSignal("");
  const [permissionError, setPermissionError] = createSignal("");

  const loadData = async () => {
    setLoading(true);
    setConflictError("");
    setPermissionError("");
    try {
      const id = parseInt(params.id);
      const [dispatchData, logsData, valData] = await Promise.all([
        api.getDispatch(id),
        api.getAuditLogs(id),
        api.validateDispatch(id).catch(() => ({ valid: true, errors: [] })),
      ]);
      setDispatch(dispatchData);
      setAuditLogs(logsData);
      setValidationErrors(valData.errors || []);
    } catch (e: any) {
      const msg = e?.message || "";
      if (msg.includes("权限不足") || msg.includes("403")) {
        setPermissionError(msg);
      }
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    if (!user()) {
      navigate("/login");
      return;
    }
    loadData();
  });

  const openAction = (action: string) => {
    setCurrentAction(action);
    setShowActionPanel(true);
    setActionRemark("");
    if (action === "abnormal_return") {
      setAbnormalReason(validationErrors().join("；") || "");
    }
    if (dispatch()) {
      setVisitEvidence(dispatch()?.return_visit_evidence || "");
      setVisitEvaluation(dispatch()?.return_visit_evaluation || "");
    }
  };

  const executeAction = async () => {
    if (!dispatch()) return;
    setActionLoading(true);
    setConflictError("");
    try {
      const data: any = {
        action: currentAction(),
        remark: actionRemark() || undefined,
        expected_version: dispatch()!.version,
      };
      if (abnormalReason()) data.abnormal_reason = abnormalReason();
      if (visitEvidence()) data.return_visit_evidence = visitEvidence();
      if (visitEvaluation()) data.return_visit_evaluation = visitEvaluation();

      await api.dispatchAction(dispatch()!.id, data);
      setShowActionPanel(false);
      await loadData();
    } catch (e: any) {
      const msg = e?.message || "未知错误";
      if (msg.includes("并发冲突")) {
        setConflictError(msg);
      } else {
        alert("操作失败：" + msg);
      }
    } finally {
      setActionLoading(false);
    }
  };

  const availableActions = () => {
    if (!dispatch()) return [];
    const actions: { key: string; label: string; color: string }[] = [];
    const s = dispatch()!.status;
    const step = dispatch()!.current_step;
    const userRole = user()?.role || "";

    const roleStepMap: Record<string, string> = {
      registrar: "correct",
      audit_supervisor: "process",
      school_reviewer: "archive",
    };
    const myStep = roleStepMap[userRole];
    if (!myStep || step !== myStep) {
      return [];
    }

    if (s === "pending_sign") {
      actions.push({ key: "sign_receive", label: "签收", color: "blue" });
    }

    if (s !== "sign_completed") {
      actions.push({ key: "sign_complete", label: "签收完成", color: "green" });
    }

    if (s !== "abnormal_return") {
      actions.push({ key: "abnormal_return", label: "异常回传", color: "red" });
    }

    if (userRole === "registrar" && step === "correct") {
      actions.push({ key: "correct", label: "补正提交", color: "yellow" });
    }
    if (userRole === "audit_supervisor" && step === "process") {
      actions.push({ key: "process", label: "办理推进", color: "purple" });
    }
    if (userRole === "school_reviewer" && step === "archive") {
      actions.push({ key: "archive", label: "归档完成", color: "gray" });
    }

    return actions;
  };

  const colorClass = (color: string) => {
    const map: Record<string, string> = {
      blue: "bg-blue-600 hover:bg-blue-700 text-white",
      green: "bg-green-600 hover:bg-green-700 text-white",
      red: "bg-red-600 hover:bg-red-700 text-white",
      yellow: "bg-yellow-500 hover:bg-yellow-600 text-white",
      purple: "bg-purple-600 hover:bg-purple-700 text-white",
      gray: "bg-gray-600 hover:bg-gray-700 text-white",
    };
    return map[color] || "bg-gray-500 text-white";
  };

  if (loading()) {
    return (
      <Layout>
        <div class="text-center py-12 text-gray-400">加载中...</div>
      </Layout>
    );
  }

  if (!dispatch()) {
    return (
      <Layout>
        <div class="text-center py-12 text-gray-400">派遣单不存在</div>
      </Layout>
    );
  }

  const d = dispatch()!;

  return (
    <Layout>
      <div class="space-y-4">
        <div class="flex items-center justify-between">
          <div>
            <A href="/dispatches" class="text-sm text-gray-500 hover:text-blue-600">
              ← 返回列表
            </A>
            <h2 class="text-xl font-bold text-gray-800 mt-1">
              实习派遣单详情
              <span class="ml-3 text-lg text-blue-600">{d.order_no}</span>
            </h2>
          </div>
          <div class="flex items-center space-x-2">
            <StatusBadge status={d.status} type="status" />
            <StatusBadge status={d.main_status} type="main" />
            <StatusBadge status={d.current_step} type="step" />
            <span class="text-sm text-gray-400">版本 v{d.version}</span>
          </div>
        </div>

        {validationErrors().length > 0 && (
          <div class="bg-red-50 border border-red-200 rounded-lg p-4">
            <div class="font-medium text-red-700 mb-2">⚠️ 校验不通过（异常原因）</div>
            <ul class="text-sm text-red-600 space-y-1">
              {validationErrors().map((err) => (
                <li>· {err}</li>
              ))}
            </ul>
          </div>
        )}

        {d.abnormal_reason && (
          <div class="bg-orange-50 border border-orange-200 rounded-lg p-4">
            <div class="font-medium text-orange-700 mb-1">异常原因</div>
            <p class="text-sm text-orange-600">{d.abnormal_reason}</p>
          </div>
        )}

        {permissionError() && (
          <div class="bg-red-50 border border-red-200 rounded-lg p-4">
            <div class="font-medium text-red-700 mb-1">权限不足</div>
            <p class="text-sm text-red-600">{permissionError()}</p>
          </div>
        )}

        {conflictError() && (
          <div class="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
            <div class="font-medium text-yellow-700 mb-1">并发冲突</div>
            <p class="text-sm text-yellow-600">{conflictError()}</p>
            <button
              onClick={() => { setConflictError(""); loadData(); }}
              class="mt-2 px-3 py-1 text-xs bg-yellow-600 text-white rounded hover:bg-yellow-700"
            >
              刷新重新加载
            </button>
          </div>
        )}

        <div class="grid grid-cols-3 gap-4">
          <div class="col-span-2 space-y-4">
            <div class="bg-white rounded-lg shadow p-6">
              <h3 class="font-bold text-gray-800 mb-4 pb-2 border-b">学生信息</h3>
              <div class="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <div class="text-gray-500">学生姓名</div>
                  <div class="font-medium text-gray-800 mt-1">{d.student_name}</div>
                </div>
                <div>
                  <div class="text-gray-500">学号</div>
                  <div class="font-medium text-gray-800 mt-1">{d.student_id}</div>
                </div>
                <div>
                  <div class="text-gray-500">学校</div>
                  <div class="font-medium text-gray-800 mt-1">{d.school_name}</div>
                </div>
                <div>
                  <div class="text-gray-500">专业</div>
                  <div class="font-medium text-gray-800 mt-1">{d.major}</div>
                </div>
              </div>
            </div>

            <div class="bg-white rounded-lg shadow p-6">
              <h3 class="font-bold text-gray-800 mb-4 pb-2 border-b">企业实习信息</h3>
              <div class="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <div class="text-gray-500">企业名称</div>
                  <div class="font-medium text-gray-800 mt-1">{d.enterprise_name}</div>
                </div>
                <div>
                  <div class="text-gray-500">岗位名称</div>
                  <div class="font-medium text-gray-800 mt-1">{d.position_name}</div>
                </div>
                <div>
                  <div class="text-gray-500">实习开始时间</div>
                  <div class="font-medium text-gray-800 mt-1">
                    {d.internship_start || "-"}
                  </div>
                </div>
                <div>
                  <div class="text-gray-500">实习结束时间</div>
                  <div class="font-medium text-gray-800 mt-1">
                    {d.internship_end || "-"}
                  </div>
                </div>
              </div>
            </div>

            <div class="bg-white rounded-lg shadow p-6">
              <h3 class="font-bold text-gray-800 mb-4 pb-2 border-b">回访评价</h3>
              <div class="space-y-4 text-sm">
                <div>
                  <div class="text-gray-500 mb-1">回访评价证据</div>
                  <div class="p-3 bg-gray-50 rounded text-gray-700">
                    {d.return_visit_evidence || "暂无回访评价证据（招生顾问需补充）"}
                  </div>
                  {!d.return_visit_evidence && (
                    <div class="mt-1 text-xs text-red-500">
                      ⚠️ 缺回访评价证据，派遣单无法完成签收
                    </div>
                  )}
                </div>
                <div>
                  <div class="text-gray-500 mb-1">回访评价内容</div>
                  <div class="p-3 bg-gray-50 rounded text-gray-700">
                    {d.return_visit_evaluation || "暂无评价内容"}
                  </div>
                </div>
              </div>
            </div>

            <div class="bg-white rounded-lg shadow p-6">
              <h3 class="font-bold text-gray-800 mb-4 pb-2 border-b">审计轨迹</h3>
              <div class="space-y-3">
                {auditLogs().length === 0 ? (
                  <div class="text-gray-400 text-sm">暂无审计记录</div>
                ) : (
                  auditLogs().map((log) => (
                    <div class="flex items-start space-x-3">
                      <div class="w-2 h-2 mt-2 rounded-full bg-blue-500 flex-shrink-0" />
                      <div class="flex-1">
                        <div class="flex items-center space-x-2 text-sm">
                          <span class="font-medium text-gray-800">
                            {log.action_label || log.action}
                          </span>
                          <span class="text-xs text-gray-400">v{log.version}</span>
                          <span class="text-xs text-gray-400">
                            {new Date(log.created_at).toLocaleString()}
                          </span>
                        </div>
                        {log.remark && (
                          <div class="text-sm text-gray-600 mt-1">{log.remark}</div>
                        )}
                        {(log.new_status || log.new_main_status) && (
                          <div class="text-xs text-gray-500 mt-1">
                            状态：{STATUS_LABELS[log.previous_status || ""] || "-"} →{" "}
                            {STATUS_LABELS[log.new_status || ""] || log.new_status}
                            <span class="mx-2">|</span>
                            流程：{MAIN_STATUS_LABELS[log.previous_main_status || ""] || "-"} →{" "}
                            {MAIN_STATUS_LABELS[log.new_main_status || ""] || log.new_main_status}
                          </div>
                        )}
                        {log.user && (
                          <div class="text-xs text-gray-400 mt-1">
                            操作人：{log.user.full_name}（{ROLE_LABELS[log.user.role] || log.user.role}）
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <div class="space-y-4">
            <div class="bg-white rounded-lg shadow p-6 sticky top-4">
              <h3 class="font-bold text-gray-800 mb-4 pb-2 border-b">操作</h3>

              <div class="space-y-2 mb-4">
                {availableActions().map((act) => (
                  <button
                    onClick={() => openAction(act.key)}
                    class={`w-full py-2 px-4 rounded text-sm font-medium ${colorClass(act.color)}`}
                  >
                    {act.label}
                  </button>
                ))}
              </div>

              <div class="text-xs text-gray-500 space-y-1 pt-3 border-t">
                <div>处理人：{d.handler_user?.full_name || "未分配"}</div>
                <div>来源：{d.source === "batch_import" ? "批量导入" : d.source}</div>
                <div>创建时间：{new Date(d.created_at).toLocaleString()}</div>
                <div>更新时间：{new Date(d.updated_at).toLocaleString()}</div>
              </div>

              {d.is_duplicate && (
                <div class="mt-3 p-2 bg-orange-50 rounded text-xs text-orange-600">
                  ⚠️ 该派遣单存在重复导入记录
                </div>
              )}
              {d.diff_note && (
                <div class="mt-2 p-2 bg-yellow-50 rounded text-xs text-yellow-700">
                  差异记录：{d.diff_note}
                </div>
              )}
            </div>
          </div>
        </div>

        {showActionPanel() && (
          <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div class="bg-white rounded-xl p-6 w-full max-w-lg mx-4">
              <h3 class="text-lg font-bold text-gray-800 mb-4">
                {availableActions().find(a => a.key === currentAction())?.label || "操作"}
              </h3>

              <div class="space-y-4">
                {currentAction() === "abnormal_return" && (
                  <div>
                    <label class="block text-sm font-medium text-gray-700 mb-1">
                      异常原因
                    </label>
                    <textarea
                      value={abnormalReason()}
                      onInput={(e) => setAbnormalReason(e.target.value)}
                      rows={4}
                      class="w-full px-3 py-2 border rounded text-sm"
                      placeholder="请填写异常原因"
                    />
                    {validationErrors().length > 0 && (
                      <p class="text-xs text-gray-500 mt-1">
                        系统检测到：{validationErrors().join("；")}
                      </p>
                    )}
                  </div>
                )}

                {(currentAction() === "sign_complete" || currentAction() === "process") && (
                  <>
                    <div>
                      <label class="block text-sm font-medium text-gray-700 mb-1">
                        回访评价证据
                      </label>
                      <textarea
                        value={visitEvidence()}
                        onInput={(e) => setVisitEvidence(e.target.value)}
                        rows={2}
                        class="w-full px-3 py-2 border rounded text-sm"
                        placeholder="如：回访录音文件名、照片等"
                      />
                    </div>
                    <div>
                      <label class="block text-sm font-medium text-gray-700 mb-1">
                        回访评价内容
                      </label>
                      <textarea
                        value={visitEvaluation()}
                        onInput={(e) => setVisitEvaluation(e.target.value)}
                        rows={2}
                        class="w-full px-3 py-2 border rounded text-sm"
                        placeholder="企业对实习生的评价内容"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label class="block text-sm font-medium text-gray-700 mb-1">
                    备注（可选）
                  </label>
                  <textarea
                    value={actionRemark()}
                    onInput={(e) => setActionRemark(e.target.value)}
                    rows={2}
                    class="w-full px-3 py-2 border rounded text-sm"
                    placeholder="操作备注"
                  />
                </div>
              </div>

              <div class="flex justify-end space-x-3 mt-6">
                <button
                  onClick={() => { setShowActionPanel(false); setConflictError(""); }}
                  disabled={actionLoading()}
                  class="px-4 py-2 text-sm text-gray-600 border rounded hover:bg-gray-50"
                >
                  取消
                </button>
                <button
                  onClick={executeAction}
                  disabled={actionLoading()}
                  class="px-4 py-2 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
                >
                  {actionLoading() ? "处理中..." : "确认"}
                </button>
              </div>

              {conflictError() && (
                <div class="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded text-sm text-yellow-700">
                  {conflictError()}
                  <button
                    onClick={() => { setConflictError(""); loadData(); }}
                    class="ml-2 text-xs underline"
                  >
                    点击刷新
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
};

export default DispatchDetailPage;
