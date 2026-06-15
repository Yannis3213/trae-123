import { Component, createEffect, createSignal, For, Show } from "solid-js";
import { importApi } from "~/lib/api";
import type { ImportBatch, OfflineLedger } from "~/lib/types";
import { STATUS_NAMES, STATUS_COLORS } from "~/lib/types";
import { authStore } from "~/store/auth";
import dayjs from "dayjs";

const ImportPage: Component = () => {
  const { user } = authStore();
  const [file, setFile] = createSignal<File | null>(null);
  const [uploading, setUploading] = createSignal(false);
  const [uploadResult, setUploadResult] = createSignal<any>(null);
  const [batches, setBatches] = createSignal<ImportBatch[]>([]);
  const [ledgers, setLedgers] = createSignal<OfflineLedger[]>([]);
  const [loading, setLoading] = createSignal(false);
  const [activeTab, setActiveTab] = createSignal("import");
  const [selectedBatch, setSelectedBatch] = createSignal<string | null>(null);

  const loadBatches = async () => {
    setLoading(true);
    try {
      const response = await importApi.getBatches();
      setBatches(response.data.items || response.data || []);
    } finally {
      setLoading(false);
    }
  };

  const loadLedgers = async (batchNo: string) => {
    setLoading(true);
    try {
      const response = await importApi.getLedgers({ batch_no: batchNo });
      setLedgers(response.data.items || response.data || []);
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    if (activeTab() === "batches") {
      loadBatches();
    }
  }, [activeTab]);

  const handleFileChange = (e: Event) => {
    const target = e.target as HTMLInputElement;
    if (target.files && target.files.length > 0) {
      setFile(target.files[0]);
    }
  };

  const handleUpload = async () => {
    if (!file()) return;
    setUploading(true);
    try {
      const response = await importApi.upload(file()!, "offline_import");
      setUploadResult(response.data);
    } catch (err: any) {
      alert(err.message || "导入失败");
    } finally {
      setUploading(false);
    }
  };

  const downloadTemplate = () => {
    const link = document.createElement("a");
    link.href = "data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,";
    link.download = "能耗账单导入模板.xlsx";
    alert("请使用标准Excel模板，包含字段：账单编号、企业名称、园区楼栋、房间号、能耗类型、账单月份、上期读数、本期读数、用量、单价、金额");
  };

  return (
    <div class="space-y-6">
      <div class="flex items-center justify-between">
        <h2 class="text-xl font-bold text-gray-800">导入校验</h2>
        <div class="text-sm text-gray-500">
          支持批量导入能耗账单，自动检测重复、冲突和数据差异
        </div>
      </div>

      <div class="bg-white rounded-lg shadow-sm">
        <div class="border-b">
          <nav class="flex space-x-8 px-6" aria-label="Tabs">
            <button
              onClick={() => setActiveTab("import")}
              class={`py-4 px-1 border-b-2 font-medium text-sm ${
                activeTab() === "import"
                  ? "border-blue-500 text-blue-600"
                  : "border-transparent text-gray-500 hover:text-gray-700"
              }`}
            >
              批量导入
            </button>
            <button
              onClick={() => setActiveTab("batches")}
              class={`py-4 px-1 border-b-2 font-medium text-sm ${
                activeTab() === "batches"
                  ? "border-blue-500 text-blue-600"
                  : "border-transparent text-gray-500 hover:text-gray-700"
              }`}
            >
              导入批次
            </button>
            <button
              onClick={() => setActiveTab("ledgers")}
              class={`py-4 px-1 border-b-2 font-medium text-sm ${
                activeTab() === "ledgers"
                  ? "border-blue-500 text-blue-600"
                  : "border-transparent text-gray-500 hover:text-gray-700"
              }`}
            >
              离线台账
            </button>
          </nav>
        </div>

        <div class="p-6">
          <Show when={activeTab() === "import"}>
            <div class="grid grid-cols-2 gap-8">
              <div class="space-y-6">
                <div class="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center">
                  <div class="text-4xl mb-4">📥</div>
                  <div class="mb-4">
                    <label class="block text-sm font-medium text-gray-700 mb-2">
                      选择Excel文件
                    </label>
                    <input
                      type="file"
                      accept=".xlsx,.xls"
                      onChange={handleFileChange}
                      class="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                    />
                    <Show when={file()}>
                      <p class="mt-2 text-sm text-gray-600">
                        已选择：{file()?.name} ({((file()?.size || 0) / 1024).toFixed(1)} KB)
                      </p>
                    </Show>
                  </div>
                  <div class="flex justify-center space-x-3">
                    <button
                      onClick={downloadTemplate}
                      class="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors text-sm"
                    >
                      下载模板
                    </button>
                    <button
                      onClick={handleUpload}
                      disabled={!file() || uploading()}
                      class="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-400 transition-colors text-sm"
                    >
                      {uploading() ? "导入中..." : "开始导入"}
                    </button>
                  </div>
                </div>

                <div class="bg-blue-50 border border-blue-200 rounded-lg p-4">
                  <h4 class="text-sm font-medium text-blue-800 mb-2">导入规则</h4>
                  <ul class="text-sm text-blue-700 space-y-1">
                    <li>• 重复回填：同一账单编号重复导入将被拦截</li>
                    <li>• 线上线下冲突：读数、金额不一致将标记冲突</li>
                    <li>• 覆盖请求：不允许覆盖已存在的账单数据</li>
                    <li>• 差异追踪：所有导入数据保留离线台账记录</li>
                  </ul>
                </div>
              </div>

              <div>
                <Show when={uploadResult()}>
                  <div class="space-y-4">
                    <h3 class="text-lg font-medium text-gray-800">导入结果</h3>
                    <div class="grid grid-cols-4 gap-4">
                      <div class="bg-white border rounded-lg p-4 text-center">
                        <div class="text-sm text-gray-500">总记录数</div>
                        <div class="text-2xl font-bold text-gray-800">{uploadResult()?.total_count}</div>
                      </div>
                      <div class="bg-green-50 border border-green-200 rounded-lg p-4 text-center">
                        <div class="text-sm text-gray-500">成功导入</div>
                        <div class="text-2xl font-bold text-green-600">{uploadResult()?.success_count}</div>
                      </div>
                      <div class="bg-red-50 border border-red-200 rounded-lg p-4 text-center">
                        <div class="text-sm text-gray-500">失败</div>
                        <div class="text-2xl font-bold text-red-600">{uploadResult()?.failed_count}</div>
                      </div>
                      <div class="bg-yellow-50 border border-yellow-200 rounded-lg p-4 text-center">
                        <div class="text-sm text-gray-500">存在冲突</div>
                        <div class="text-2xl font-bold text-yellow-600">{uploadResult()?.conflict_count}</div>
                      </div>
                    </div>

                    <div class="bg-white border rounded-lg p-4">
                      <h4 class="text-sm font-medium text-gray-700 mb-3">批次信息</h4>
                      <div class="grid grid-cols-2 gap-4 text-sm">
                        <div>
                          <span class="text-gray-500">批次号：</span>
                          <span class="font-medium">{uploadResult()?.batch_no}</span>
                        </div>
                        <div>
                          <span class="text-gray-500">导入时间：</span>
                          <span class="font-medium">{dayjs(uploadResult()?.import_time || uploadResult()?.created_at).format("YYYY-MM-DD HH:mm:ss")}</span>
                        </div>
                        <div>
                          <span class="text-gray-500">导入人：</span>
                          <span class="font-medium">{user()?.full_name}</span>
                        </div>
                        <div>
                          <span class="text-gray-500">数据来源：</span>
                          <span class="font-medium">{uploadResult()?.import_source || "Excel批量导入"}</span>
                        </div>
                      </div>
                    </div>

                    <Show when={uploadResult()?.details?.length > 0}>
                      <div class="bg-white border rounded-lg p-4 max-h-96 overflow-y-auto">
                        <h4 class="text-sm font-medium text-gray-700 mb-3">详细记录</h4>
                        <div class="space-y-2">
                          <For each={uploadResult()?.details}>
                            {(detail: any) => (
                              <div
                                class={`p-3 rounded-lg border ${
                                  detail.success
                                    ? "bg-green-50 border-green-200"
                                    : detail.conflict
                                    ? "bg-yellow-50 border-yellow-200"
                                    : "bg-red-50 border-red-200"
                                }`}
                              >
                                <div class="flex items-center justify-between">
                                  <div class="flex items-center space-x-3">
                                    <span>
                                      {detail.success ? "✅" : detail.conflict ? "⚠️" : "❌"}
                                    </span>
                                    <span class="font-medium">{detail.bill_no}</span>
                                    <span class="text-sm text-gray-600">{detail.enterprise_name}</span>
                                  </div>
                                  <span class="text-sm">
                                    {detail.success
                                      ? "导入成功"
                                      : detail.has_diff
                                      ? `冲突：${detail.diff_value || detail.diff_field || "数据差异"}`
                                      : `失败：${detail.reason || detail.error || "未知错误"}`}
                                  </span>
                                </div>
                              </div>
                            )}
                          </For>
                        </div>
                      </div>
                    </Show>
                  </div>
                </Show>
              </div>
            </div>
          </Show>

          <Show when={activeTab() === "batches"}>
            <div class="space-y-4">
              <Show when={loading()}>
                <div class="p-8 text-center text-gray-500">加载中...</div>
              </Show>
              <Show when={!loading()}>
                <table class="w-full">
                  <thead class="bg-gray-50">
                    <tr>
                      <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">批次号</th>
                      <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">数据来源</th>
                      <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">总记录数</th>
                      <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">成功</th>
                      <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">失败</th>
                      <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">冲突</th>
                      <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">导入人</th>
                      <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">导入时间</th>
                      <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">操作</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-gray-200">
                    <For each={batches()}>
                      {(batch) => (
                        <tr class="hover:bg-gray-50">
                          <td class="px-4 py-3 text-sm font-medium text-blue-600">{batch.batch_no}</td>
                          <td class="px-4 py-3 text-sm text-gray-500">{batch.import_source || "-"}</td>
                          <td class="px-4 py-3 text-sm text-gray-900">{batch.total_count}</td>
                          <td class="px-4 py-3 text-sm text-green-600">{batch.success_count}</td>
                          <td class="px-4 py-3 text-sm text-red-600">{batch.failed_count}</td>
                          <td class="px-4 py-3 text-sm text-yellow-600">{batch.conflict_count}</td>
                          <td class="px-4 py-3 text-sm text-gray-500">{batch.importer || "-"}</td>
                          <td class="px-4 py-3 text-sm text-gray-500">
                            {dayjs(batch.import_time).format("YYYY-MM-DD HH:mm")}
                          </td>
                          <td class="px-4 py-3 text-sm">
                            <button
                              onClick={() => {
                                setSelectedBatch(batch.batch_no);
                                loadLedgers(batch.batch_no);
                                setActiveTab("ledgers");
                              }}
                              class="text-blue-600 hover:text-blue-800"
                            >
                              查看台账
                            </button>
                          </td>
                        </tr>
                      )}
                    </For>
                  </tbody>
                </table>
                <Show when={batches().length === 0}>
                  <div class="p-8 text-center text-gray-500">暂无导入批次</div>
                </Show>
              </Show>
            </div>
          </Show>

          <Show when={activeTab() === "ledgers"}>
            <div class="space-y-4">
              <div class="flex items-center justify-between">
                <div class="text-sm text-gray-500">
                  {selectedBatch() ? `批次号：${selectedBatch()}` : "全部离线台账记录"}
                </div>
                <button
                  onClick={() => {
                    setSelectedBatch(null);
                    loadLedgers("");
                  }}
                  class="text-sm text-blue-600 hover:text-blue-800"
                >
                  显示全部
                </button>
              </div>
              <Show when={loading()}>
                <div class="p-8 text-center text-gray-500">加载中...</div>
              </Show>
              <Show when={!loading()}>
                <table class="w-full">
                  <thead class="bg-gray-50">
                    <tr>
                      <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">账单编号</th>
                      <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">批次号</th>
                      <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">数据来源</th>
                      <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">企业名称</th>
                      <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">金额</th>
                      <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">是否冲突</th>
                      <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">差异说明</th>
                      <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">导入时间</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-gray-200">
                    <For each={ledgers()}>
                      {(ledger) => (
                        <tr class="hover:bg-gray-50">
                          <td class="px-4 py-3 text-sm font-medium text-blue-600">{ledger.bill_no}</td>
                          <td class="px-4 py-3 text-sm text-gray-500">{ledger.batch_no || "-"}</td>
                          <td class="px-4 py-3 text-sm text-gray-500">{ledger.source_type || "-"}</td>
                          <td class="px-4 py-3 text-sm text-gray-900">{ledger.enterprise_name}</td>
                          <td class="px-4 py-3 text-sm font-medium">¥{ledger.total_amount?.toFixed(2)}</td>
                          <td class="px-4 py-3">
                            <span
                              class={`px-2 py-1 text-xs font-medium rounded-full ${
                                ledger.has_diff
                                  ? "bg-yellow-100 text-yellow-700"
                                  : "bg-green-100 text-green-700"
                              }`}
                            >
                              {ledger.has_diff ? "是" : "否"}
                            </span>
                          </td>
                          <td class="px-4 py-3 text-sm text-red-600">{ledger.diff_value || "-"}</td>
                          <td class="px-4 py-3 text-sm text-gray-500">
                            {dayjs(ledger.imported_at).format("YYYY-MM-DD HH:mm")}
                          </td>
                        </tr>
                      )}
                    </For>
                  </tbody>
                </table>
                <Show when={ledgers().length === 0}>
                  <div class="p-8 text-center text-gray-500">暂无离线台账记录</div>
                </Show>
              </Show>
            </div>
          </Show>
        </div>
      </div>
    </div>
  );
};

export default ImportPage;
