import { A, useParams } from "@solidjs/router";
import { Component, createEffect, createSignal, For, Show } from "solid-js";
import { auditApi, billApi } from "~/lib/api";
import type { AuditLog, ProcessingRecord, EnergyBill } from "~/lib/types";
import { STATUS_NAMES, OPERATION_NAMES, ROLE_NAMES, STATUS_COLORS } from "~/lib/types";
import dayjs from "dayjs";

const BillAuditPage: Component = () => {
  const params = useParams();
  const [bill, setBill] = createSignal<EnergyBill | null>(null);
  const [auditLogs, setAuditLogs] = createSignal<AuditLog[]>([]);
  const [processingRecords, setProcessingRecords] = createSignal<ProcessingRecord[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [activeTab, setActiveTab] = createSignal("audit");

  const loadData = async () => {
    setLoading(true);
    try {
      const [billRes, auditRes, recordsRes] = await Promise.all([
        billApi.getDetail(parseInt(params.id)),
        auditApi.getBillTrail(parseInt(params.id)),
        auditApi.getRecords(parseInt(params.id)),
      ]);
      setBill(billRes.data);
      setAuditLogs(auditRes.data.audit_logs || auditRes.data.items || []);
      setProcessingRecords(recordsRes.data.items || recordsRes.data || []);
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    if (params.id) {
      loadData();
    }
  }, [params.id]);

  return (
    <div class="space-y-6">
      <div class="flex items-center justify-between">
        <div class="flex items-center space-x-4">
          <A href="/bills" class="text-gray-500 hover:text-gray-700">
            ← 返回列表
          </A>
          <A href={`/bills/${params.id}`} class="text-blue-600 hover:text-blue-800">
            ← 返回详情
          </A>
          <h2 class="text-xl font-bold text-gray-800">
            审计轨迹 - {bill()?.bill_no}
          </h2>
          <span class={`px-3 py-1 text-sm font-medium rounded-full ${bill() ? STATUS_COLORS[bill()!.status] : ""}`}>
            {bill() ? STATUS_NAMES[bill()!.status] : "-"}
          </span>
        </div>
      </div>

      <Show when={loading()}>
        <div class="bg-white rounded-lg shadow-sm p-8 text-center text-gray-500">加载中...</div>
      </Show>

      <Show when={!loading() && bill()}>
        <div class="bg-white rounded-lg shadow-sm p-4">
          <div class="grid grid-cols-5 gap-4 text-sm">
            <div>
              <span class="text-gray-500">企业名称：</span>
              <span class="font-medium">{bill()?.enterprise_name}</span>
            </div>
            <div>
              <span class="text-gray-500">园区楼栋：</span>
              <span class="font-medium">{[bill()?.building_no, bill()?.floor_no, bill()?.room_no].filter(Boolean).join(' ') || '-'}</span>
            </div>
            <div>
              <span class="text-gray-500">账单金额：</span>
              <span class="font-medium">¥{bill()?.total_amount?.toFixed(2)}</span>
            </div>
            <div>
              <span class="text-gray-500">当前版本：</span>
              <span class="font-medium">v{bill()?.version}</span>
            </div>
            <div>
              <span class="text-gray-500">当前处理人：</span>
              <span class="font-medium">{bill()?.current_handler || "未分派"}</span>
            </div>
          </div>
        </div>

        <div class="bg-white rounded-lg shadow-sm">
          <div class="border-b">
            <nav class="flex space-x-8 px-6" aria-label="Tabs">
              <button
                onClick={() => setActiveTab("audit")}
                class={`py-4 px-1 border-b-2 font-medium text-sm ${
                  activeTab() === "audit"
                    ? "border-blue-500 text-blue-600"
                    : "border-transparent text-gray-500 hover:text-gray-700"
                }`}
              >
                审计日志 ({auditLogs().length})
              </button>
              <button
                onClick={() => setActiveTab("processing")}
                class={`py-4 px-1 border-b-2 font-medium text-sm ${
                  activeTab() === "processing"
                    ? "border-blue-500 text-blue-600"
                    : "border-transparent text-gray-500 hover:text-gray-700"
                }`}
              >
                处理记录 ({processingRecords().length})
              </button>
            </nav>
          </div>

          <div class="p-6">
            <Show when={activeTab() === "audit"}>
              <div class="space-y-4">
                <Show when={auditLogs().length === 0}>
                  <div class="text-center text-gray-500 py-8">暂无审计日志</div>
                </Show>
                <For each={auditLogs()}>
                  {(log) => (
                    <div class="border-l-4 border-gray-300 pl-4 pb-4 last:pb-0">
                      <div class="flex items-start justify-between">
                        <div>
                          <div class="flex items-center space-x-2">
                            <span class="font-medium">{log.operator}</span>
                            <span class="text-xs text-gray-500">
                              ({log.operator_role ? ROLE_NAMES[log.operator_role as keyof typeof ROLE_NAMES] : "-"})
                            </span>
                            <span class="px-2 py-0.5 text-xs font-medium bg-blue-100 text-blue-700 rounded-full">
                              {log.operation_type ? OPERATION_NAMES[log.operation_type as keyof typeof OPERATION_NAMES] : "-"}
                            </span>
                          </div>
                          <div class="text-sm text-gray-600 mt-1">
                            <span class={log.previous_status ? "text-gray-500" : ""}>
                              {log.previous_status ? STATUS_NAMES[log.previous_status as keyof typeof STATUS_NAMES] : "新建"}
                            </span>
                            <span class="mx-1">→</span>
                            <span class="text-blue-600 font-medium">
                              {log.current_status ? STATUS_NAMES[log.current_status as keyof typeof STATUS_NAMES] : "-"}
                            </span>
                          </div>
                          <div class="text-sm text-gray-800 mt-1">{log.change_content || "-"}</div>
                          <Show when={log.failure_reason}>
                            <div class="mt-2 p-2 bg-red-50 rounded text-sm text-red-600">
                              失败原因：{log.failure_reason}
                            </div>
                          </Show>
                          <div class="text-xs text-gray-500 mt-1">
                            版本：v{log.bill_version}
                          </div>
                        </div>
                        <div class="text-xs text-gray-500">
                          {dayjs(log.created_at).format("YYYY-MM-DD HH:mm:ss")}
                        </div>
                      </div>
                    </div>
                  )}
                </For>
              </div>
            </Show>

            <Show when={activeTab() === "processing"}>
              <div class="space-y-4">
                <Show when={processingRecords().length === 0}>
                  <div class="text-center text-gray-500 py-8">暂无处理记录</div>
                </Show>
                <For each={processingRecords()}>
                  {(record) => (
                    <div class="border-l-4 border-blue-500 pl-4 pb-4 last:pb-0">
                      <div class="flex items-start justify-between">
                        <div class="flex-1">
                          <div class="flex items-center space-x-2">
                            <span class="font-medium">{record.operator}</span>
                            <span class="text-xs text-gray-500">
                              ({record.operator_role ? ROLE_NAMES[record.operator_role as keyof typeof ROLE_NAMES] : "-"})
                            </span>
                          </div>
                          <div class="text-sm text-gray-600 mt-1">
                            <span class="text-gray-500">
                              {record.previous_status ? STATUS_NAMES[record.previous_status as keyof typeof STATUS_NAMES] : "新建"}
                            </span>
                            <span class="mx-1">→</span>
                            <span class="text-blue-600 font-medium">
                              {STATUS_NAMES[record.current_status as keyof typeof STATUS_NAMES]}
                            </span>
                          </div>
                          <div class="text-sm text-gray-800 mt-2">{record.processing_opinion}</div>
                          <div class="grid grid-cols-2 gap-2 mt-2 text-sm">
                            <div>
                              <span class="text-gray-500">责任人：</span>
                              <span>{record.responsible_person || "-"}</span>
                            </div>
                            <div>
                              <span class="text-gray-500">截止时间：</span>
                              <span>{record.deadline ? dayjs(record.deadline).format("YYYY-MM-DD HH:mm") : "-"}</span>
                            </div>
                          </div>
                          <Show when={record.audit_remark}>
                            <div class="mt-2 text-sm text-gray-500 italic">
                              审计备注：{record.audit_remark}
                            </div>
                          </Show>
                          <Show when={record.exception_reason}>
                            <div class="mt-2 p-2 bg-red-50 rounded text-sm text-red-600">
                              异常原因：{record.exception_reason}
                            </div>
                          </Show>
                          <Show when={record.evidence && Object.keys(record.evidence).length > 0}>
                            <div class="mt-2">
                              <div class="text-xs text-gray-500 mb-1">证据材料：</div>
                              <div class="bg-gray-50 rounded p-2 text-xs text-gray-600">
                                <For each={Object.entries(record.evidence)}>
                                  {([key, value]) => (
                                    <div>
                                      <span class="font-medium">{key}：</span>
                                      <span>{value as string}</span>
                                    </div>
                                  )}
                                </For>
                              </div>
                            </div>
                          </Show>
                        </div>
                        <div class="text-xs text-gray-500 ml-4">
                          {dayjs(record.created_at).format("YYYY-MM-DD HH:mm:ss")}
                        </div>
                      </div>
                    </div>
                  )}
                </For>
              </div>
            </Show>
          </div>
        </div>
      </Show>
    </div>
  );
};

export default BillAuditPage;
