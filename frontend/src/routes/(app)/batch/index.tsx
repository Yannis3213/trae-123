import { component$, useSignal, useTask$, $ } from "@builder.io/qwik";
import { type DocumentHead } from "@builder.io/qwik-city";
import {
  batchImport,
  getImportBatches,
  getBatchOperations,
  type InspectionOrder,
} from "~/lib/api";
import { formatDate, getStoredUser } from "~/lib/auth";

export default component$(() => {
  const user = useSignal(getStoredUser());
  const activeTab = useSignal("import");
  const importSource = useSignal("离线台账导入");
  const importText = useSignal("");
  const importResult = useSignal<{
    batch: any;
    results: any[];
    orders: InspectionOrder[];
  } | null>(null);
  const importBatches = useSignal<any[]>([]);
  const batchOperations = useSignal<any[]>([]);
  const selectedBatchNo = useSignal("");
  const loading = useSignal(false);
  const error = useSignal("");
  const successMsg = useSignal("");

  const loadBatches = $(async () => {
    try {
      const data = await getImportBatches({ limit: 50 });
      importBatches.value = data.items;
    } catch (e: any) {
      error.value = e.message;
    }
  });

  const loadOperations = $(async (batchNo?: string) => {
    try {
      const data = await getBatchOperations({ batch_no: batchNo || undefined, limit: 100 });
      batchOperations.value = data.items;
    } catch (e: any) {
      error.value = e.message;
    }
  });

  useTask$(() => {
    loadBatches();
    loadOperations();
  });

  const executeImport = $(async () => {
    if (!importText.value.trim()) {
      error.value = "请输入要导入的数据";
      return;
    }

    loading.value = true;
    error.value = "";
    successMsg.value = "";

    try {
      let data: any[];
      try {
        data = JSON.parse(importText.value);
        if (!Array.isArray(data)) {
          throw new Error("数据必须是数组格式");
        }
      } catch (e) {
        throw new Error("JSON 格式错误，请检查输入");
      }

      const result = await batchImport(data, importSource.value);
      importResult.value = result;
      successMsg.value = `导入完成：成功 ${result.batch.success_count} 条，失败 ${result.batch.fail_count} 条`;
      await loadBatches();
    } catch (e: any) {
      error.value = e.message;
    } finally {
      loading.value = false;
    }
  });

  const loadDemoData = $(() => {
    const demoData = [
      {
        equipment_name: "划船机E01",
        equipment_code: "RW-001",
        location: "一楼有氧区",
        inspection_date: new Date().toISOString(),
        inspector: "张顾问",
        material_status: "正常",
      },
      {
        equipment_name: "哑铃架F02",
        equipment_code: "DL-002",
        location: "二楼力量区",
        inspection_date: new Date().toISOString(),
        inspector: "张顾问",
        material_status: "缺料",
        anomaly_type: "配件缺失",
        anomaly_description: "5kg哑铃缺失2个",
      },
      {
        order_no: "INSP-NORMAL-001",
        equipment_name: "重复导入测试",
        equipment_code: "TEST-001",
        location: "测试区域",
        inspection_date: new Date().toISOString(),
        inspector: "张顾问",
      },
    ];
    importText.value = JSON.stringify(demoData, null, 2);
  });

  const canImport = user.value?.role === "会籍顾问" || user.value?.role === "私教主管";

  return (
    <div>
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;">
        <h2 style="font-size: 18px; font-weight: 600;">批量处理</h2>
      </div>

      {error.value && <div class="alert alert-error">{error.value}</div>}
      {successMsg.value && <div class="alert alert-success">{successMsg.value}</div>}

      <div class="tabs">
        <button
          class={`tab ${activeTab.value === "import" ? "active" : ""}`}
          onClick$={() => (activeTab.value = "import")}
        >
          📥 批量导入
        </button>
        <button
          class={`tab ${activeTab.value === "batches" ? "active" : ""}`}
          onClick$={() => {
            activeTab.value = "batches";
            loadBatches();
          }}
        >
          📦 导入批次
        </button>
        <button
          class={`tab ${activeTab.value === "operations" ? "active" : ""}`}
          onClick$={() => {
            activeTab.value = "operations";
            loadOperations(selectedBatchNo.value || undefined);
          }}
        >
          📊 操作记录
        </button>
      </div>

      {activeTab.value === "import" && (
        <div class="card">
          <h3 style="font-size: 16px; font-weight: 600; margin-bottom: 16px;">
            批量导入巡检单
          </h3>

          {!canImport && (
            <div class="alert alert-info">
              只有会籍顾问和私教主管可以执行批量导入操作
            </div>
          )}

          <div class="form-group">
            <label class="form-label">数据来源</label>
            <input
              type="text"
              class="form-input"
              placeholder="例如：离线台账导入、Excel 导入等"
              value={importSource.value}
              onInput$={(e) => (importSource.value = (e.target as HTMLInputElement).value)}
              disabled={!canImport}
            />
          </div>

          <div class="form-group">
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <label class="form-label">导入数据（JSON 数组格式）</label>
              <button
                class="btn btn-secondary"
                style="padding: 4px 12px; font-size: 12px;"
                onClick$={loadDemoData}
                disabled={!canImport}
              >
                📝 加载演示数据
              </button>
            </div>
            <textarea
              class="form-textarea"
              rows={15}
              placeholder='[
  {
    "equipment_name": "跑步机A01",
    "equipment_code": "TM-001",
    "location": "一楼有氧区",
    "inspection_date": "2024-01-15T10:00:00Z",
    "inspector": "张顾问",
    "material_status": "正常"
  }
]'
              value={importText.value}
              onInput$={(e) => (importText.value = (e.target as HTMLTextAreaElement).value)}
              disabled={!canImport}
              style={{ fontFamily: "monospace", fontSize: "13px" }}
            />
          </div>

          <div style="margin-bottom: 16px; padding: 12px; background: #f8fafc; border-radius: 8px; font-size: 13px;">
            <div style="font-weight: 500; margin-bottom: 8px;">字段说明：</div>
            <div>• equipment_name: 器械名称（必填）</div>
            <div>• equipment_code: 器械编号（必填）</div>
            <div>• location: 位置（必填）</div>
            <div>• inspection_date: 巡检日期（必填，ISO格式）</div>
            <div>• inspector: 巡检人（必填）</div>
            <div>• material_status: 材料状态（正常/缺料，默认正常）</div>
            <div>• anomaly_type: 异常类型（可选）</div>
            <div>• anomaly_description: 异常描述（可选）</div>
            <div>• order_no: 自定义单号（可选，不填则自动生成）</div>
            <div style="color: #dc2626; margin-top: 8px;">
              ⚠️ 重复单号、来源冲突的数据会被自动拒绝并记录差异
            </div>
          </div>

          <button
            class="btn btn-primary"
            onClick$={executeImport}
            disabled={!canImport || loading.value}
          >
            {loading.value ? "导入中..." : "🚀 执行导入"}
          </button>

          {importResult.value && (
            <div style="margin-top: 24px;">
              <h3 class="section-title">导入结果</h3>
              <div class="card" style="background: #f8fafc; margin-bottom: 16px;">
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 16px;">
                  <div>
                    <div style="font-size: 12px; color: #64748b;">批次号</div>
                    <div style="font-family: monospace; font-weight: 500;">
                      {importResult.value.batch.batch_no}
                    </div>
                  </div>
                  <div>
                    <div style="font-size: 12px; color: #64748b;">总计</div>
                    <div style="font-size: 20px; font-weight: 700;">
                      {importResult.value.batch.total_count}
                    </div>
                  </div>
                  <div>
                    <div style="font-size: 12px; color: #64748b;">成功</div>
                    <div style="font-size: 20px; font-weight: 700; color: #10b981;">
                      {importResult.value.batch.success_count}
                    </div>
                  </div>
                  <div>
                    <div style="font-size: 12px; color: #64748b;">失败</div>
                    <div style="font-size: 20px; font-weight: 700; color: #ef4444;">
                      {importResult.value.batch.fail_count}
                    </div>
                  </div>
                </div>
                {importResult.value.batch.difference_detail && (
                  <div style="margin-top: 12px; padding: 12px; background: #fef2f2; border-radius: 8px;">
                    <div style="font-weight: 500; color: #991b1b; margin-bottom: 4px;">
                      差异详情
                    </div>
                    <div style="font-size: 13px; color: #7f1d1d;">
                      {importResult.value.batch.difference_detail}
                    </div>
                  </div>
                )}
              </div>
              <div style="max-height: 400px; overflow-y: auto;">
                {importResult.value.results.map((r, idx) => (
                  <div
                    key={idx}
                    class={`batch-result-item ${r.success ? "success" : "fail"}`}
                  >
                    <div>
                      <span style="font-weight: 500;">
                        第{r.row}行 - {r.order_no}
                      </span>
                    </div>
                    <div style="font-size: 13px;">{r.message}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab.value === "batches" && (
        <div class="card">
          <h3 style="font-size: 16px; font-weight: 600; margin-bottom: 16px;">
            导入批次记录
          </h3>
          {importBatches.value.length === 0 ? (
            <div class="empty-state">暂无导入批次</div>
          ) : (
            <table class="table">
              <thead>
                <tr>
                  <th>批次号</th>
                  <th>来源</th>
                  <th>总计</th>
                  <th>成功</th>
                  <th>失败</th>
                  <th>导入人</th>
                  <th>导入时间</th>
                </tr>
              </thead>
              <tbody>
                {importBatches.value.map((b) => (
                  <tr key={b.id}>
                    <td style="font-family: monospace; font-size: 13px;">
                      {b.batch_no}
                    </td>
                    <td>{b.source}</td>
                    <td>{b.total_count}</td>
                    <td style="color: #10b981; font-weight: 500;">{b.success_count}</td>
                    <td style="color: #ef4444; font-weight: 500;">{b.fail_count}</td>
                    <td>{b.imported_by}</td>
                    <td>{formatDate(b.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {activeTab.value === "operations" && (
        <div class="card">
          <h3 style="font-size: 16px; font-weight: 600; margin-bottom: 16px;">
            批量操作记录
          </h3>
          <div class="form-group" style="max-width: 300px;">
            <input
              type="text"
              class="form-input"
              placeholder="筛选批次号..."
              value={selectedBatchNo.value}
              onInput$={(e) => (selectedBatchNo.value = (e.target as HTMLInputElement).value)}
              onKeyDown$={(e) => {
                if ((e as KeyboardEvent).key === "Enter") {
                  loadOperations(selectedBatchNo.value || undefined);
                }
              }}
            />
          </div>
          {batchOperations.value.length === 0 ? (
            <div class="empty-state">暂无批量操作记录</div>
          ) : (
            <table class="table">
              <thead>
                <tr>
                  <th>批次号</th>
                  <th>巡检单号</th>
                  <th>操作</th>
                  <th>结果</th>
                  <th>说明</th>
                  <th>操作人</th>
                  <th>时间</th>
                </tr>
              </thead>
              <tbody>
                {batchOperations.value.map((op) => (
                  <tr key={op.id}>
                    <td style="font-family: monospace; font-size: 12px;">
                      {op.batch_no}
                    </td>
                    <td style="font-family: monospace; font-size: 13px;">
                      {op.order_no}
                    </td>
                    <td>{op.action}</td>
                    <td>
                      <span
                        class={`status-badge ${op.success ? "material-normal" : "material-shortage"}`}
                      >
                        {op.success ? "成功" : "失败"}
                      </span>
                    </td>
                    <td style="max-width: 300px; font-size: 13px;">
                      {op.result_message}
                    </td>
                    <td>{op.operator}</td>
                    <td>{formatDate(op.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
});

export const head: DocumentHead = {
  title: "批量处理 - 社区健身房器械巡检系统",
};
