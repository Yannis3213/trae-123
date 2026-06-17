import { createSignal, createSignal as useSignal, For } from "solid-js";
import type { BatchImportResult, Bill } from "~/lib/types";
import { api } from "~/lib/api";

interface PreviewData {
  headers: string[];
  rows: Record<string, unknown>[];
}

export function BatchImport() {
  const [file, setFile] = useSignal<File | null>(null);
  const [preview, setPreview] = useSignal<PreviewData | null>(null);
  const [result, setResult] = useSignal<BatchImportResult | null>(null);
  const [loading, setLoading] = useSignal(false);
  const [dragOver, setDragOver] = useSignal(false);
  const [error, setError] = useSignal("");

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
    if (!file()) return;

    setLoading(true);
    setError("");

    try {
      const importResult = await api.bills.batchImport(file()!);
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
          <div class="result-summary">
            <div class="result-item">
              <div class="result-number total">{result()?.total}</div>
              <div class="result-label">总记录数</div>
            </div>
            <div class="result-item">
              <div class="result-number success">{result()?.success}</div>
              <div class="result-label">成功</div>
            </div>
            <div class="result-item">
              <div class="result-number failed">{result()?.failed}</div>
              <div class="result-label">失败</div>
            </div>
            <div class="result-item">
              <div class="result-number duplicate">{result()?.duplicates}</div>
              <div class="result-label">重复</div>
            </div>
          </div>

          {result()?.errors && result()!.errors.length > 0 && (
            <div style="margin-top: 24px;">
              <h4 style="margin-bottom: 16px; font-size: 16px; color: #f56c6c;">错误详情</h4>
              <div class="preview-table">
                <table class="table">
                  <thead>
                    <tr>
                      <th>行号</th>
                      <th>错误信息</th>
                      <th>数据</th>
                    </tr>
                  </thead>
                  <tbody>
                    <For each={result()?.errors}>
                      {(err) => (
                        <tr class="row-error">
                          <td>{err.row}</td>
                          <td>{err.message}</td>
                          <td style="font-size: 12px; color: #909399;">
                            {JSON.stringify(err.data)}
                          </td>
                        </tr>
                      )}
                    </For>
                  </tbody>
                </table>
              </div>
            </div>
          )}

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
