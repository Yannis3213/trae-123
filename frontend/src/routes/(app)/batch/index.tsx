import { useNavigate } from "@solidjs/router";
import { Component, createEffect, createSignal, For, Show } from "solid-js";
import { billApi } from "~/lib/api";
import type { EnergyBill, BillStatus, BatchProcessResult, BatchProcessItemResult, ProcessingRequest, BatchProcessItem } from "~/lib/types";
import { STATUS_NAMES, STATUS_COLORS, ENERGY_TYPE_NAMES } from "~/lib/types";
import { authStore } from "~/store/auth";
import dayjs from "dayjs";

const BatchProcessPage: Component = () => {
  const navigate = useNavigate();
  const { user, isParkManager, isEngineeringSupervisor, isEnterpriseCustomerService } = authStore();
  const urlSearchParams = new URLSearchParams(window.location.search);
  const initialIds = urlSearchParams.get("ids")?.split(",") || [];

  const [selectedBills, setSelectedBills] = createSignal<EnergyBill[]>([]);
  const [results, setResults] = createSignal<BatchProcessItemResult[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [processing, setProcessing] = createSignal(false);
  const [showResults, setShowResults] = createSignal(false);
  const [processForm, setProcessForm] = createSignal<ProcessingRequest>({
    target_status: "" as BillStatus,
    processing_opinion: "",
    responsible_person: "",
    deadline: "",
    audit_remark: "",
    evidence: {} as any,
  });
  const [error, setError] = createSignal("");

  const loadSelectedBills = async () => {
    if (initialIds.length === 0) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const bills = await Promise.all(
        initialIds.map((id) => billApi.getDetail(parseInt(id)).then((r) => r.data))
      );
      setSelectedBills(bills);
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    loadSelectedBills();
  }, []);

  const getAvailableTransitions = (): { value: BillStatus; label: string }[] => {
    if (!user()) return [];
    const role = user()!.role;

    const transitions: { value: BillStatus; label: string }[] = [];

    if (isEnterpriseCustomerService()) {
      transitions.push({ value: "assigned", label: "分派处理" });
      transitions.push({ value: "in_process", label: "开始处理" });
      transitions.push({ value: "transferred", label: "转办工程主管" });
      transitions.push({ value: "materials_missing", label: "标记缺材料" });
      transitions.push({ value: "returned", label: "退回补正" });
    }

    if (isEngineeringSupervisor()) {
      transitions.push({ value: "in_process", label: "继续处理" });
      transitions.push({ value: "reviewed", label: "提交复核" });
      transitions.push({ value: "materials_missing", label: "标记缺材料" });
      transitions.push({ value: "returned", label: "退回补正" });
    }

    if (isParkManager()) {
      transitions.push({ value: "paid", label: "确认缴费核销" });
      transitions.push({ value: "visited", label: "完成回访归档" });
      transitions.push({ value: "returned", label: "退回补正" });
      transitions.push({ value: "in_process", label: "重新发起处理" });
    }

    return transitions;
  };

  const evidenceFields = () => {
    const target = processForm().target_status;
    const fields: { key: string; label: string; required: boolean }[] = [];

    if (target === "transferred") {
      fields.push({ key: "transfer_note", label: "转办说明", required: true });
    }
    if (target === "materials_missing") {
      fields.push({ key: "missing_materials", label: "缺失材料清单", required: true });
    }
    if (target === "reviewed") {
      fields.push({ key: "meter_photo", label: "抄表照片", required: true });
      fields.push({ key: "onsite_verification", label: "现场核实记录", required: true });
    }
    if (target === "paid") {
      fields.push({ key: "payment_voucher", label: "缴费凭证", required: true });
    }
    if (target === "visited") {
      fields.push({ key: "visit_record", label: "回访记录", required: true });
    }
    if (target === "returned") {
      fields.push({ key: "return_reason", label: "退回原因", required: true });
    }

    return fields;
  };

  const handleBatchProcess = async () => {
    setError("");
    setProcessing(true);

    try {
      const formData = processForm();
      if (!formData.target_status) {
        throw new Error("请选择处理结果");
      }
      if (!formData.processing_opinion?.trim()) {
        throw new Error("请填写处理意见");
      }
      if (!formData.responsible_person?.trim()) {
        throw new Error("请填写责任人");
      }
      if (!formData.deadline) {
        throw new Error("请选择截止时间");
      }

      const items: BatchProcessItem[] = selectedBills().map((bill) => ({
        bill_id: bill.id,
        bill_no: bill.bill_no,
        target_status: formData.target_status,
        bill_version: bill.version,
        evidence: formData.evidence,
      }));

      const response = await billApi.batchProcess({
        items,
        processing_opinion: formData.processing_opinion,
        audit_remark: formData.audit_remark,
        responsible_person: formData.responsible_person,
        deadline: formData.deadline,
      });

      setResults(response.data.items || response.data.results || []);
      setShowResults(true);
    } catch (err: any) {
      setError(err.message || "批量处理失败");
    } finally {
      setProcessing(false);
    }
  };

  const handleRetryFailed = async () => {
    const failedBills = results().filter((r) => !r.success);
    if (failedBills.length === 0) return;
    const formData = processForm();

    try {
      const items: BatchProcessItem[] = failedBills.map((r) => ({
        bill_id: r.bill_id,
        bill_no: r.bill_no,
        target_status: formData.target_status,
      }));

      const response = await billApi.batchProcess({
        items,
        processing_opinion: formData.processing_opinion,
        audit_remark: formData.audit_remark,
        responsible_person: formData.responsible_person,
        deadline: formData.deadline,
      });
      const newItems = response.data.items || response.data.results || [];
      setResults((prev) => {
        const updated = [...prev];
        newItems.forEach((r: BatchProcessItemResult) => {
          const idx = updated.findIndex((p) => p.bill_id === r.bill_id);
          if (idx >= 0) {
            updated[idx] = r;
          }
        });
        return updated;
      });
    } catch (err: any) {
      alert(err.message || "重试失败");
    }
  };

  const successCount = () => results().filter((r) => r.success).length;
  const failedCount = () => results().filter((r) => !r.success).length;

  return (
    <div class="space-y-6">
      <div class="flex items-center justify-between">
        <div class="flex items-center space-x-4">
          <button
            onClick={() => navigate("/bills")}
            class="text-gray-500 hover:text-gray-700"
          >
            ← 返回列表
          </button>
          <h2 class="text-xl font-bold text-gray-800">批量处理</h2>
          <span class="text-sm text-gray-500">
            共 {selectedBills().length} 条能耗账单
          </span>
        </div>
      </div>

      <Show when={showResults()}>
        <div class="bg-white rounded-lg shadow-sm p-6">
          <div class="flex items-center justify-between mb-4">
            <h3 class="text-lg font-medium text-gray-800">批量处理结果</h3>
            <div class="flex items-center space-x-4">
              <span class="text-sm">
                <span class="text-green-600 font-medium">成功 {successCount()}</span>
                <span class="text-gray-400 mx-2">/</span>
                <span class="text-red-600 font-medium">失败 {failedCount()}</span>
              </span>
              <Show when={failedCount() > 0}>
                <button
                  onClick={handleRetryFailed}
                  class="px-3 py-1 bg-orange-600 text-white rounded text-sm hover:bg-orange-700"
                >
                  重试失败项
                </button>
              </Show>
              <button
                onClick={() => {
                  setShowResults(false);
                  navigate("/bills");
                }}
                class="px-3 py-1 bg-blue-600 text-white rounded text-sm hover:bg-blue-700"
              >
                返回列表
              </button>
            </div>
          </div>

          <div class="space-y-2">
            <For each={results()}>
              {(result) => (
                <div
                  class={`p-3 rounded-lg border ${
                    result.success
                      ? "bg-green-50 border-green-200"
                      : "bg-red-50 border-red-200"
                  }`}
                >
                  <div class="flex items-center justify-between">
                    <div class="flex items-center space-x-3">
                      <span class={result.success ? "text-green-600" : "text-red-600"}>
                        {result.success ? "✅" : "❌"}
                      </span>
                      <span class="font-medium">{result.bill_no}</span>
                      <span class="text-sm text-gray-500">
                        {result.previous_status && `${result.previous_status} → ${result.current_status}`}
                      </span>
                    </div>
                    <div class="text-sm">
                      {result.success ? (
                        <span class="text-green-600">处理成功</span>
                      ) : (
                        <span class="text-red-600">
                          失败原因：{result.reason || "未知错误"}
                          <span class="text-gray-400 ml-2">
                            (错误码: {result.error_code || "UNKNOWN"})
                          </span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </For>
          </div>
        </div>
      </Show>

      <Show when={!showResults()}>
        <div class="grid grid-cols-3 gap-6">
          <div class="col-span-2 space-y-6">
            <div class="bg-white rounded-lg shadow-sm p-6">
              <h3 class="text-lg font-medium text-gray-800 mb-4">
                已选择的能耗账单 ({selectedBills().length})
              </h3>
              <Show when={loading()}>
                <div class="p-4 text-center text-gray-500">加载中...</div>
              </Show>
              <Show when={!loading()}>
                <div class="max-h-96 overflow-y-auto space-y-2">
                  <For each={selectedBills()}>
                    {(bill) => (
                      <div class="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                        <div class="flex items-center space-x-4">
                          <span class="font-medium text-blue-600">{bill.bill_no}</span>
                          <span class="text-sm text-gray-600">{bill.enterprise_name}</span>
                          <span class="text-sm text-gray-500">{bill.building_no || "-"}</span>
                        </div>
                        <div class="flex items-center space-x-4">
                          <span class={`px-2 py-1 text-xs font-medium rounded-full ${STATUS_COLORS[bill.status]}`}>
                            {STATUS_NAMES[bill.status]}
                          </span>
                          <span class="text-sm font-medium">¥{bill.total_amount?.toFixed(2)}</span>
                        </div>
                      </div>
                    )}
                  </For>
                </div>
              </Show>
            </div>
          </div>

          <div class="space-y-6">
            <div class="bg-white rounded-lg shadow-sm p-6">
              <h3 class="text-lg font-medium text-gray-800 mb-4">批量处理设置</h3>
              <div class="space-y-4">
                <Show when={error()}>
                  <div class="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-lg text-sm">
                    {error()}
                  </div>
                </Show>

                <div>
                  <label class="block text-sm font-medium text-gray-700 mb-1">
                    处理结果 <span class="text-red-500">*</span>
                  </label>
                  <select
                    value={processForm().target_status}
                    onChange={(e) => setProcessForm((prev) => ({ ...prev, target_status: e.target.value as BillStatus }))}
                    class="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  >
                    <option value="">请选择处理结果</option>
                    {getAvailableTransitions().map((t) => (
                      <option value={t.value}>{t.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label class="block text-sm font-medium text-gray-700 mb-1">
                    处理意见 <span class="text-red-500">*</span>
                  </label>
                  <textarea
                    value={processForm().processing_opinion}
                    onInput={(e) => setProcessForm((prev) => ({ ...prev, processing_opinion: e.target.value }))}
                    placeholder="请详细描述处理意见和内容（将应用到所有选中的账单）"
                    rows={3}
                    class="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  />
                </div>

                <div class="grid grid-cols-2 gap-4">
                  <div>
                    <label class="block text-sm font-medium text-gray-700 mb-1">
                      责任人 <span class="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={processForm().responsible_person}
                      onInput={(e) => setProcessForm((prev) => ({ ...prev, responsible_person: e.target.value }))}
                      placeholder="请填写责任人姓名"
                      class="w-full px-3 py-2 border border-gray-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label class="block text-sm font-medium text-gray-700 mb-1">
                      截止时间 <span class="text-red-500">*</span>
                    </label>
                    <input
                      type="datetime-local"
                      value={processForm().deadline}
                      onInput={(e) => setProcessForm((prev) => ({ ...prev, deadline: e.target.value }))}
                      class="w-full px-3 py-2 border border-gray-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label class="block text-sm font-medium text-gray-700 mb-1">
                    审计备注
                  </label>
                  <textarea
                    value={processForm().audit_remark}
                    onInput={(e) => setProcessForm((prev) => ({ ...prev, audit_remark: e.target.value }))}
                    placeholder="审计追踪备注（选填）"
                    rows={2}
                    class="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  />
                </div>

                <Show when={evidenceFields().length > 0}>
                  <div class="border-t pt-4">
                    <h4 class="text-sm font-medium text-gray-700 mb-3">必填证据材料</h4>
                    <div class="space-y-3">
                      <For each={evidenceFields()}>
                        {(field) => (
                          <div>
                            <label class="block text-sm font-medium text-gray-700 mb-1">
                              {field.label} {field.required && <span class="text-red-500">*</span>}
                            </label>
                            <input
                              type="text"
                              value={(processForm().evidence as any)?.[field.key] || ""}
                              onInput={(e) => setProcessForm((prev) => ({
                                ...prev,
                                evidence: {
                                  ...(prev.evidence as object),
                                  [field.key]: e.target.value,
                                },
                              }))}
                              placeholder={`请填写${field.label}`}
                              class="w-full px-3 py-2 border border-gray-300 rounded-lg"
                            />
                          </div>
                        )}
                      </For>
                    </div>
                  </div>
                </Show>

                <button
                  onClick={handleBatchProcess}
                  disabled={processing() || selectedBills().length === 0}
                  class="w-full py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-400 transition-colors font-medium"
                >
                  {processing() ? "批量处理中..." : `确认批量处理 (${selectedBills().length} 条)`}
                </button>

                <div class="p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                  <p class="text-xs text-yellow-700">
                    ⚠️ 系统将逐条校验每条账单的：当前角色、当前处理人、状态、版本、必填证据。
                    不符合条件的账单会被拦截并标记失败原因，不会影响其他账单的处理。
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Show>
    </div>
  );
};

export default BatchProcessPage;
