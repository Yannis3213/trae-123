import { useNavigate } from "@solidjs/router";
import { Component, createSignal, For, Show } from "solid-js";
import { Layout } from "../components/Layout";
import {
  api, BatchImportItem, BatchImportResponse, BatchImportResultItem,
  formatDate, getUser
} from "../lib/api";

const today = new Date();
const todayStr = (d: Date) => d.toISOString().slice(0, 16);

const demoData = (): BatchImportItem[] => {
  const r = (days: number) => new Date(today.getTime() + days * 86400000);
  return [
    {
      row_index: 1, clue_no: "线索-2026-9001",
      owner_name: "批量-孙先生", owner_phone: "13900001001",
      pet_name: "阿布", pet_type: "犬", pet_breed: "拉布拉多", pet_age: 3, pet_gender: "公",
      appointment_date: r(1).toISOString(),
      start_date: r(2).toISOString(), end_date: r(10).toISOString(),
    },
    {
      row_index: 2, clue_no: "线索-2026-9002",
      owner_name: "批量-周女士", owner_phone: "13900001002",
      pet_name: "小花", pet_type: "猫", pet_breed: "布偶", pet_age: 2, pet_gender: "母",
      appointment_date: r(1).toISOString(),
      start_date: r(3).toISOString(), end_date: r(12).toISOString(),
    },
    {
      row_index: 3, clue_no: "线索-2026-9003",
      owner_name: "批量-吴先生", owner_phone: "13900001003",
      pet_name: "大黄", pet_type: "犬", pet_breed: "中华田园犬", pet_age: 5, pet_gender: "公",
      appointment_date: r(2).toISOString(),
      start_date: r(3).toISOString(), end_date: r(17).toISOString(),
    },
    {
      row_index: 4, clue_no: "线索-2026-0001",
      owner_name: "批量-重复线索", owner_phone: "13900001004",
      pet_name: "小白", pet_type: "犬", pet_breed: "萨摩耶", pet_age: 3, pet_gender: "公",
      appointment_date: r(1).toISOString(),
      start_date: r(2).toISOString(), end_date: r(8).toISOString(),
    },
    {
      row_index: 5, clue_no: "线索-2026-9005",
      owner_name: "批量-异常年龄", owner_phone: "13900001005",
      pet_name: "老汪", pet_type: "犬", pet_breed: "哈士奇", pet_age: 45, pet_gender: "公",
      appointment_date: r(1).toISOString(),
      start_date: r(2).toISOString(), end_date: r(5).toISOString(),
    },
    {
      row_index: 6, clue_no: "线索-2026-9006",
      owner_name: "批量-手机号短", owner_phone: "12345",
      pet_name: "咪咪", pet_type: "猫", pet_breed: "美短", pet_age: 1, pet_gender: "母",
      appointment_date: r(1).toISOString(),
      start_date: r(2).toISOString(), end_date: r(6).toISOString(),
    },
  ];
};

const BatchPage: Component = () => {
  const nav = useNavigate();
  const user = getUser();
  const [items, setItems] = createSignal<BatchImportItem[]>(demoData());
  const [filename, setFilename] = createSignal(`寄养申请批量导入_${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, "0")}${String(today.getDate()).padStart(2, "0")}.json`);
  const [loading, setLoading] = createSignal(false);
  const [result, setResult] = createSignal<BatchImportResponse | null>(null);

  const addRow = () => {
    const cur = items();
    const last = cur.length > 0 ? cur[cur.length - 1].row_index + 1 : 1;
    setItems([
      ...cur,
      {
        row_index: last, clue_no: "线索-2026-" + Math.floor(Math.random() * 9000 + 1000),
        owner_name: "", owner_phone: "",
        pet_name: "", pet_type: "犬", pet_breed: "", pet_age: 2, pet_gender: "公",
        appointment_date: todayStr(new Date(today.getTime() + 86400000)),
        start_date: todayStr(new Date(today.getTime() + 86400000 * 2)),
        end_date: todayStr(new Date(today.getTime() + 86400000 * 9)),
      },
    ]);
  };

  const removeRow = (idx: number) => {
    setItems(items().filter((_, i) => i !== idx));
  };

  const update = (idx: number, field: keyof BatchImportItem, val: any) => {
    const next = [...items()];
    (next[idx] as any)[field] = val;
    setItems(next);
  };

  const submit = async () => {
    if (!user) return;
    setLoading(true);
    setResult(null);
    const prepared: BatchImportItem[] = items().map((it) => ({
      ...it,
      appointment_date: new Date(it.appointment_date).toISOString(),
      start_date: new Date(it.start_date).toISOString(),
      end_date: new Date(it.end_date).toISOString(),
    }));
    const res = await api.batchImport({
      operator_id: user.id,
      operator_name: user.real_name,
      filename: filename(),
      items: prepared,
    });
    setLoading(false);
    if (res.code === 0 && res.data) {
      setResult(res.data);
    } else {
      alert("批量导入失败: " + res.message);
    }
  };

  return (
    <Layout>
      <div class="page-title">📥 宠物医院 · 批量导入寄养申请</div>

      <div class="alert-box alert-info">
        功能：批量导入寄养申请，系统自动校验每条的字段（年龄范围、线索唯一性、手机号格式等）；
        <br />导入后<strong>部分成功 / 失败原因</strong>和<strong>批量审计</strong>均有独立查询入口（批量审计记录页面）。
      </div>

      <Show when={result()}>
        <div class="card">
          <div class="card-title">
            本次导入结果
            <span class="badge badge-green" style={{ marginLeft: 12 }}>成功 {result()!.success_count}</span>
            <span class="badge badge-red" style={{ marginLeft: 4 }}>失败 {result()!.failed_count}</span>
            <span class="badge badge-blue" style={{ marginLeft: 4 }}>批次ID: {result()!.batch_id.slice(0, 8)}</span>
          </div>
          <div class="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>行号</th>
                  <th>线索编号</th>
                  <th>结果</th>
                  <th>错误原因（如失败）</th>
                </tr>
              </thead>
              <tbody>
                <For each={result()!.items}>
                  {(it: BatchImportResultItem) => (
                    <tr class={!it.success ? "row-warn" : ""}>
                      <td>#{it.row_index}</td>
                      <td>{it.clue_no || "-"}</td>
                      <td>
                        <span class={`badge ${it.success ? "badge-green" : "badge-red"}`}>
                          {it.success ? "✅ 已入库" : "❌ 失败"}
                        </span>
                      </td>
                      <td style={{ color: "#b91c1c" }}>{it.error_message || "-"}</td>
                    </tr>
                  )}
                </For>
              </tbody>
            </table>
          </div>
          <div style={{ marginTop: 12 }}>
            <button class="btn btn-primary btn-sm" onClick={() => setResult(null)}>继续导入下一批</button>
            <button class="btn btn-outline btn-sm" style={{ marginLeft: 8 }} onClick={() => nav("/batch-audit")}>查看全部批量审计 →</button>
          </div>
        </div>
      </Show>

      <Show when={!result()}>
        <div class="card">
          <div class="card-title">导入配置</div>
          <div class="form-row">
            <div class="form-item">
              <label>文件名（审计用）</label>
              <input value={filename()} onInput={(e) => setFilename(e.target.value)} />
            </div>
            <div class="form-item">
              <label>操作人</label>
              <input value={user ? `${user.real_name} (${user.id})` : ""} disabled />
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-title">
            导入明细数据
            <span style={{ marginLeft: "auto" }}>
              <button class="btn btn-sm btn-outline" onClick={addRow}>+ 新增一行</button>
            </span>
          </div>
          <div class="alert-box alert-warning" style={{ marginTop: 0 }}>
            提示：示例数据中故意包含<strong style={{ color: "#b91c1c" }}>重复线索（行4）</strong>、
            <strong style={{ color: "#b91c1c" }}>年龄超范围（行5，45岁）</strong>、
            <strong style={{ color: "#b91c1c" }}>手机号过短（行6）</strong>等失败场景，便于演示部分成功部分失败。
          </div>
          <div class="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>线索编号</th>
                  <th>主人/电话</th>
                  <th>宠物信息</th>
                  <th>预约/区间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <For each={items()}>
                  {(it, idx) => (
                    <tr>
                      <td style={{ fontWeight: 600 }}>{it.row_index}</td>
                      <td>
                        <input value={it.clue_no} onInput={(e) => update(idx(), "clue_no", e.target.value)}
                          style={{ width: 160 }} />
                      </td>
                      <td>
                        <input placeholder="主人" value={it.owner_name}
                          onInput={(e) => update(idx(), "owner_name", e.target.value)}
                          style={{ width: 110, marginRight: 4 }} />
                        <input placeholder="电话" value={it.owner_phone}
                          onInput={(e) => update(idx(), "owner_phone", e.target.value)}
                          style={{ width: 130 }} />
                      </td>
                      <td>
                        <input placeholder="名字" value={it.pet_name}
                          onInput={(e) => update(idx(), "pet_name", e.target.value)}
                          style={{ width: 70, marginRight: 4 }} />
                        <select value={it.pet_type}
                          onChange={(e) => update(idx(), "pet_type", e.target.value)}
                          style={{ width: 50, marginRight: 4 }}>
                          <option>犬</option><option>猫</option><option>其他</option>
                        </select>
                        <input placeholder="品种" value={it.pet_breed}
                          onInput={(e) => update(idx(), "pet_breed", e.target.value)}
                          style={{ width: 80, marginRight: 4 }} />
                        <input type="number" min="1" max="30" value={it.pet_age}
                          onInput={(e) => update(idx(), "pet_age", Number(e.target.value))}
                          style={{ width: 50 }} />
                      </td>
                      <td style={{ fontSize: 12 }}>
                        <input type="datetime-local" value={it.appointment_date.slice(0, 16)}
                          onInput={(e) => update(idx(), "appointment_date", e.target.value)}
                          style={{ width: 160, display: "block", marginBottom: 4 }} />
                        <input type="datetime-local" value={it.start_date.slice(0, 16)}
                          onInput={(e) => update(idx(), "start_date", e.target.value)}
                          style={{ width: 160, display: "block", marginBottom: 4 }} />
                        <input type="datetime-local" value={it.end_date.slice(0, 16)}
                          onInput={(e) => update(idx(), "end_date", e.target.value)}
                          style={{ width: 160 }} />
                      </td>
                      <td>
                        <button class="btn btn-sm btn-outline" onClick={() => removeRow(idx())}>删除</button>
                      </td>
                    </tr>
                  )}
                </For>
              </tbody>
            </table>
          </div>

          <div class="btn-group" style={{ marginTop: 16 }}>
            <button class="btn btn-primary" onClick={submit} disabled={loading()}>
              {loading() ? "导入中..." : "📥 执行批量导入"}
            </button>
            <button class="btn btn-outline" onClick={() => { setItems(demoData()); setFilename(`寄养申请批量导入_${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, "0")}${String(today.getDate()).padStart(2, "0")}.json`); }}>
              重置为演示数据
            </button>
            <button class="btn btn-success" onClick={() => nav("/batch-audit")}>查看批量审计记录 →</button>
          </div>
        </div>
      </Show>
    </Layout>
  );
};

export default BatchPage;
