import { A, useNavigate, useParams } from "@solidjs/router";
import { Component, createEffect, createSignal, For, Show } from "solid-js";
import { billApi, auditApi } from "~/lib/api";
import type { EnergyBill, BillStatus, ProcessingRecord, Attachment, ProcessingRequest } from "~/lib/types";
import { STATUS_NAMES, STATUS_COLORS, ENERGY_TYPE_NAMES, MODULE_NAMES, ROLE_NAMES } from "~/lib/types";
import { authStore } from "~/store/auth";
import dayjs from "dayjs";

const BillDetailPage: Component = () => {
  const params = useParams();
  const navigate = useNavigate();
  const { user, isParkManager, isEngineeringSupervisor, isEnterpriseCustomerService } = authStore();
  const [bill, setBill] = createSignal<EnergyBill | null>(null);
  const [records, setRecords] = createSignal<ProcessingRecord[]>([]);
  const [attachments, setAttachments] = createSignal<Attachment[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [submitting, setSubmitting] = createSignal(false);
  const [showProcessModal, setShowProcessModal] = createSignal(false);
  const [processForm, setProcessForm] = createSignal<ProcessingRequest>({
    target_status: "" as BillStatus,
    processing_opinion: "",
    responsible_person: "",
    deadline: "",
    audit_remark: "",
    evidence: {} as any,
  });
  const [error, setError] = createSignal("");

  const loadData = async () => {
    setLoading(true);
    try {
      const [billRes, recordsRes, auditRes] = await Promise.all([
        billApi.getDetail(parseInt(params.id)),
        auditApi.getRecords(parseInt(params.id)),
        auditApi.getBillTrail(parseInt(params.id)),
      ]);
      setBill(billRes.data);
      setRecords(recordsRes.data);
      setAttachments(billRes.data.attachments || []);
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    if (params.id) {
      loadData();
    }
  }, [params.id]);

  const getAvailableTransitions = (): { value: BillStatus; label: string }[] => {
    if (!bill() || !user()) return [];
    const currentStatus = bill()!.status;
    const role = user()!.role;

    const transitions: { value: BillStatus; label: string }[] = [];

    if (isEnterpriseCustomerService()) {
      if (currentStatus === "pending_assign") {
        transitions.push({ value: "assigned", label: "分派给自己处理" });
        transitions.push({ value: "in_process", label: "开始处理" });
      }
      if (["assigned", "in_process", "returned"].includes(currentStatus)) {
        transitions.push({ value: "transferred", label: "转办给工程主管" });
        transitions.push({ value: "materials_missing", label: "标记缺材料" });
        transitions.push({ value: "returned", label: "退回补正" });
      }
    }

    if (isEngineeringSupervisor()) {
      if (["transferred", "materials_missing", "in_process"].includes(currentStatus)) {
        transitions.push({ value: "in_process", label: "继续处理" });
        transitions.push({ value: "reviewed", label: "处理完成提交复核" });
        transitions.push({ value: "materials_missing", label: "标记缺材料" });
        transitions.push({ value: "returned", label: "退回补正" });
      }
    }

    if (isParkManager()) {
      if (currentStatus === "reviewed") {
        transitions.push({ value: "paid", label: "确认缴费核销" });
        transitions.push({ value: "returned", label: "退回补正" });
      }
      if (currentStatus === "paid") {
        transitions.push({ value: "visited", label: "完成回访归档" });
        transitions.push({ value: "returned", label: "退回补正" });
      }
      if (currentStatus === "returned") {
        transitions.push({ value: "in_process", label: "重新发起处理" });
      }
    }

    return transitions;
  };

  const handleProcess = async () => {
    if (!bill()) return;
    setError("");
    setSubmitting(true);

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

      await billApi.process({
        ...formData,
        bill_id: Number(params.id),
        bill_version: bill()!.version,
      });

      setShowProcessModal(false);
      await loadData();
    } catch (err: any) {
      setError(err.message || "处理失败");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetry = async (recordId: string) => {
    if (!confirm("确定要重试此处理操作吗？")) return;
    try {
      await billApi.retry({ bill_ids: [Number(params.id)] });
      await loadData();
    } catch (err: any) {
      alert(err.message || "重试失败");
    }
  };

  const canProcess = () => {
    if (!bill() || !user()) return false;
    const b = bill()!;
    const u = user()!;

    if (["paid", "visited", "overdue"].includes(b.status)) {
      return isParkManager() && b.status !== "visited";
    }

    if (b.current_handler && b.current_handler !== u.username) {
      return false;
    }

    if (isEnterpriseCustomerService()) {
      return ["pending_assign", "assigned", "in_process", "returned"].includes(b.status);
    }
    if (isEngineeringSupervisor()) {
      return ["transferred", "materials_missing", "in_process"].includes(b.status);
    }
    if (isParkManager()) {
      return ["reviewed", "paid", "returned"].includes(b.status);
    }

    return false;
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

  return (
    <div class="space-y-6">
      <div class="flex items-center justify-between">
        <div class="flex items-center space-x-4">
          <A href="/bills" class="text-gray-500 hover:text-gray-700">
            ← 返回列表
          </A>
          <h2 class="text-xl font-bold text-gray-800">
            能耗账单详情 - {bill()?.bill_no}
          </h2>
          <span class={`px-3 py-1 text-sm font-medium rounded-full ${bill() ? STATUS_COLORS[bill()!.status] : ""}`}>
            {bill() ? STATUS_NAMES[bill()!.status] : "-"}
          </span>
          <Show when={bill()?.is_overdue}>
            <span class="px-2 py-1 bg-red-100 text-red-600 text-xs font-medium rounded-full">
              已逾期
            </span>
          </Show>
        </div>
        <div class="flex items-center space-x-3">
          <A
            href={`/bills/${params.id}/audit`}
            class="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors text-sm"
          >
            查看审计轨迹
          </A>
          <Show when={canProcess()}>
            <button
              onClick={() => setShowProcessModal(true)}
              class="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm"
            >
              办理操作
            </button>
          </Show>
        </div>
      </div>

      <Show when={loading()}>
        <div class="bg-white rounded-lg shadow-sm p-8 text-center text-gray-500">加载中...</div>
      </Show>

      <Show when={!loading() && bill()}>
        {(bill) => (
          <div class="grid grid-cols-3 gap-6">
            <div class="col-span-2 space-y-6">
              <div class="bg-white rounded-lg shadow-sm p-6">
                <h3 class="text-lg font-medium text-gray-800 mb-4">基本信息</h3>
                <div class="grid grid-cols-3 gap-4">
                  <div>
                    <div class="text-sm text-gray-500">账单编号</div>
                    <div class="font-medium">{bill().bill_no}</div>
                  </div>
                  <div>
                    <div class="text-sm text-gray-500">账单月份</div>
                    <div class="font-medium">{bill().billing_period}</div>
                  </div>
                  <div>
                    <div class="text-sm text-gray-500">能耗类型</div>
                    <div class="font-medium">{ENERGY_TYPE_NAMES[bill().energy_type]}</div>
                  </div>
                  <div>
                    <div class="text-sm text-gray-500">企业名称</div>
                    <div class="font-medium">{bill().enterprise_name}</div>
                  </div>
                  <div>
                    <div class="text-sm text-gray-500">园区楼栋</div>
                    <div class="font-medium">{[bill().building_no, bill().floor_no, bill().room_no].filter(Boolean).join(' ') || '-'}</div>
                  </div>
                  <div>
                    <div class="text-sm text-gray-500">房间号</div>
                    <div class="font-medium">{bill().room_no || "-"}</div>
                  </div>
                  <div>
                    <div class="text-sm text-gray-500">当前处理人</div>
                    <div class="font-medium">{bill().current_handler || "未分派"}</div>
                  </div>
                  <div>
                    <div class="text-sm text-gray-500">当前模块</div>
                    <div class="font-medium">{MODULE_NAMES[bill().current_module]}</div>
                  </div>
                  <div>
                    <div class="text-sm text-gray-500">版本号</div>
                    <div class="font-medium">v{bill().version}</div>
                  </div>
                </div>
              </div>

              <div class="bg-white rounded-lg shadow-sm p-6">
                <h3 class="text-lg font-medium text-gray-800 mb-4">能耗抄表信息</h3>
                <div class="grid grid-cols-4 gap-4">
                  <div>
                    <div class="text-sm text-gray-500">上期读数</div>
                    <div class="font-medium">{bill().last_reading?.toFixed(2)}</div>
                  </div>
                  <div>
                    <div class="text-sm text-gray-500">本期读数</div>
                    <div class="font-medium">{bill().current_reading?.toFixed(2)}</div>
                  </div>
                  <div>
                    <div class="text-sm text-gray-500">实际用量</div>
                    <div class="font-medium">{bill().consumption?.toFixed(2)}</div>
                  </div>
                  <div>
                    <div class="text-sm text-gray-500">计量单位</div>
                    <div class="font-medium">
                      {bill().energy_type === "electricity" ? "kWh" : bill().energy_type === "water" ? "m³" : bill().energy_type === "gas" ? "m³" : "GJ"}
                    </div>
                  </div>
                </div>
              </div>

              <div class="bg-white rounded-lg shadow-sm p-6">
                <h3 class="text-lg font-medium text-gray-800 mb-4">账单费用信息</h3>
                <div class="grid grid-cols-4 gap-4">
                  <div>
                    <div class="text-sm text-gray-500">单价</div>
                    <div class="font-medium">¥{bill().unit_price?.toFixed(2)}</div>
                  </div>
                  <div>
                    <div class="text-sm text-gray-500">用量金额</div>
                    <div class="font-medium">¥{bill().total_amount?.toFixed(2)}</div>
                  </div>
                  <div>
                    <div class="text-sm text-gray-500">违约金</div>
                    <div class="font-medium">¥{bill().penalty_amount?.toFixed(2) || "0.00"}</div>
                  </div>
                  <div>
                    <div class="text-sm text-gray-500">账单总金额</div>
                    <div class="font-bold text-lg text-red-600">¥{((bill().total_amount || 0) + (bill().penalty_amount || 0)).toFixed(2)}</div>
                  </div>
                </div>
              </div>

              <div class="bg-white rounded-lg shadow-sm p-6">
                <h3 class="text-lg font-medium text-gray-800 mb-4">导入信息</h3>
                <div class="grid grid-cols-3 gap-4">
                  <div>
                    <div class="text-sm text-gray-500">导入批次号</div>
                    <div class="font-medium">{bill().batch_no || "-"}</div>
                  </div>
                  <div>
                    <div class="text-sm text-gray-500">数据来源</div>
                    <div class="font-medium">{bill().import_source || "-"}</div>
                  </div>
                  <div>
                    <div class="text-sm text-gray-500">导入时间</div>
                    <div class="font-medium">
                      {bill().created_at ? dayjs(bill().created_at).format("YYYY-MM-DD HH:mm") : "-"}
                    </div>
                  </div>
                </div>
                <Show when={bill().has_conflict}>
                  <div class="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg">
                    <div class="text-sm font-medium text-red-700">⚠️ 存在线上线下冲突</div>
                    <div class="text-sm text-red-600 mt-1">{bill().conflict_note}</div>
                  </div>
                </Show>
              </div>

              <div class="bg-white rounded-lg shadow-sm p-6">
                <h3 class="text-lg font-medium text-gray-800 mb-4">异常信息</h3>
                <div class="grid grid-cols-3 gap-4">
                  <div>
                    <div class="text-sm text-gray-500">是否逾期</div>
                    <div class={`font-medium ${bill().is_overdue ? "text-red-600" : "text-green-600"}`}>
                      {bill().is_overdue ? "是" : "否"}
                    </div>
                  </div>
                  <div>
                    <div class="text-sm text-gray-500">截止时间</div>
                    <div class="font-medium">
                      {bill().due_date ? dayjs(bill().due_date).format("YYYY-MM-DD HH:mm") : "-"}
                    </div>
                  </div>
                  <div>
                    <div class="text-sm text-gray-500">异常原因</div>
                    <div class="font-medium text-red-600">{bill().exception_reason || "-"}</div>
                  </div>
                </div>
              </div>

              <Show when={attachments().length > 0}>
                <div class="bg-white rounded-lg shadow-sm p-6">
                  <h3 class="text-lg font-medium text-gray-800 mb-4">附件材料</h3>
                  <div class="grid grid-cols-3 gap-4">
                    <For each={attachments()}>
                      {(att) => (
                        <div class="border rounded-lg p-3">
                          <div class="font-medium text-sm truncate">{att.file_name}</div>
                          <div class="text-xs text-gray-500">
                            {att.file_type} · {(att.file_size / 1024).toFixed(1)} KB
                          </div>
                        </div>
                      )}
                    </For>
                  </div>
                </div>
              </Show>
            </div>

            <div class="space-y-6">
              <div class="bg-white rounded-lg shadow-sm p-6">
                <h3 class="text-lg font-medium text-gray-800 mb-4">处理记录</h3>
                <div class="space-y-4">
                  <For each={records()}>
                    {(record) => (
                      <div class="border-l-4 border-blue-500 pl-4 pb-4 last:pb-0">
                        <div class="flex items-center justify-between mb-1">
                          <span class="font-medium text-sm">{record.operator}</span>
                          <span class="text-xs text-gray-500">
                            {dayjs(record.created_at).format("MM-DD HH:mm")}
                          </span>
                        </div>
                        <div class="text-sm text-gray-600 mb-1">
                          {record.previous_status ? STATUS_NAMES[record.previous_status as BillStatus] : "新建"} → {STATUS_NAMES[record.current_status as BillStatus]}
                        </div>
                        <div class="text-sm text-gray-800 mb-1">{record.processing_opinion}</div>
                        <div class="text-xs text-gray-500">
                          责任人：{record.responsible_person || "-"}
                        </div>
                        <Show when={record.exception_reason}>
                          <div class="mt-2 p-2 bg-red-50 rounded text-xs text-red-600">
                            异常原因：{record.exception_reason}
                            <button
                              onClick={() => handleRetry(String(record.id))}
                              class="ml-2 text-blue-600 hover:underline"
                            >
                              重试
                            </button>
                          </div>
                        </Show>
                        <Show when={record.audit_remark}>
                          <div class="mt-1 text-xs text-gray-500 italic">
                            审计备注：{record.audit_remark}
                          </div>
                        </Show>
                      </div>
                    )}
                  </For>
                </div>
              </div>
            </div>
          </div>
        )}
      </Show>

      <Show when={showProcessModal()}>
        <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div class="bg-white rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div class="p-6 border-b">
              <h3 class="text-lg font-medium text-gray-800">办理操作</h3>
            </div>
            <div class="p-6 space-y-4">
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
                  placeholder="请详细描述处理意见和内容"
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
            </div>
            <div class="p-6 border-t flex justify-end space-x-3">
              <button
                onClick={() => setShowProcessModal(false)}
                class="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleProcess}
                disabled={submitting()}
                class="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-400 transition-colors"
              >
                {submitting() ? "提交中..." : "确认提交"}
              </button>
            </div>
          </div>
        </div>
      </Show>
    </div>
  );
};

export default BillDetailPage;
