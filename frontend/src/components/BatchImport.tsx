import { createSignal, createSignal as useSignal, For } from "solid-js";
import type { BatchImportResult, Bill } from "~/lib/types";
import { api } from "~/lib/api";

interface PreviewData {
  headers: string[];
  rows: Record<string, unknown>[];
}

const FIELD_MAPPINGS: Record<string, string> = {
  "账单编号": "bill_no",
  "bill_no": "bill_no",
  "billNo": "bill_no",
  "客户名称": "client_name",
  "client_name": "client_name",
  "clientName": "client_name",
  "案件编号": "case_no",
  "case_no": "case_no",
  "caseNo": "case_no",
  "承办律师": "lawyer_name",
  "律师": "lawyer_name",
  "lawyer_name": "lawyer_name",
  "lawyerName": "lawyer_name",
  "金额": "amount",
  "账单金额": "amount",
  "amount": "amount",
  "账单日期": "bill_date",
  "bill_date": "bill_date",
  "billDate": "bill_date",
  "到期日期": "due_date",
  "due_date": "due_date",
  "dueDate": "due_date",
  "数据来源": "source",
  "来源": "source",
  "source": "source",
};

export function BatchImport() {
  const [file, setFile] = useSignal<File | null>(null);
  const [preview, setPreview] = useSignal<PreviewData | null>(null);
  const [result, setResult] = useSignal<BatchImportResult | null>(null);
  const [loading, setLoading] = useSignal(false);
  const [dragOver, setDragOver] = useSignal(false);
  const [error, setError] = useSignal("");
  const [batchNo, setBatchNo] = useSignal("");

  const parseCSV = (text: string): PreviewData => {
    const lines = text.trim().split("\n");
    const headers = lines[0].split(",").map((h) => h.trim());
    const rows = lines.slice(1).map((line) => {
      const values = line.split(",").map((v) => v.trim());
      const obj: Record<string, unknown> = {};
      headers.forEach((header, i) => {
        obj[header] = values[i] || "";
      });
      return obj;
    });
    return { headers, rows };
  };

  const parseJSON = (text: string): PreviewData => {
    const data = JSON.parse(text);
    if (!Array.isArray(data)) {
      throw new Error("JSON data must be an array");
    }
    const headers = data.length > 0 ? Object.keys(data[0]) : [];
    return { headers, rows: data };
  };

  const mapRowToBill = (row: Record<string, unknown>): Partial<Bill> => {
    const bill: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(row)) {
      const mappedKey = FIELD_MAPPINGS[key] || key;
      if (mappedKey === "amount") {
        const num = Number(value);
        bill[mappedKey] = isNaN(num) ? 0 : num;
      } else {
        bill[mappedKey] = value;
      }
    }
    if (!bill.source) {
      bill.source = "batch_import";
    }
    return bill as Partial<Bill>;
  };

  const handleFileSelect = async (selectedFile: File) => {
    setFile(selectedFile);
    setResult(null);
    setError("");

    try {
      const text = await selectedFile.text();
      let previewData: PreviewData;

      if (selectedFile.name.endsWith(".csv")) {
        previewData = parseCSV(text);
      } else if (selectedFile.name.endsWith(".json")) {
        previewData = parseJSON(text);
      } else {
        throw new Error("不支持的文件格式，请上传 CSV 或 JSON 文件");
      }

      setPreview(previewData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "文件解析失败");
      setPreview(null);
    }
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const files = e.dataTransfer?.files;
    if (files && files[0]) {
      handleFileSelect(files[0]);
    }
  };

  const handleImport = async () => {
    if (!preview() || !preview()!.rows.length) return;

    setLoading(true);
    setError("");

    try {
      const bills = preview()!.rows.map((row) => mapRowToBill(row));
      const importResult = await api.bills.batchImport(bills, batchNo() || undefined);
      setResult(importResult.result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "导入失败");
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setFile(null);
    setPreview(null);
    setResult(null);
    setError("");
    setBatchNo("");
  };

  return (
    <div>
      {error() && <div class="alert alert-error">{error()}</div>}

      {!result() && (
        <div class="card">
          <h3 class="detail-section-title">上传文件</h3>
          <div
            class={`upload-area ${dragOver() ? "dragover" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            onClick={() => document.getElementById("fileInput")?.click()}
          >
            <input
              id="fileInput"
              type="file"
              accept=".csv,.json"
              style="display: none;"
              onChange={(e) => {
                const files = e.currentTarget.files;
                if (files && files[0]) {
                  handleFileSelect(files[0]);
                }
              }}
            />
            <div class="upload-icon">📁</div>
            <div class="upload-text">
              {file() ? `已选择: ${file()?.name}` : "点击或拖拽文件到此处上传"}
            </div>
            <div class="upload-hint">支持 CSV、JSON 格式文件</div>
          </div>

          {preview() && (
            <div style="margin-top: 24px;">
              <div class="form-group">
                <label class="form-label">批次编号（可选，留空自动生成）</label>
                <input
                  type="text"
                  class="form-input"
                  placeholder="例如：BATCH-2024-001"
                  value={batchNo()}
                  onInput={(e) => setBatchNo(e.currentTarget.value)}
                />
              </div>
            </div>
          )}

          {preview() && (
            <div style="margin-top: 24px;">
              <h4 style="margin-bottom: 16px; font-size: 16px;">数据预览</h4>
              <div class="alert alert-info">
                共 {preview()?.rows.length} 条数据待导入
              </div>
              <div class="preview-table">
                <table class="table">
                  <thead>
                    <tr>
                      <For each={preview()?.headers || []}>
                        {(header) => <th>{header}</th>}
                      </For>
                    </tr>
                  </thead>
                  <tbody>
                    <For each={(preview()?.rows || []).slice(0, 10)}>
                      {(row) => (
                        <tr>
                          <For each={preview()?.headers || []}>
                            {(header) => <td>{String(row[header] || "")}</td>}
                          </For>
                        </tr>
                      )}
                    </For>
                  </tbody>
                </table>
              </div>
              {(preview()?.rows.length || 0) > 10 && (
                <div style="text-align: center; color: #909399; margin-top: 12px; font-size: 13px;">
                  ... 还有 {(preview()?.rows.length || 0) - 10} 条数据未显示
                </div>
              )}
            </div>
          )}

          {preview() && (
            <div style="display: flex; gap: 12px; justify-content: flex-end; margin-top: 24px;">
              <button class="btn btn-outline" onClick={resetForm}>
                重新选择
              </button>
              <button class="btn btn-primary" onClick={handleImport} disabled={loading()}>
                {loading() ? "导入中..." : "开始导入"}
              </button>
            </div>
          )}
        </div>
      )}

      {result() && (
        <div class="card">
          <h3 class="detail-section-title">导入结果</h3>
          {result()?.batch_no && (
            <div class="alert alert-info" style="margin-bottom: 16px;">
              批次编号: {result()?.batch_no}
            </div>
          )}
          <div class="result-summary">
            <div class="result-item">
              <div class="result-number total">{result()?.total}</div>
              <div class="result-label">总记录数</div>
            </div>
            <div class="result-item">
              <div class="result-number success">{result()?.success_count}</div>
              <div class="result-label">成功</div>
            </div>
            <div class="result-item">
              <div class="result-number failed">{result()?.failed_count}</div>
              <div class="result-label">失败</div>
            </div>
            <div class="result-item">
              <div class="result-number duplicate">{result()?.duplicate_count}</div>
              <div class="result-label">重复</div>
            </div>
          </div>

          {result()?.success_items && result()!.success_items.length > 0 && (
            <div style="margin-top: 24px;">
              <h4 style="margin-bottom: 16px; font-size: 16px; color: #67c23a;">成功导入</h4>
              <div class="preview-table">
                <table class="table">
                  <thead>
                    <tr>
                      <th>账单编号</th>
                      <th>客户名称</th>
                      <th>案件编号</th>
                      <th>金额</th>
                    </tr>
                  </thead>
                  <tbody>
                    <For each={result()?.success_items}>
                      {(bill: Bill) => (
                        <tr class="row-success">
                          <td>{bill.bill_no}</td>
                          <td>{bill.client_name}</td>
                          <td>{bill.case_no}</td>
                          <td>¥{bill.amount.toLocaleString()}</td>
                        </tr>
                      )}
                    </For>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {result()?.failed_items && result()!.failed_items.length > 0 && (
            <div style="margin-top: 24px;">
              <h4 style="margin-bottom: 16px; font-size: 16px; color: #f56c6c;">导入失败</h4>
              <div class="preview-table">
                <table class="table">
                  <thead>
                    <tr>
                      <th>行号</th>
                      <th>账单编号</th>
                      <th>错误信息</th>
                    </tr>
                  </thead>
                  <tbody>
                    <For each={result()?.failed_items}>
                      {(item) => (
                        <tr class="row-error">
                          <td>{item.index}</td>
                          <td>{item.bill_no}</td>
                          <td>{item.error}</td>
                        </tr>
                      )}
                    </For>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {result()?.duplicate_items && result()!.duplicate_items.length > 0 && (
            <div style="margin-top: 24px;">
              <h4 style="margin-bottom: 16px; font-size: 16px; color: #e6a23c;">重复拦截</h4>
              <div class="preview-table">
                <table class="table">
                  <thead>
                    <tr>
                      <th>行号</th>
                      <th>账单编号</th>
                      <th>提示</th>
                    </tr>
                  </thead>
                  <tbody>
                    <For each={result()?.duplicate_items}>
                      {(item) => (
                        <tr class="row-error">
                          <td>{item.index}</td>
                          <td>{item.bill_no}</td>
                          <td>{item.error || "账单编号已存在"}</td>
                        </tr>
                      )}
                    </For>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div style="display: flex; gap: 12px; justify-content: flex-end; margin-top: 24px;">
            <button class="btn btn-primary" onClick={resetForm}>
              继续导入
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
