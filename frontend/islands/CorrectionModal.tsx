import { useState, useEffect } from "preact/hooks";
import { api, type MealConfirmation } from "../utils/api.ts";

interface CorrectionModalProps {
  confirmationId: number;
  mode: "request" | "submit";
  onClose: () => void;
  onSuccess: () => void;
}

export default function CorrectionModal({
  confirmationId,
  mode,
  onClose,
  onSuccess,
}: CorrectionModalProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmation, setConfirmation] = useState<MealConfirmation | null>(null);
  const [note, setNote] = useState("");
  const [mealPlan, setMealPlan] = useState({
    breakfast: "",
    lunch: "",
    dinner: "",
    snacks: "",
    notes: "",
  });
  const [allergyCheck, setAllergyCheck] = useState({
    has_allergies: false,
    allergies: "",
    checked_by: "",
    check_date: "",
    result: "pending",
    notes: "",
  });
  const [parentFeedback, setParentFeedback] = useState({
    parent_name: "",
    feedback_date: "",
    content: "",
    satisfaction: "",
    has_special_request: false,
    special_request: "",
  });
  const [error, setError] = useState("");

  useEffect(() => {
    const loadData = async () => {
      try {
        const result = await api.getConfirmation(confirmationId);
        setConfirmation(result.confirmation);

        if (result.confirmation.meal_plan) {
          setMealPlan({
            breakfast: result.confirmation.meal_plan.breakfast || "",
            lunch: result.confirmation.meal_plan.lunch || "",
            dinner: result.confirmation.meal_plan.dinner || "",
            snacks: result.confirmation.meal_plan.snacks || "",
            notes: result.confirmation.meal_plan.notes || "",
          });
        }

        if (result.confirmation.allergy_check) {
          setAllergyCheck({
            has_allergies: result.confirmation.allergy_check.has_allergies || false,
            allergies: result.confirmation.allergy_check.allergies || "",
            checked_by: result.confirmation.allergy_check.checked_by || "",
            check_date: result.confirmation.allergy_check.check_date || "",
            result: result.confirmation.allergy_check.result || "pending",
            notes: result.confirmation.allergy_check.notes || "",
          });
        }

        if (result.confirmation.parent_feedback) {
          setParentFeedback({
            parent_name: result.confirmation.parent_feedback.parent_name || "",
            feedback_date: result.confirmation.parent_feedback.feedback_date || "",
            content: result.confirmation.parent_feedback.content || "",
            satisfaction: result.confirmation.parent_feedback.satisfaction || "",
            has_special_request: result.confirmation.parent_feedback.has_special_request || false,
            special_request: result.confirmation.parent_feedback.special_request || "",
          });
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "加载失败");
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [confirmationId]);

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    setError("");
    setSaving(true);

    try {
      if (mode === "request") {
        if (!note.trim()) {
          setError("请填写补正原因");
          setSaving(false);
          return;
        }
        await api.requestCorrection(confirmationId, note);
      } else {
        const data: Record<string, unknown> = {};
        if (note.trim()) {
          data.note = note;
        }

        if (Object.values(mealPlan).some((v) => v.trim())) {
          data.meal_plan = mealPlan;
        }
        if (allergyCheck.checked_by || allergyCheck.allergies) {
          data.allergy_check = allergyCheck;
        }
        if (parentFeedback.parent_name || parentFeedback.content) {
          data.parent_feedback = parentFeedback;
        }

        await api.submitCorrection(confirmationId, data);
      }

      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
        <div class="bg-white rounded-xl p-8 text-center">
          <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p class="text-gray-500">加载中...</p>
        </div>
      </div>
    );
  }

  if (!confirmation) {
    return null;
  }

  return (
    <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div class="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div class="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
          <h3 class="text-lg font-bold text-gray-800">
            {mode === "request" ? "发起补正申请" : "提交补正材料"}
          </h3>
          <button
            onClick={onClose}
            class="text-gray-400 hover:text-gray-600 text-xl"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} class="p-6">
          <div class="mb-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
            <div class="font-medium text-blue-800 mb-1">
              {confirmation.child_name} - {confirmation.child_class}
            </div>
            <div class="text-sm text-blue-600">
              单号：{confirmation.confirmation_no} | 当前状态：{confirmation.status_name}
            </div>
          </div>

          {error && (
            <div class="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
              {error}
            </div>
          )}

          {mode === "request" && (
            <div class="mb-6">
              <label class="block text-sm font-medium text-gray-700 mb-1">
                补正原因 <span class="text-red-500">*</span>
              </label>
              <textarea
                value={note}
                onChange={(e) => setNote((e.target as HTMLTextAreaElement).value)}
                class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                rows={3}
                placeholder="请说明需要补正的内容和原因..."
                required
              />
            </div>
          )}

          {mode === "submit" && (
            <div class="space-y-6">
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">
                  补正说明（可选）
                </label>
                <textarea
                  value={note}
                  onChange={(e) => setNote((e.target as HTMLTextAreaElement).value)}
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  rows={2}
                  placeholder="请说明本次补正的内容..."
                />
              </div>

              <div class="border border-gray-200 rounded-lg p-4">
                <h4 class="font-medium text-gray-800 mb-3 flex items-center gap-2">
                  🍱 餐食计划
                </h4>
                <div class="grid grid-cols-2 gap-3">
                  <div>
                    <label class="block text-xs text-gray-500 mb-1">早餐</label>
                    <input
                      type="text"
                      value={mealPlan.breakfast}
                      onChange={(e) => setMealPlan({ ...mealPlan, breakfast: (e.target as HTMLInputElement).value })}
                      class="w-full px-3 py-2 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                    />
                  </div>
                  <div>
                    <label class="block text-xs text-gray-500 mb-1">午餐</label>
                    <input
                      type="text"
                      value={mealPlan.lunch}
                      onChange={(e) => setMealPlan({ ...mealPlan, lunch: (e.target as HTMLInputElement).value })}
                      class="w-full px-3 py-2 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                    />
                  </div>
                  <div>
                    <label class="block text-xs text-gray-500 mb-1">晚餐</label>
                    <input
                      type="text"
                      value={mealPlan.dinner}
                      onChange={(e) => setMealPlan({ ...mealPlan, dinner: (e.target as HTMLInputElement).value })}
                      class="w-full px-3 py-2 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                    />
                  </div>
                  <div>
                    <label class="block text-xs text-gray-500 mb-1">点心</label>
                    <input
                      type="text"
                      value={mealPlan.snacks}
                      onChange={(e) => setMealPlan({ ...mealPlan, snacks: (e.target as HTMLInputElement).value })}
                      class="w-full px-3 py-2 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                    />
                  </div>
                </div>
                <div class="mt-3">
                  <label class="block text-xs text-gray-500 mb-1">备注</label>
                  <textarea
                    value={mealPlan.notes}
                    onChange={(e) => setMealPlan({ ...mealPlan, notes: (e.target as HTMLTextAreaElement).value })}
                    class="w-full px-3 py-2 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                    rows={2}
                  />
                </div>
              </div>

              <div class="border border-gray-200 rounded-lg p-4">
                <h4 class="font-medium text-gray-800 mb-3 flex items-center gap-2">
                  🩺 过敏校验
                </h4>
                <div class="flex items-center gap-2 mb-3">
                  <input
                    type="checkbox"
                    id="has_allergies"
                    checked={allergyCheck.has_allergies}
                    onChange={(e) => setAllergyCheck({ ...allergyCheck, has_allergies: (e.target as HTMLInputElement).checked })}
                    class="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                  />
                  <label for="has_allergies" class="text-sm text-gray-700">
                    存在过敏史
                  </label>
                </div>
                {allergyCheck.has_allergies && (
                  <div class="mb-3">
                    <label class="block text-xs text-gray-500 mb-1">过敏原</label>
                    <input
                      type="text"
                      value={allergyCheck.allergies}
                      onChange={(e) => setAllergyCheck({ ...allergyCheck, allergies: (e.target as HTMLInputElement).value })}
                      class="w-full px-3 py-2 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                      placeholder="如：花生、海鲜等"
                    />
                  </div>
                )}
                <div class="grid grid-cols-2 gap-3">
                  <div>
                    <label class="block text-xs text-gray-500 mb-1">校验人</label>
                    <input
                      type="text"
                      value={allergyCheck.checked_by}
                      onChange={(e) => setAllergyCheck({ ...allergyCheck, checked_by: (e.target as HTMLInputElement).value })}
                      class="w-full px-3 py-2 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                    />
                  </div>
                  <div>
                    <label class="block text-xs text-gray-500 mb-1">校验日期</label>
                    <input
                      type="date"
                      value={allergyCheck.check_date}
                      onChange={(e) => setAllergyCheck({ ...allergyCheck, check_date: (e.target as HTMLInputElement).value })}
                      class="w-full px-3 py-2 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                    />
                  </div>
                </div>
                <div class="mt-3">
                  <label class="block text-xs text-gray-500 mb-1">校验结果</label>
                  <select
                    value={allergyCheck.result}
                    onChange={(e) => setAllergyCheck({ ...allergyCheck, result: (e.target as HTMLSelectElement).value })}
                    class="w-full px-3 py-2 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  >
                    <option value="pending">待校验</option>
                    <option value="pass">通过</option>
                    <option value="fail">不通过</option>
                  </select>
                </div>
                <div class="mt-3">
                  <label class="block text-xs text-gray-500 mb-1">备注</label>
                  <textarea
                    value={allergyCheck.notes}
                    onChange={(e) => setAllergyCheck({ ...allergyCheck, notes: (e.target as HTMLTextAreaElement).value })}
                    class="w-full px-3 py-2 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                    rows={2}
                  />
                </div>
              </div>

              <div class="border border-gray-200 rounded-lg p-4">
                <h4 class="font-medium text-gray-800 mb-3 flex items-center gap-2">
                  💬 家长反馈
                </h4>
                <div class="grid grid-cols-2 gap-3">
                  <div>
                    <label class="block text-xs text-gray-500 mb-1">家长姓名</label>
                    <input
                      type="text"
                      value={parentFeedback.parent_name}
                      onChange={(e) => setParentFeedback({ ...parentFeedback, parent_name: (e.target as HTMLInputElement).value })}
                      class="w-full px-3 py-2 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                    />
                  </div>
                  <div>
                    <label class="block text-xs text-gray-500 mb-1">反馈日期</label>
                    <input
                      type="date"
                      value={parentFeedback.feedback_date}
                      onChange={(e) => setParentFeedback({ ...parentFeedback, feedback_date: (e.target as HTMLInputElement).value })}
                      class="w-full px-3 py-2 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                    />
                  </div>
                </div>
                <div class="mt-3">
                  <label class="block text-xs text-gray-500 mb-1">反馈内容</label>
                  <textarea
                    value={parentFeedback.content}
                    onChange={(e) => setParentFeedback({ ...parentFeedback, content: (e.target as HTMLTextAreaElement).value })}
                    class="w-full px-3 py-2 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                    rows={3}
                  />
                </div>
                <div class="mt-3">
                  <label class="block text-xs text-gray-500 mb-1">满意度</label>
                  <select
                    value={parentFeedback.satisfaction}
                    onChange={(e) => setParentFeedback({ ...parentFeedback, satisfaction: (e.target as HTMLSelectElement).value })}
                    class="w-full px-3 py-2 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  >
                    <option value="">请选择</option>
                    <option value="satisfied">满意</option>
                    <option value="neutral">一般</option>
                    <option value="dissatisfied">不满意</option>
                  </select>
                </div>
                <div class="flex items-center gap-2 mt-3">
                  <input
                    type="checkbox"
                    id="has_special_request"
                    checked={parentFeedback.has_special_request}
                    onChange={(e) => setParentFeedback({ ...parentFeedback, has_special_request: (e.target as HTMLInputElement).checked })}
                    class="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                  />
                  <label for="has_special_request" class="text-sm text-gray-700">
                    有特殊需求
                  </label>
                </div>
                {parentFeedback.has_special_request && (
                  <div class="mt-2">
                    <label class="block text-xs text-gray-500 mb-1">特殊需求说明</label>
                    <textarea
                      value={parentFeedback.special_request}
                      onChange={(e) => setParentFeedback({ ...parentFeedback, special_request: (e.target as HTMLTextAreaElement).value })}
                      class="w-full px-3 py-2 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                      rows={2}
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          <div class="flex gap-3 mt-6 pt-4 border-t border-gray-200">
            <button
              type="button"
              onClick={onClose}
              class="flex-1 px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg transition"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={saving}
              class="flex-1 px-4 py-2 text-sm bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving ? "保存中..." : mode === "request" ? "提交申请" : "提交补正"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
