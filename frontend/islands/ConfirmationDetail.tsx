import { useState, useEffect } from "preact/hooks";
import {
  api,
  type MealConfirmation,
  type AuditLog,
} from "../utils/api.ts";
import {
  formatDate,
  formatDateOnly,
  getUrgencyClass,
  getUrgencyText,
  getStatusClass,
  getRoleBadgeClass,
} from "../utils/store.ts";
import CorrectionModal from "./CorrectionModal.tsx";

interface ConfirmationDetailProps {
  confirmationId: number;
}

export default function ConfirmationDetail({
  confirmationId,
}: ConfirmationDetailProps) {
  const [loading, setLoading] = useState(true);
  const [confirmation, setConfirmation] = useState<MealConfirmation | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [activeSection, setActiveSection] = useState("basic");
  const [error, setError] = useState("");
  const [actionNote, setActionNote] = useState("");
  const [showActionModal, setShowActionModal] = useState<string | null>(null);
  const [correctionModal, setCorrectionModal] = useState<{
    show: boolean;
    mode: "request" | "submit";
  }>({ show: false, mode: "request" });

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const [confResult, logsResult] = await Promise.all([
        api.getConfirmation(confirmationId),
        api.getAuditLogs(confirmationId),
      ]);
      setConfirmation(confResult.confirmation);
      setAuditLogs(logsResult.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [confirmationId]);

  const handleAction = async (action: string) => {
    try {
      if (action === "request_correction") {
        setCorrectionModal({ show: true, mode: "request" });
        setShowActionModal(null);
        return;
      }

      if (action === "submit_correction") {
        setCorrectionModal({ show: true, mode: "submit" });
        setShowActionModal(null);
        return;
      }

      let result;
      switch (action) {
        case "review":
          result = await api.reviewConfirmation(confirmationId, actionNote);
          break;
        case "mark_abnormal":
          result = await api.markAbnormal(confirmationId, actionNote);
          break;
        case "re_review":
          result = await api.reReview(confirmationId, actionNote);
          break;
        case "archive":
          result = await api.archiveConfirmation(confirmationId, actionNote);
          break;
        default:
          return;
      }

      if (result) {
        setShowActionModal(null);
        setActionNote("");
        loadData();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "操作失败");
    }
  };

  const handleCorrectionComplete = () => {
    setCorrectionModal({ show: false, mode: "request" });
    loadData();
  };

  const getActionButtonClass = (action: string) => {
    switch (action) {
      case "review":
      case "re_review":
        return "bg-green-600 hover:bg-green-700 text-white";
      case "request_correction":
        return "bg-orange-600 hover:bg-orange-700 text-white";
      case "submit_correction":
        return "bg-purple-600 hover:bg-purple-700 text-white";
      case "mark_abnormal":
        return "bg-red-600 hover:bg-red-700 text-white";
      case "archive":
        return "bg-blue-600 hover:bg-blue-700 text-white";
      default:
        return "bg-gray-600 hover:bg-gray-700 text-white";
    }
  };

  const getActionLabel = (action: string) => {
    switch (action) {
      case "review":
        return "办理确认";
      case "request_correction":
        return "发起补正";
      case "submit_correction":
        return "提交补正材料";
      case "mark_abnormal":
        return "标记异常";
      case "re_review":
        return "复查通过";
      case "archive":
        return "归档";
      default:
        return action;
    }
  };

  const getAllergyResultLabel = (result: string) => {
    switch (result) {
      case "pass":
        return "通过";
      case "fail":
        return "不通过";
      default:
        return "待校验";
    }
  };

  const getAllergyResultClass = (result: string) => {
    switch (result) {
      case "pass":
        return "bg-green-100 text-green-800";
      case "fail":
        return "bg-red-100 text-red-800";
      default:
        return "bg-yellow-100 text-yellow-800";
    }
  };

  if (loading) {
    return (
      <div class="text-center py-12">
        <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-4"></div>
        <p class="text-gray-500">加载中...</p>
      </div>
    );
  }

  if (!confirmation) {
    return (
      <div class="text-center py-12">
        <div class="text-4xl mb-4">❌</div>
        <p class="text-gray-500">膳食确认单不存在</p>
        <a
          href="/confirmations"
          class="inline-block mt-4 px-4 py-2 text-sm text-blue-600 hover:bg-blue-50 rounded transition"
        >
          返回列表
        </a>
      </div>
    );
  }

  const sections = [
    { id: "basic", name: "基本信息", icon: "📄" },
    { id: "meal-plan", name: "餐食计划", icon: "🍱" },
    { id: "allergy", name: "过敏校验", icon: "🩺" },
    { id: "feedback", name: "家长反馈", icon: "💬" },
    { id: "audit", name: "审计轨迹", icon: "📋" },
  ];

  return (
    <div>
      <div class="mb-6">
        <div class="flex items-center gap-2 mb-2">
          <a
            href="/confirmations"
            class="text-blue-600 hover:text-blue-800 text-sm"
          >
            ← 返回列表
          </a>
        </div>
        <h1 class="text-2xl font-bold text-gray-800 mb-2">膳食确认单详情</h1>
        <p class="text-gray-500 text-sm">
          页面刷新后，详情、列表、统计和操作记录仍然对齐；详情页可继续补正
        </p>
      </div>

      {error && (
        <div class="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
          {error}
        </div>
      )}

      <div class="grid lg:grid-cols-4 gap-6">
        <div class="lg:col-span-1 space-y-4">
          <div class="bg-white rounded-lg border border-gray-200 p-4">
            <div class="text-center mb-4">
              <div class="text-3xl mb-2">👶</div>
              <div class="text-xl font-bold text-gray-800">{confirmation.child_name}</div>
              <div class="text-sm text-gray-500">{confirmation.child_class}</div>
            </div>

            <div class="space-y-2 text-sm">
              <div class="flex justify-between">
                <span class="text-gray-500">确认单号</span>
                <span class="font-mono">{confirmation.confirmation_no}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-gray-500">月份</span>
                <span>{confirmation.month}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-gray-500">版本</span>
                <span>v{confirmation.version}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-gray-500">补正次数</span>
                <span>{confirmation.correction_count} 次</span>
              </div>
              <div class="flex justify-between">
                <span class="text-gray-500">状态</span>
                <span class={`px-2 py-0.5 rounded text-xs font-medium ${getStatusClass(confirmation.status)}`}>
                  {confirmation.status_name}
                </span>
              </div>
              <div class="flex justify-between">
                <span class="text-gray-500">紧急程度</span>
                <span class={`px-2 py-0.5 rounded-full text-xs font-medium border ${getUrgencyClass(confirmation.urgency)}`}>
                  {getUrgencyText(confirmation.urgency)}
                </span>
              </div>
              <div class="flex justify-between">
                <span class="text-gray-500">截止日期</span>
                <span>{formatDateOnly(confirmation.deadline)}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-gray-500">创建时间</span>
                <span>{formatDate(confirmation.created_at)}</span>
              </div>
            </div>
          </div>

          <div class="bg-white rounded-lg border border-gray-200 p-4">
            <h3 class="font-medium text-gray-800 mb-3">材料完整性</h3>
            <div class="space-y-2">
              <div class="flex items-center gap-2">
                <span class={confirmation.has_meal_plan ? "text-green-600" : "text-gray-400"}>
                  {confirmation.has_meal_plan ? "✓" : "○"}
                </span>
                <span class={confirmation.has_meal_plan ? "text-gray-800" : "text-gray-400"}>
                  餐食计划
                </span>
              </div>
              <div class="flex items-center gap-2">
                <span class={confirmation.has_allergy_check ? "text-green-600" : "text-gray-400"}>
                  {confirmation.has_allergy_check ? "✓" : "○"}
                </span>
                <span class={confirmation.has_allergy_check ? "text-gray-800" : "text-gray-400"}>
                  过敏校验
                </span>
              </div>
              <div class="flex items-center gap-2">
                <span class={confirmation.has_parent_feedback ? "text-green-600" : "text-gray-400"}>
                  {confirmation.has_parent_feedback ? "✓" : "○"}
                </span>
                <span class={confirmation.has_parent_feedback ? "text-gray-800" : "text-gray-400"}>
                  家长反馈
                </span>
              </div>
            </div>
          </div>

          {confirmation.allowed_actions.length > 0 && (
            <div class="bg-white rounded-lg border border-gray-200 p-4">
              <h3 class="font-medium text-gray-800 mb-3">可执行操作</h3>
              <div class="space-y-2">
                {confirmation.allowed_actions.map((action) => (
                  <button
                    key={action}
                    onClick={() => setShowActionModal(action)}
                    class={`w-full px-3 py-2 text-sm rounded transition ${getActionButtonClass(action)}`}
                  >
                    {getActionLabel(action)}
                  </button>
                ))}
              </div>
            </div>
          )}

          {correctionModal.show && (
            <CorrectionModal
              confirmationId={confirmationId}
              mode={correctionModal.mode}
              onClose={() => setCorrectionModal({ show: false, mode: "request" })}
              onSuccess={handleCorrectionComplete}
            />
          )}
        </div>

        <div class="lg:col-span-3">
          <div class="bg-white rounded-lg border border-gray-200 mb-4">
            <div class="flex border-b border-gray-200 overflow-x-auto">
              {sections.map((section) => (
                <button
                  key={section.id}
                  onClick={() => setActiveSection(section.id)}
                  class={`px-4 py-3 text-sm font-medium whitespace-nowrap transition border-b-2 ${
                    activeSection === section.id
                      ? "border-blue-600 text-blue-600 bg-blue-50"
                      : "border-transparent text-gray-500 hover:text-gray-700 hover:bg-gray-50"
                  }`}
                >
                  <span class="mr-1">{section.icon}</span>
                  {section.name}
                </button>
              ))}
            </div>

            <div class="p-6">
              {activeSection === "basic" && (
                <div class="space-y-6">
                  <div>
                    <h3 class="font-medium text-gray-800 mb-3">基本信息</h3>
                    <div class="grid grid-cols-2 gap-4">
                      <div>
                        <label class="block text-sm text-gray-500 mb-1">幼儿姓名</label>
                        <div class="font-medium">{confirmation.child_name}</div>
                      </div>
                      <div>
                        <label class="block text-sm text-gray-500 mb-1">所在班级</label>
                        <div class="font-medium">{confirmation.child_class}</div>
                      </div>
                      <div>
                        <label class="block text-sm text-gray-500 mb-1">确认单号</label>
                        <div class="font-mono">{confirmation.confirmation_no}</div>
                      </div>
                      <div>
                        <label class="block text-sm text-gray-500 mb-1">统计月份</label>
                        <div class="font-medium">{confirmation.month}</div>
                      </div>
                    </div>
                  </div>

                  {confirmation.last_correction_note && (
                    <div>
                      <h3 class="font-medium text-gray-800 mb-3">上次补正说明</h3>
                      <div class="p-4 bg-orange-50 border border-orange-200 rounded-lg">
                        <p class="text-sm text-orange-800">{confirmation.last_correction_note}</p>
                      </div>
                    </div>
                  )}

                  {confirmation.archive_note && (
                    <div>
                      <h3 class="font-medium text-gray-800 mb-3">归档说明</h3>
                      <div class="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                        <p class="text-sm text-blue-800">{confirmation.archive_note}</p>
                      </div>
                    </div>
                  )}

                  <div>
                    <h3 class="font-medium text-gray-800 mb-3">快速导航</h3>
                    <div class="grid grid-cols-3 gap-3">
                      <button
                        onClick={() => setActiveSection("meal-plan")}
                        class={`p-4 rounded-lg border transition text-left ${
                          confirmation.has_meal_plan
                            ? "bg-green-50 border-green-200 hover:bg-green-100"
                            : "bg-gray-50 border-gray-200 hover:bg-gray-100"
                        }`}
                      >
                        <div class="text-2xl mb-1">🍱</div>
                        <div class="font-medium text-sm">餐食计划</div>
                        <div class="text-xs text-gray-500 mt-0.5">
                          {confirmation.has_meal_plan ? "已完善" : "待补充"}
                        </div>
                      </button>
                      <button
                        onClick={() => setActiveSection("allergy")}
                        class={`p-4 rounded-lg border transition text-left ${
                          confirmation.has_allergy_check
                            ? "bg-green-50 border-green-200 hover:bg-green-100"
                            : "bg-gray-50 border-gray-200 hover:bg-gray-100"
                        }`}
                      >
                        <div class="text-2xl mb-1">🩺</div>
                        <div class="font-medium text-sm">过敏校验</div>
                        <div class="text-xs text-gray-500 mt-0.5">
                          {confirmation.has_allergy_check ? "已完善" : "待补充"}
                        </div>
                      </button>
                      <button
                        onClick={() => setActiveSection("feedback")}
                        class={`p-4 rounded-lg border transition text-left ${
                          confirmation.has_parent_feedback
                            ? "bg-green-50 border-green-200 hover:bg-green-100"
                            : "bg-gray-50 border-gray-200 hover:bg-gray-100"
                        }`}
                      >
                        <div class="text-2xl mb-1">💬</div>
                        <div class="font-medium text-sm">家长反馈</div>
                        <div class="text-xs text-gray-500 mt-0.5">
                          {confirmation.has_parent_feedback ? "已完善" : "待补充"}
                        </div>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {activeSection === "meal-plan" && (
                <div>
                  <div class="flex items-center justify-between mb-4">
                    <h3 class="font-medium text-gray-800">🍱 餐食计划</h3>
                    <button
                      onClick={() => setActiveSection("basic")}
                      class="text-sm text-blue-600 hover:text-blue-800"
                    >
                      ← 返回详情
                    </button>
                  </div>

                  {confirmation.meal_plan ? (
                    <div class="space-y-4">
                      <div class="grid grid-cols-2 gap-4">
                        <div class="p-4 bg-yellow-50 rounded-lg">
                          <div class="text-sm text-gray-500 mb-1">🌅 早餐</div>
                          <div class="font-medium">{confirmation.meal_plan.breakfast}</div>
                        </div>
                        <div class="p-4 bg-orange-50 rounded-lg">
                          <div class="text-sm text-gray-500 mb-1">☀️ 午餐</div>
                          <div class="font-medium">{confirmation.meal_plan.lunch}</div>
                        </div>
                        <div class="p-4 bg-blue-50 rounded-lg">
                          <div class="text-sm text-gray-500 mb-1">🌙 晚餐</div>
                          <div class="font-medium">{confirmation.meal_plan.dinner}</div>
                        </div>
                        <div class="p-4 bg-green-50 rounded-lg">
                          <div class="text-sm text-gray-500 mb-1">🍎 点心</div>
                          <div class="font-medium">{confirmation.meal_plan.snacks}</div>
                        </div>
                      </div>
                      {confirmation.meal_plan.notes && (
                        <div class="p-4 bg-gray-50 rounded-lg">
                          <div class="text-sm text-gray-500 mb-1">备注</div>
                          <div class="text-sm">{confirmation.meal_plan.notes}</div>
                        </div>
                      )}
                      <div class="text-xs text-gray-400">
                        更新时间：{formatDate(confirmation.meal_plan.updated_at)}
                      </div>
                    </div>
                  ) : (
                    <div class="text-center py-8">
                      <div class="text-4xl mb-3">🍱</div>
                      <p class="text-gray-500">暂无餐食计划</p>
                      <p class="text-sm text-gray-400 mt-1">请通过「提交补正」补充餐食计划信息</p>
                    </div>
                  )}
                </div>
              )}

              {activeSection === "allergy" && (
                <div>
                  <div class="flex items-center justify-between mb-4">
                    <h3 class="font-medium text-gray-800">🩺 过敏校验</h3>
                    <button
                      onClick={() => setActiveSection("basic")}
                      class="text-sm text-blue-600 hover:text-blue-800"
                    >
                      ← 返回详情
                    </button>
                  </div>

                  {confirmation.allergy_check ? (
                    <div class="space-y-4">
                      <div class="flex items-center gap-4">
                        <span class={`px-3 py-1 rounded-full text-sm font-medium ${getAllergyResultClass(confirmation.allergy_check.result)}`}>
                          校验结果：{getAllergyResultLabel(confirmation.allergy_check.result)}
                        </span>
                        <span class="text-sm text-gray-500">
                          校验人：{confirmation.allergy_check.checked_by}
                        </span>
                        <span class="text-sm text-gray-500">
                          校验日期：{formatDateOnly(confirmation.allergy_check.check_date)}
                        </span>
                      </div>

                      <div class="p-4 bg-gray-50 rounded-lg">
                        <div class="flex items-center gap-2 mb-2">
                          <span class="text-sm text-gray-500">过敏史：</span>
                          <span class={confirmation.allergy_check.has_allergies ? "text-red-600 font-medium" : "text-green-600"}>
                            {confirmation.allergy_check.has_allergies ? "有" : "无"}
                          </span>
                        </div>
                        {confirmation.allergy_check.has_allergies && confirmation.allergy_check.allergies && (
                          <div class="text-sm text-gray-700">
                            过敏原：{confirmation.allergy_check.allergies}
                          </div>
                        )}
                      </div>

                      {confirmation.allergy_check.notes && (
                        <div class="p-4 bg-gray-50 rounded-lg">
                          <div class="text-sm text-gray-500 mb-1">备注</div>
                          <div class="text-sm">{confirmation.allergy_check.notes}</div>
                        </div>
                      )}

                      <div class="text-xs text-gray-400">
                        更新时间：{formatDate(confirmation.allergy_check.updated_at)}
                      </div>
                    </div>
                  ) : (
                    <div class="text-center py-8">
                      <div class="text-4xl mb-3">🩺</div>
                      <p class="text-gray-500">暂无过敏校验记录</p>
                      <p class="text-sm text-gray-400 mt-1">请通过「提交补正」补充过敏校验信息</p>
                    </div>
                  )}
                </div>
              )}

              {activeSection === "feedback" && (
                <div>
                  <div class="flex items-center justify-between mb-4">
                    <h3 class="font-medium text-gray-800">💬 家长反馈</h3>
                    <button
                      onClick={() => setActiveSection("basic")}
                      class="text-sm text-blue-600 hover:text-blue-800"
                    >
                      ← 返回详情
                    </button>
                  </div>

                  {confirmation.parent_feedback ? (
                    <div class="space-y-4">
                      <div class="grid grid-cols-2 gap-4">
                        <div>
                          <label class="block text-sm text-gray-500 mb-1">家长姓名</label>
                          <div class="font-medium">{confirmation.parent_feedback.parent_name}</div>
                        </div>
                        <div>
                          <label class="block text-sm text-gray-500 mb-1">反馈日期</label>
                          <div class="font-medium">{formatDateOnly(confirmation.parent_feedback.feedback_date)}</div>
                        </div>
                      </div>

                      <div class="p-4 bg-gray-50 rounded-lg">
                        <div class="text-sm text-gray-500 mb-1">反馈内容</div>
                        <div class="text-sm">{confirmation.parent_feedback.content}</div>
                      </div>

                      <div class="p-4 bg-gray-50 rounded-lg">
                        <div class="text-sm text-gray-500 mb-1">满意度</div>
                        <div class="font-medium">
                          {confirmation.parent_feedback.satisfaction === "satisfied"
                            ? "😊 满意"
                            : confirmation.parent_feedback.satisfaction === "neutral"
                            ? "😐 一般"
                            : confirmation.parent_feedback.satisfaction === "dissatisfied"
                            ? "😞 不满意"
                            : "未评价"}
                        </div>
                      </div>

                      {confirmation.parent_feedback.has_special_request && (
                        <div class="p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                          <div class="text-sm font-medium text-yellow-800 mb-1">⚠️ 特殊需求</div>
                          <div class="text-sm text-yellow-700">{confirmation.parent_feedback.special_request}</div>
                        </div>
                      )}

                      <div class="text-xs text-gray-400">
                        更新时间：{formatDate(confirmation.parent_feedback.updated_at)}
                      </div>
                    </div>
                  ) : (
                    <div class="text-center py-8">
                      <div class="text-4xl mb-3">💬</div>
                      <p class="text-gray-500">暂无家长反馈</p>
                      <p class="text-sm text-gray-400 mt-1">请通过「提交补正」补充家长反馈信息</p>
                    </div>
                  )}
                </div>
              )}

              {activeSection === "audit" && (
                <div>
                  <div class="flex items-center justify-between mb-4">
                    <h3 class="font-medium text-gray-800">📋 审计轨迹</h3>
                    <button
                      onClick={() => setActiveSection("basic")}
                      class="text-sm text-blue-600 hover:text-blue-800"
                    >
                      ← 返回详情
                    </button>
                  </div>

                  {auditLogs.length > 0 ? (
                    <div class="relative">
                      <div class="absolute left-4 top-0 bottom-0 w-0.5 bg-gray-200"></div>
                      <div class="space-y-6">
                        {auditLogs.map((log, index) => (
                          <div key={log.id} class="relative pl-10">
                            <div class="absolute left-2.5 w-3 h-3 bg-blue-500 rounded-full border-2 border-white shadow"></div>
                            <div class="bg-gray-50 rounded-lg p-4">
                              <div class="flex items-center justify-between mb-2">
                                <div class="flex items-center gap-2">
                                  <span class="font-medium text-gray-800">{log.action}</span>
                                  <span class={`px-2 py-0.5 rounded text-xs font-medium ${getRoleBadgeClass(log.user_role)}`}>
                                    {log.user_name}
                                  </span>
                                </div>
                                <span class="text-xs text-gray-400">{formatDate(log.created_at)}</span>
                              </div>
                              {(log.old_status || log.new_status) && (
                                <div class="text-sm text-gray-600 mb-1">
                                  {log.old_status && (
                                    <span>
                                      状态变更：
                                      <span class="text-gray-500">
                                        {log.old_status === "pending" ? "待确认" :
                                         log.old_status === "correction_requested" ? "待补正" :
                                         log.old_status === "corrected" ? "已补正" :
                                         log.old_status === "abnormal" ? "异常" :
                                         log.old_status === "reviewed" ? "已复查" : log.old_status}
                                      </span>
                                    </span>
                                  )}
                                  {log.new_status && (
                                    <span>
                                      {" → "}
                                      <span class="text-blue-600 font-medium">
                                        {log.new_status === "pending" ? "待确认" :
                                         log.new_status === "correction_requested" ? "待补正" :
                                         log.new_status === "corrected" ? "已补正" :
                                         log.new_status === "abnormal" ? "异常" :
                                         log.new_status === "reviewed" ? "已复查" :
                                         log.new_status === "archived" ? "已归档" : log.new_status}
                                      </span>
                                    </span>
                                  )}
                                </div>
                              )}
                              {log.details && (
                                <div class="text-sm text-gray-500">备注：{log.details}</div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div class="text-center py-8">
                      <div class="text-4xl mb-3">📋</div>
                      <p class="text-gray-500">暂无操作记录</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {showActionModal && (
        <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div class="bg-white rounded-xl shadow-xl max-w-md w-full p-6">
            <h3 class="text-lg font-bold text-gray-800 mb-4">
              {getActionLabel(showActionModal)}
            </h3>
            <p class="text-sm text-gray-600 mb-4">
              确认单：{confirmation.child_name}（{confirmation.confirmation_no}）
            </p>

            <div class="mb-4">
              <label class="block text-sm font-medium text-gray-700 mb-1">备注（可选）</label>
              <textarea
                value={actionNote}
                onChange={(e) => setActionNote((e.target as HTMLTextAreaElement).value)}
                class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                rows={3}
                placeholder="请输入处理备注..."
              />
            </div>

            <div class="flex gap-3">
              <button
                onClick={() => {
                  setShowActionModal(null);
                  setActionNote("");
                }}
                class="flex-1 px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg transition"
              >
                取消
              </button>
              <button
                onClick={() => handleAction(showActionModal)}
                class={`flex-1 px-4 py-2 text-sm rounded-lg transition ${getActionButtonClass(showActionModal)}`}
              >
                确认
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
