import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import dayjs from "dayjs";
import {
  api,
  Manuscript,
  Operation,
  getUser,
  STATUS_COLORS,
  ROLE_LABELS,
} from "../lib/api";

export const Route = createFileRoute("/manuscripts/$id")({
  component: ManuscriptDetailPage,
});

type ActionKey =
  | "correct"
  | "process_pass"
  | "process_return"
  | "review_pass"
  | "review_return";

function ManuscriptDetailPage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const user = getUser();
  const [data, setData] = useState<Manuscript | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeAction, setActiveAction] = useState<ActionKey | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [actionForm, setActionForm] = useState({
    evidence: "",
    remark: "",
    exception_reason: "",
  });
  const [actionResult, setActionResult] = useState<any>(null);
  const [actionError, setActionError] = useState("");

  const load = async () => {
    setLoading(true);
    const res = await api.getManuscript(Number(id));
    if (res.code === 0) setData(res.data as Manuscript);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, [id]);

  if (loading) {
    return (
      <div className="text-center py-20 text-gray-400">加载中...</div>
    );
  }
  if (!data) {
    return (
      <div className="text-center py-20">
        <div className="text-4xl mb-4">❌</div>
        <div className="text-gray-500 mb-4">稿件不存在或加载失败</div>
        <button
          onClick={() => navigate({ to: "/manuscripts" })}
          className="text-primary-600 hover:underline"
        >
          返回列表
        </button>
      </div>
    );
  }

  const ops: Operation[] = data.operations || [];

  const actionLabels: Record<ActionKey, { title: string; color: string; btn: string }> = {
    correct: {
      title: "补正材料 · 采编助理补齐证据",
      color: "from-purple-500 to-indigo-600",
      btn: "提交补正",
    },
    process_pass: {
      title: "审核办理通过 · 责任编辑推进",
      color: "from-blue-500 to-sky-600",
      btn: "审核通过",
    },
    process_return: {
      title: "退回补正 · 责任编辑",
      color: "from-orange-500 to-amber-600",
      btn: "退回补正",
    },
    review_pass: {
      title: "复核归档通过 · 总编室收口",
      color: "from-emerald-500 to-teal-600",
      btn: "复核归档完成",
    },
    review_return: {
      title: "复核退回补正 · 总编室",
      color: "from-rose-500 to-pink-600",
      btn: "退回补正",
    },
  };

  const doAction = async () => {
    setSubmitting(true);
    setActionError("");
    try {
      let res: any;
      const v = data.version;
      if (activeAction === "correct") {
        res = await api.correctManuscript(data.id, {
          evidence: actionForm.evidence,
          remark: actionForm.remark,
          expected_version: v,
        });
      } else if (activeAction === "process_pass") {
        if (data.is_overdue_flag && !actionForm.exception_reason.trim()) {
          setActionError("该单据已逾期，审核通过必须说明逾期处理原因");
          setSubmitting(false);
          return;
        }
        res = await api.processManuscript(data.id, {
          evidence: actionForm.evidence,
          remark: actionForm.remark,
          pass_decision: true,
          exception_reason: actionForm.exception_reason || undefined,
          expected_version: v,
        });
      } else if (activeAction === "process_return") {
        if (!actionForm.exception_reason.trim()) {
          setActionError("退回补正必须填写异常原因");
          setSubmitting(false);
          return;
        }
        res = await api.processManuscript(data.id, {
          evidence: actionForm.evidence,
          remark: actionForm.remark,
          pass_decision: false,
          exception_reason: actionForm.exception_reason,
          expected_version: v,
        });
      } else if (activeAction === "review_pass") {
        if (data.is_overdue_flag && !actionForm.exception_reason.trim()) {
          setActionError("该单据已逾期，复核通过必须说明逾期处理原因");
          setSubmitting(false);
          return;
        }
        res = await api.reviewManuscript(data.id, {
          evidence: actionForm.evidence,
          remark: actionForm.remark,
          pass_decision: true,
          exception_reason: actionForm.exception_reason || undefined,
          expected_version: v,
        });
      } else if (activeAction === "review_return") {
        if (!actionForm.exception_reason.trim()) {
          setActionError("复核退回必须填写异常原因");
          setSubmitting(false);
          return;
        }
        res = await api.reviewManuscript(data.id, {
          evidence: actionForm.evidence,
          remark: actionForm.remark,
          pass_decision: false,
          exception_reason: actionForm.exception_reason,
          expected_version: v,
        });
      }
      if (!res) return;
      if (res.code === 0) {
        setActionResult({ type: "success", message: res.message });
        setActiveAction(null);
        setActionForm({ evidence: "", remark: "", exception_reason: "" });
        setTimeout(() => {
          setActionResult(null);
          load();
        }, 1200);
      } else {
        const errCode = res.error_code;
        const codeMap: Record<string, string> = {
          MISSING_EVIDENCE: "缺少证据材料",
          VERSION_CONFLICT: "版本冲突（请刷新）",
          STATUS_CONFLICT: "状态冲突",
          PERMISSION_DENIED: "越权操作",
          OVERDUE_BLOCKED: "逾期单据不可放行",
          NOT_FOUND: "单据不存在",
        };
        setActionError(
          `[${codeMap[errCode] || errCode || "失败"}] ${res.message}`
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <button
          onClick={() => navigate({ to: "/manuscripts" })}
          className="text-sm text-gray-500 hover:text-gray-700"
        >
          ← 返回稿件列表
        </button>
        <div className="flex items-center gap-2 text-xs text-gray-500">
          <span>当前角色：</span>
          <span
            className={`px-2 py-0.5 rounded-full ${
              user?.role === "registrar"
                ? "bg-purple-100 text-purple-700"
                : user?.role === "supervisor"
                ? "bg-blue-100 text-blue-700"
                : "bg-emerald-100 text-emerald-700"
            }`}
          >
            {ROLE_LABELS[user?.role || "registrar"]}
          </span>
        </div>
      </div>

      {actionResult?.type === "success" && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-700 text-sm font-medium animate-pulse">
          ✅ {actionResult.message}
        </div>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <div
          className={`px-6 py-5 border-b border-gray-100 ${
            data.is_overdue_flag
              ? "bg-gradient-to-r from-rose-50 to-amber-50"
              : "bg-gradient-to-r from-slate-50 to-blue-50"
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-gray-500 bg-white px-2 py-1 rounded border border-gray-200">
                  {data.manuscript_no}
                </span>
                <span
                  className={`inline-block px-2.5 py-1 text-xs font-medium rounded-md border ${STATUS_COLORS[data.status]}`}
                >
                  {data.status_name}
                </span>
                <span className="text-xs text-gray-500 bg-white px-2 py-1 rounded border border-gray-200">
                  版本 v{data.version}
                </span>
                {data.is_overdue_flag && (
                  <span className="text-xs px-2 py-1 rounded-full bg-rose-100 text-rose-700 border border-rose-200 font-medium">
                    ⚠️ 已逾期
                  </span>
                )}
              </div>
              <h2 className="mt-3 text-xl font-bold text-gray-900">
                {data.title}
              </h2>
            </div>
            <div className="text-right shrink-0">
              <div className="text-xs text-gray-500 mb-1">当前负责环节</div>
              <div
                className={`text-sm font-bold ${
                  data.current_handler_role === user?.role
                    ? "text-primary-600"
                    : "text-gray-700"
                }`}
              >
                {data.handler_role_name || "已归档完成"}
              </div>
              {data.current_handler_role === user?.role && (
                <div className="mt-1 text-xs text-primary-600 font-medium">
                  → 该您处理了
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-6 text-sm">
          {[
            ["✍️", "作者", data.author],
            ["📂", "分类", data.category],
            ["📊", "字数", `${data.word_count} 字`],
            ["📦", "证据数", `${data.evidence_count} 份`],
            ["📅", "投稿日期", dayjs(data.submission_date).format("YYYY-MM-DD HH:mm")],
            [
              "⏰",
              "截止日期",
              data.deadline ? (
                <span
                  className={
                    data.is_overdue_flag ? "text-rose-600 font-bold" : ""
                  }
                >
                  {dayjs(data.deadline).format("YYYY-MM-DD HH:mm")}
                  {data.is_overdue_flag && (
                    <span className="ml-1 text-xs bg-rose-100 text-rose-700 px-1.5 py-0.5 rounded">
                      已逾期 {dayjs().diff(dayjs(data.deadline), "day")} 天
                    </span>
                  )}
                </span>
              ) : (
                "-"
              ),
            ],
            ["👤", "登记人", data.creator_name || "-"],
            ["🏢", "登记部门", data.creator_dept || "-"],
          ].map(([icon, k, v]) => (
            <div
              key={String(k)}
              className="p-3 bg-gray-50 rounded-lg border border-gray-100"
            >
              <div className="text-xs text-gray-500">
                <span className="mr-1">{icon}</span>
                {k}
              </div>
              <div className="mt-1 font-medium text-gray-800">{v}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <h3 className="font-semibold text-gray-900 flex items-center gap-2">
            <span>🎯</span>
            可操作区域
          </h3>
          <div className="text-xs text-gray-500">
            根据当前角色和审核环节动态显示可用操作
          </div>
        </div>
        <div className="p-6">
          {data.available_actions?.length === 0 ? (
            <div className="py-8 text-center">
              <div className="text-4xl mb-3">
                {data.status === "synced" ? "📦" : "⏳"}
              </div>
              <div className="text-gray-500 font-medium">
                {data.status === "synced"
                  ? "此审核单已完成归档同步，流程结束"
                  : "当前环节暂无可执行的操作"}
              </div>
              <div className="text-xs text-gray-400 mt-1">
                {data.status !== "synced" &&
                  `下一环节由「${data.handler_role_name}」处理`}
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-3">
              {data.available_actions?.map((a) => {
                const isRet = a.key.endsWith("_return");
                const base = a.key.startsWith("correct")
                  ? "purple"
                  : a.key.startsWith("process")
                  ? "blue"
                  : "emerald";
                return (
                  <div key={a.key} className="flex flex-col items-start">
                    <button
                      onClick={() => {
                        setActiveAction(a.key as ActionKey);
                        setActionError("");
                        setActionForm({
                          evidence: "",
                          remark: "",
                          exception_reason: "",
                        });
                      }}
                      className={`px-5 py-3 rounded-xl font-medium shadow-sm border transition-all text-white ${
                        isRet
                          ? "bg-orange-500 hover:bg-orange-600 border-orange-600"
                          : `bg-${base}-600 hover:bg-${base}-700 border-${base}-700`
                      }`}
                      style={
                        !isRet
                          ? {
                              backgroundColor:
                                base === "purple"
                                  ? "#8b5cf6"
                                  : base === "blue"
                                  ? "#3b82f6"
                                  : "#10b981",
                            }
                          : undefined
                      }
                    >
                      {isRet ? "↩️" : "✔️"} {a.label}
                    </button>
                    {a.warning && (
                      <div className="mt-2 text-xs text-rose-600 max-w-xs">
                        {a.warning}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {activeAction && (
          <div className="border-t border-gray-100 bg-gradient-to-b from-slate-50 to-white">
            <div className="p-6 space-y-5">
              <div
                className={`p-4 rounded-xl bg-gradient-to-r ${
                  actionLabels[activeAction].color
                } text-white`}
              >
                <h4 className="font-bold flex items-center gap-2">
                  <span>⚙️</span>
                  {actionLabels[activeAction].title}
                </h4>
                <p className="text-sm text-white/80 mt-1">
                  本次操作将留痕在 SQLite 中，包含状态变化、证据材料和异常原因
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  📎 证据 / 操作说明 <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={4}
                  value={actionForm.evidence}
                  onChange={(e) =>
                    setActionForm({ ...actionForm, evidence: e.target.value })
                  }
                  placeholder={`请填写${actionLabels[activeAction].title.split(" · ")[0]}的具体证据或意见说明（必填，最少1个字符）`}
                  className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>

              {(activeAction.includes("_return") ||
                (activeAction === "review_pass" && data.is_overdue_flag) ||
                (activeAction === "process_pass" && data.is_overdue_flag)) && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    ⚠️ 异常原因说明{" "}
                    <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    rows={3}
                    value={actionForm.exception_reason}
                    onChange={(e) =>
                      setActionForm({
                        ...actionForm,
                        exception_reason: e.target.value,
                      })
                    }
                    placeholder={
                      activeAction === "review_pass" && data.is_overdue_flag
                        ? "请说明该逾期单据的复核通过原因及逾期处理方案（必填）"
                        : activeAction === "process_pass" && data.is_overdue_flag
                        ? "请说明该逾期稿件的审核通过原因及逾期处理方案（必填）"
                        : "请详细说明退回补正的异常原因，方便登记员补齐材料（必填）"
                    }
                    className="w-full px-4 py-2.5 rounded-lg border border-rose-300 focus:outline-none focus:ring-2 focus:ring-rose-500 bg-rose-50/30"
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  💬 备注（可选）
                </label>
                <input
                  value={actionForm.remark}
                  onChange={(e) =>
                    setActionForm({ ...actionForm, remark: e.target.value })
                  }
                  placeholder="可填写补充备注信息"
                  className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>

              {actionError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-sm text-rose-700">
                  ❌ {actionError}
                </div>
              )}

              <div className="flex items-center gap-3 pt-2">
                <button
                  onClick={doAction}
                  disabled={submitting}
                  className="px-6 py-2.5 bg-primary-600 hover:bg-primary-700 text-white font-medium rounded-lg shadow-sm disabled:opacity-60"
                >
                  {submitting ? "提交中..." : actionLabels[activeAction].btn}
                </button>
                <button
                  onClick={() => setActiveAction(null)}
                  className="px-6 py-2.5 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
                >
                  取消
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100">
          <h3 className="font-semibold text-gray-900 flex items-center gap-2">
            <span>🔍</span>
            处理顺序 · 操作痕迹追溯
          </h3>
          <p className="mt-1 text-xs text-gray-500">
            按时间顺序展示补正、办理、复核、异常说明等所有操作，全流程留痕
          </p>
        </div>
        <div className="p-6">
          <div className="relative pl-8">
            <div className="absolute left-3 top-2 bottom-2 w-0.5 bg-gradient-to-b from-purple-200 via-blue-200 to-emerald-200" />
            {ops.length === 0 ? (
              <div className="py-6 text-center text-gray-400 text-sm">
                暂无操作记录
              </div>
            ) : (
              <div className="space-y-6">
                {ops.map((op, i) => {
                  const isLast = i === ops.length - 1;
                  const dotColor =
                    op.operator_role === "registrar"
                      ? "bg-purple-500"
                      : op.operator_role === "supervisor"
                      ? "bg-blue-500"
                      : "bg-emerald-500";
                  return (
                    <div key={op.id} className="relative">
                      <div
                        className={`absolute -left-7 top-1 w-5 h-5 rounded-full timeline-dot ${dotColor} flex items-center justify-center text-white text-[10px] font-bold`}
                      >
                        {op.operation_order}
                      </div>
                      <div
                        className={`rounded-xl border ${
                          op.exception_reason
                            ? "border-rose-200 bg-rose-50/40"
                            : isLast
                            ? "border-primary-200 bg-primary-50/40 shadow-sm"
                            : "border-gray-200 bg-gray-50/40"
                        } p-4`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`text-xs px-2 py-0.5 rounded-full ${
                                op.operator_role === "registrar"
                                  ? "bg-purple-100 text-purple-700"
                                  : op.operator_role === "supervisor"
                                  ? "bg-blue-100 text-blue-700"
                                  : "bg-emerald-100 text-emerald-700"
                              }`}
                            >
                              {op.operator_role_name}
                            </span>
                            <span className="text-sm font-bold text-gray-800">
                              {op.action_name}
                            </span>
                            {(op.prev_status || op.new_status) && (
                              <span className="text-xs text-gray-500 flex items-center gap-1">
                                {op.prev_status_name}
                                <span className="text-gray-300">→</span>
                                <span className="font-medium text-gray-700">
                                  {op.new_status_name}
                                </span>
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-gray-400">
                            {dayjs(op.created_at).format("MM-DD HH:mm:ss")}
                          </div>
                        </div>
                        <div className="mt-2 text-xs text-gray-600 flex flex-wrap gap-x-4 gap-y-1">
                          <span>
                            操作人：
                            <span className="font-medium text-gray-700">
                              {op.operator_name || "-"}
                            </span>
                            <span className="text-gray-400 mx-1">·</span>
                            {op.operator_dept || "-"}
                          </span>
                        </div>
                        <div className="mt-3 space-y-2 text-sm">
                          {op.evidence && (
                            <div className="p-2.5 bg-white rounded-lg border border-gray-100">
                              <div className="text-xs text-gray-500 mb-1">
                                📎 证据材料
                              </div>
                              <div className="text-gray-800 whitespace-pre-wrap">
                                {op.evidence}
                              </div>
                            </div>
                          )}
                          {op.exception_reason && (
                            <div className="p-2.5 bg-rose-50 rounded-lg border border-rose-200">
                              <div className="text-xs text-rose-600 mb-1 font-medium">
                                ⚠️ 异常原因
                              </div>
                              <div className="text-rose-800 whitespace-pre-wrap">
                                {op.exception_reason}
                              </div>
                            </div>
                          )}
                          {op.remark && (
                            <div className="p-2.5 bg-sky-50 rounded-lg border border-sky-200">
                              <div className="text-xs text-sky-600 mb-1">
                                💬 备注
                              </div>
                              <div className="text-sky-800">{op.remark}</div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          {
            role: "registrar",
            icon: "📝",
            name: "稿件审核登记员",
            desc: "登记审核单、补正材料、补齐证据",
            color: "purple",
          },
          {
            role: "supervisor",
            icon: "✍️",
            name: "稿件审核审核主管",
            desc: "审核办理、责任编辑推进审核",
            color: "blue",
          },
          {
            role: "reviewer",
            icon: "📮",
            name: "新闻采编中心复核负责人",
            desc: "复核归档、总编室收口同步",
            color: "emerald",
          },
        ].map((r) => {
          const c =
            r.color === "purple"
              ? "purple"
              : r.color === "blue"
              ? "blue"
              : "emerald";
          const isMine = data.current_handler_role === r.role;
          const bgMap: Record<string, string> = {
            purple: "bg-purple-50 border-purple-200",
            blue: "bg-blue-50 border-blue-200",
            emerald: "bg-emerald-50 border-emerald-200",
          };
          return (
            <div
              key={r.role}
              className={`rounded-xl border p-4 ${
                isMine
                  ? bgMap[c] + " shadow-md ring-1"
                  : "bg-white border-gray-200"
              }`}
            >
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-lg flex items-center justify-center text-xl text-white`}
                  style={{
                    backgroundColor:
                      c === "purple"
                        ? "#8b5cf6"
                        : c === "blue"
                        ? "#3b82f6"
                        : "#10b981",
                  }}
                >
                  {r.icon}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-bold text-gray-900">
                    {r.name}
                    {isMine && (
                      <span className="ml-2 text-xs text-primary-600 font-medium">
                        ⬅ 当前
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-gray-500">{r.desc}</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
