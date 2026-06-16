import { A, useNavigate } from "@solidjs/router";
import { createSignal, For, onMount } from "solid-js";
import { apiGet, apiPost, ImportBatch, ImportError, getCurrentUser } from "~/lib/api";

export default function ImportPage() {
  const nav = useNavigate();
  const user = getCurrentUser();
  const [file, setFile] = createSignal<File | null>(null);
  const [batches, setBatches] = createSignal<ImportBatch[]>([]);
  const [selectedBatch, setSelectedBatch] = createSignal<string>("");
  const [errors, setErrors] = createSignal<ImportError[]>([]);
  const [error, setError] = createSignal("");
  const [info, setInfo] = createSignal("");
  const [loading, setLoading] = createSignal(false);

  onMount(async () => {
    if (!user) nav("/login");
    await loadBatches();
  });

  async function loadBatches() {
    try {
      const data = await apiGet<ImportBatch[]>("/import/batches");
      setBatches(data);
    } catch (e: any) {
      setError(e?.message || "加载失败");
    }
  }

  async function loadErrors(batchId: string) {
    try {
      const data = await apiGet<ImportError[]>(`/import/batches/${batchId}/errors`);
      setErrors(data);
      setSelectedBatch(batchId);
    } catch (e: any) {
      setError(e?.message || "加载失败");
    }
  }

  async function handleImport() {
    if (!file()) {
      setError("请选择CSV文件");
      return;
    }
    const fd = new FormData();
    fd.append("file", file()!);
    setLoading(true);
    setError("");
    setInfo("");
    try {
      const res = await apiPost<any>("/import", fd);
      setInfo(`导入完成：共 ${res.total_count} 条，成功 ${res.success_count} 条，失败 ${res.fail_count} 条`);
      setFile(null);
      await loadBatches();
      if (res.batch_id) {
        await loadErrors(res.batch_id);
      }
    } catch (e: any) {
      setError(`[${e?.type || "错误"}] ${e?.message || "导入失败"}`);
    } finally {
      setLoading(false);
    }
  }

  const sampleCSV = `门店,巡检日期,药品名称,药品批次,温度,湿度
朝阳大药房,2026-06-16,胰岛素注射液,B202606001,3.5,45
海淀药房,2026-06-16,重组人干扰素,B202606002,5.0,50
朝阳大药房,2026-06-16,人血白蛋白,B202606003,9.0,55`;

  function downloadSample() {
    const blob = new Blob([sampleCSV], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "coldchain_sample.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div class="space-y-4">
      <div class="flex items-center justify-between">
        <h2 class="text-xl font-bold">批量导入 · 连锁药房冷链巡检单</h2>
        <A href="/forms" class="btn btn-secondary">← 返回列表</A>
      </div>

      {error() && <div class="alert alert-error">{error()}</div>}
      {info() && <div class="alert alert-info">{info()}</div>}

      <div class="card">
        <h3 class="font-bold mb-3">上传CSV文件</h3>
        <div class="text-xs text-slate-500 mb-3">
          列顺序：门店,巡检日期,药品名称,药品批次,温度,湿度（湿度可选）。温度超出 2-8℃ 会自动标记为异常。
        </div>
        <div class="flex gap-3 items-center flex-wrap">
          <input type="file" accept=".csv" class="input flex-1" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          <button class="btn btn-primary" onClick={handleImport} disabled={loading() || !file()}>
            {loading() ? "导入中..." : "批量导入"}
          </button>
          <button class="btn btn-secondary" onClick={downloadSample}>下载模板</button>
        </div>
      </div>

      <div class="card">
        <h3 class="font-bold mb-3">批量导入历史（审计入口）</h3>
        <table class="data-table">
          <thead>
            <tr>
              <th>批次号</th>
              <th>文件名</th>
              <th>总数</th>
              <th>成功</th>
              <th>失败</th>
              <th>导入时间</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <For each={batches()} fallback={<tr><td colspan="7" class="text-center text-slate-400 py-6">暂无记录</td></tr>}>
              {(b) => (
                <tr>
                  <td class="font-mono text-xs">{b.id.slice(0, 8)}</td>
                  <td>{b.file_name}</td>
                  <td>{b.total_count}</td>
                  <td class="text-green-600">{b.success_count}</td>
                  <td class="text-red-600">{b.fail_count}</td>
                  <td class="text-xs text-slate-500">{b.created_at}</td>
                  <td>
                    {b.fail_count > 0 && (
                      <button class="text-cyan-600 hover:underline text-sm" onClick={() => loadErrors(b.id)}>
                        查看失败原因
                      </button>
                    )}
                  </td>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      </div>

      {errors().length > 0 && (
        <div class="card border-red-200">
          <h3 class="font-bold mb-3 text-red-700">
            失败原因明细 <span class="text-sm font-normal text-slate-500 ml-2">批次 {selectedBatch().slice(0, 8)}</span>
          </h3>
          <table class="data-table">
            <thead>
              <tr>
                <th>行号</th>
                <th>巡检单号</th>
                <th>错误原因</th>
              </tr>
            </thead>
            <tbody>
              <For each={errors()}>
                {(e) => (
                  <tr>
                    <td>{e.row_no}</td>
                    <td class="font-mono text-xs">{e.form_no || "-"}</td>
                    <td class="text-red-600">{e.error_reason}</td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
