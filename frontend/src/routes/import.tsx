import { createSignal, For, Show, onMount } from "solid-js";
import { useNavigate } from "@solidjs/router";
import Layout from "~/components/Layout";
import { apiRequest, useAuth, emitRefresh, onRefresh } from "~/api";

interface ImportItem {
  record_no?: string;
  sample_name: string;
  sample_code: string;
  applicant?: string;
  applicant_dept?: string;
  inspection_type: string;
  original_result: string;
  materials_complete?: number;
  remark?: string;
  overwrite?: boolean;
}

const SAMPLE_TEMPLATE: ImportItem[] = [
  {
    sample_name: "奶粉-婴幼儿配方",
    sample_code: "YP-2026-0615-101",
    applicant: "某乳业公司",
    applicant_dept: "品控部",
    inspection_type: "蛋白质复检",
    original_result: "蛋白质含量偏低",
    materials_complete: 1,
    remark: "第一批导入测试-正常",
  },
  {
    sample_name: "饮料-果蔬汁",
    sample_code: "YP-2026-0615-102",
    applicant: "某饮品公司",
    applicant_dept: "质量部",
    inspection_type: "防腐剂复检",
    original_result: "山梨酸超标",
    materials_complete: 0,
    remark: "第一批导入测试-缺材料",
  },
];

export default function ImportPage() {
  const auth = useAuth();
  const nav = useNavigate();
  const [source, setSource] = createSignal("离线台账导入");
  const [batchNo, setBatchNo] = createSignal(`BATCH-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-MANUAL`);
  const [reuseMode, setReuseMode] = createSignal<"new" | "append">("new");
  const [items, setItems] = createSignal<ImportItem[]>([{
    sample_name: "", sample_code: "", applicant: "", applicant_dept: "",
    inspection_type: "", original_result: "", materials_complete: 1, remark: "",
  }]);
  const [overwrite, setOverwrite] = createSignal(false);
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal("");
  const [result, setResult] = createSignal<any>(null);

  onMount(() => {
    if (!auth.user()) {
      nav("/login");
      return;
    }
    if (auth.user()?.role !== "receiver") {
      // 非收样员仍可查看，但会在提交时被后端拒绝
    }
  });

  function addRow() {
    setItems([...items(), {
      sample_name: "", sample_code: "", applicant: "", applicant_dept: "",
      inspection_type: "", original_result: "", materials_complete: 1, remark: "",
    }]);
  }

  function removeRow(idx: number) {
    const next = items().filter((_, i) => i !== idx);
    setItems(next.length === 0 ? [{
      sample_name: "", sample_code: "", applicant: "", applicant_dept: "",
      inspection_type: "", original_result: "", materials_complete: 1, remark: "",
    }] : next);
  }

  function updateRow(idx: number, key: keyof ImportItem, value: any) {
    const next = [...items()];
    (next[idx] as any)[key] = value;
    setItems(next);
  }

  function loadTemplate() {
    setItems(SAMPLE_TEMPLATE.map((t) => ({ ...t })));
  }

  async function handleImport() {
    if (auth.user()?.role !== "receiver") {
      setError("仅收样员可导入数据");
      return;
    }
    const valid = items().filter(
      (i) => i.sample_name.trim() && i.sample_code.trim() && i.inspection_type.trim() && i.original_result.trim()
    );
    if (valid.length === 0) {
      setError("至少填写一条有效数据（样品名称、编号、检测类型、原始结果必填）");
      return;
    }
    setError("");
    setLoading(true);
    setResult(null);
    const res = await apiRequest("/api/import", {
      method: "POST",
      body: JSON.stringify({
        records: valid.map((v) => ({ ...v, overwrite: overwrite() })),
        source: source(),
        batch_no: batchNo(),
        reuse_mode: reuseMode(),
      }),
    });
    setLoading(false);
    if (res.success && res.data) {
      setResult(res.data);
      emitRefresh("both");
    } else {
      setError(res.error || "导入失败");
    }
  }

  return (
    <Layout>
      <h2 class="page-title">批量导入复检记录</h2>
      <Show when={auth.user()?.role !== "receiver"}>
        <div class="alert alert-warn">仅收样员可执行导入操作，当前为只读预览</div>
      </Show>

      <div class="card">
        <h3 class="section-title" style="margin-top:0">导入配置</h3>
        <div class="detail-grid">
          <div class="form-group">
            <label>批次号</label>
            <input value={batchNo()} onInput={(e) => setBatchNo(e.target.value)} />
            <div class="form-hint">
              如批次号已存在，模式=追加 会合并到该批次；模式=新建 会自动追加序号生成新号
            </div>
          </div>
          <div class="form-group">
            <label>数据来源</label>
            <select value={source()} onChange={(e) => setSource(e.target.value)}>
              <option value="离线台账导入">离线台账导入</option>
              <option value="Excel批量导入">Excel批量导入</option>
              <option value="手动录入">手动录入</option>
              <option value="历史系统迁移">历史系统迁移</option>
            </select>
          </div>
          <div class="form-group">
            <label>批次复用模式</label>
            <select value={reuseMode()} onChange={(e) => setReuseMode(e.target.value as "new" | "append")}>
              <option value="new">新建批次（同日自动编号 BATCH-YYYYMMDD-01/-02）</option>
              <option value="append">追加到已有批次（以批次号合并，不生成新批次号）</option>
            </select>
          </div>
          <div class="form-group">
            <label>模式说明</label>
            <div class="form-hint" style="line-height:1.6">
              <div><b>新建批次：</b>批次号重复时自动追加 -01/-02 序号，适合连续导入同日数据</div>
              <div><b>追加已有：</b>批次号相同时合并到同一批次，适合分多次导入同一批数据</div>
            </div>
          </div>
          <div class="form-group" style="grid-column: span 2; display:flex; align-items:center; gap:8px">
            <input
              type="checkbox"
              id="overwrite"
              checked={overwrite()}
              onChange={(e) => setOverwrite((e.target as HTMLInputElement).checked)}
            />
            <label for="overwrite" style="margin:0; font-weight:400">
              允许覆盖已存在记录（如不勾选，重复记录将标记为 duplicate，样品冲突标记为 conflict，均不写入）
            </label>
          </div>
        </div>
        <div style="margin-bottom:14px">
          <button class="btn" onClick={loadTemplate}>载入示例数据（2条）</button>
          <button class="btn" onClick={addRow} style="margin-left:8px">+ 添加一行</button>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width:40px">#</th>
              <th>记录编号</th>
              <th>样品名称 *</th>
              <th>样品编号 *</th>
              <th>申请方</th>
              <th>检测类型 *</th>
              <th>原始结果 *</th>
              <th>材料齐全</th>
              <th>备注</th>
              <th style="width:60px">操作</th>
            </tr>
          </thead>
          <tbody>
            <For each={items()}>
              {(item, idx) => (
                <tr>
                  <td>{idx() + 1}</td>
                  <td>
                    <input
                      style="width:140px"
                      value={item.record_no || ""}
                      onInput={(e) => updateRow(idx(), "record_no", e.target.value)}
                      placeholder="留空自动"
                    />
                  </td>
                  <td>
                    <input value={item.sample_name} onInput={(e) => updateRow(idx(), "sample_name", e.target.value)} />
                  </td>
                  <td>
                    <input value={item.sample_code} onInput={(e) => updateRow(idx(), "sample_code", e.target.value)} />
                  </td>
                  <td>
                    <input value={item.applicant || ""} onInput={(e) => updateRow(idx(), "applicant", e.target.value)} />
                  </td>
                  <td>
                    <input value={item.inspection_type} onInput={(e) => updateRow(idx(), "inspection_type", e.target.value)} />
                  </td>
                  <td>
                    <input value={item.original_result} onInput={(e) => updateRow(idx(), "original_result", e.target.value)} />
                  </td>
                  <td>
                    <select
                      value={item.materials_complete ?? 1}
                      onChange={(e) => updateRow(idx(), "materials_complete", Number(e.target.value))}
                    >
                      <option value={1}>齐全</option>
                      <option value={0}>缺失</option>
                    </select>
                  </td>
                  <td>
                    <input value={item.remark || ""} onInput={(e) => updateRow(idx(), "remark", e.target.value)} />
                  </td>
                  <td>
                    <button class="link-btn" onClick={() => removeRow(idx())}>删除</button>
                  </td>
                </tr>
              )}
            </For>
          </tbody>
        </table>
        <div style="margin-top:14px; display:flex; gap:8px; align-items:center">
          <button
            class="btn btn-primary"
            onClick={handleImport}
            disabled={loading() || auth.user()?.role !== "receiver"}
          >
            {loading() ? "导入中..." : "执行批量导入"}
          </button>
          <button class="btn" onClick={() => nav("/records")}>查看记录列表</button>
        </div>
        <Show when={error()}>
          <div class="alert alert-error" style="margin-top:12px">{error()}</div>
        </Show>
      </div>

      <Show when={result()}>
        <div class="card">
          <h3 class="section-title" style="margin-top:0">
            导入结果：批次 {result()?.batch_no}
            <span style="margin-left:12px; font-weight:400; font-size:13px; color:#6b7280">
              共 {result()?.summary?.total} 条，
              <span style="color:#16a34a">成功 {result()?.summary?.success}</span>，
              <span style="color:#dc2626">失败 {result()?.summary?.failed}</span>
            </span>
          </h3>
          <div class="bulk-result">
            <For each={result()?.results || []}>
              {(item: any) => (
                <div class={`bulk-result-item ${item.success ? "success" : "failed"}`}>
                  <div>
                    <span class="label">{item.success ? `✓ 成功` : `✗ 失败`}</span>
                    <span style="margin-left:6px; color:#6b7280; font-size:11px">
                      第{item.row + 1}行 · {item.record_no || "未生成编号"}
                    </span>
                  </div>
                  <div class="error-msg">
                    {item.error || (item.note ? `[${item.note}]` : "导入成功")}
                  </div>
                </div>
              )}
            </For>
          </div>
          <div style="margin-top:12px">
            <button class="btn btn-success" onClick={() => nav("/records")}>去复检记录列表</button>
            <button class="btn" onClick={() => nav("/batches")} style="margin-left:8px">查看导入批次</button>
          </div>
        </div>
      </Show>
    </Layout>
  );
}
