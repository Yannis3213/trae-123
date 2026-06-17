import { useSignal } from "@preact/signals";
import { useEffect } from "preact/hooks";
import type { PartsOrder, User, BatchProcessResponse } from "../types.ts";
import { STATUS_COLORS, WARNING_COLORS, WARNING_LABELS, ROLE_LABELS } from "../types.ts";
import { listPartsOrders, batchProcess, createPartsOrder } from "../api.ts";

function getUser(): User | null {
  try {
    const s = localStorage.getItem("current_user");
    return s ? JSON.parse(s) : null;
  } catch { return null; }
}

function showToast(msg: string, type: "success" | "error" | "info" = "info") {
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2800);
}

export default function OrdersList() {
  const orders = useSignal<PartsOrder[]>([]);
  const loading = useSignal(true);
  const statusFilter = useSignal("");
  const user = useSignal<User | null>(getUser());
  const selected = useSignal<Set<string>>(new Set());
  const showCreate = useSignal(false);

  const formTitle = useSignal("");
  const formCustomer = useSignal("");
  const formAddress = useSignal("");
  const formDevice = useSignal("");
  const formParts = useSignal("");
  const formQty = useSignal(1);
  const formNote = useSignal("");
  const formPriority = useSignal("normal");

  async function load() {
    loading.value = true;
    try {
      const params: Record<string, string> = {};
      if (statusFilter.value) params.status = statusFilter.value;
      const resp = await listPartsOrders(params);
      if (resp.success && resp.data) orders.value = resp.data;
    } finally {
      loading.value = false;
    }
  }

  useEffect(() => {
    load();
    const handler = () => { user.value = getUser(); selected.value = new Set(); };
    window.addEventListener("user-changed", handler);
    return () => window.removeEventListener("user-changed", handler);
  }, []);

  useEffect(() => { load(); }, [statusFilter]);

  function toggleSelect(id: string) {
    const s = new Set(selected.value);
    if (s.has(id)) s.delete(id); else s.add(id);
    selected.value = s;
  }

  function toggleSelectAll() {
    if (selected.value.size === visibleOrders.length) {
      selected.value = new Set();
    } else {
      selected.value = new Set(visibleOrders.map(o => o.id));
    }
  }

  const visibleOrders = orders.value;

  function getRoleActions(): { action: string; label: string; cls: string }[] {
    const role = user.value?.role || "";
    if (role === "dispatcher") {
      return [
        { action: "process", label: "批量调度处理", cls: "btn-primary" },
        { action: "complete", label: "批量完成并转复核", cls: "btn-success" },
      ];
    }
    if (role === "service_manager" || role === "reviewer") {
      return [
        { action: "return", label: "批量退回补正", cls: "btn-warning" },
        { action: "approve", label: "批量复核通过", cls: "btn-success" },
      ];
    }
    if (role === "customer_service") {
      return [
        { action: "correct", label: "批量补正更新", cls: "btn-primary" },
      ];
    }
    return [];
  }

  async function doBatch(action: string) {
    const ids = Array.from(selected.value);
    if (ids.length === 0) {
      showToast("请先选择要处理的申请单", "error");
      return;
    }
    const remark = prompt("输入备注（可选）：") || undefined;
    const resp = await batchProcess(ids, action, remark);
    if (resp.success && resp.data) {
      const d: BatchProcessResponse = resp.data;
      showToast(
        `批量处理完成：成功 ${d.success_count} 条，失败 ${d.failed_count} 条`,
        d.failed_count === 0 ? "success" : "info"
      );
      if (d.failed_count > 0) {
        const errs = d.results.filter(r => !r.success).map(r => `  ${r.id}: ${r.reason}`).join("\n");
        alert("部分单据处理失败：\n" + errs);
      }
      selected.value = new Set();
      load();
    } else {
      showToast(resp.message || "批量处理失败", "error");
    }
  }

  async function doCreate() {
    if (!formTitle.value || !formParts.value) {
      showToast("标题和备件名称必填", "error");
      return;
    }
    const resp = await createPartsOrder({
      title: formTitle.value,
      customer_name: formCustomer.value,
      service_address: formAddress.value,
      device_model: formDevice.value,
      parts_name: formParts.value,
      parts_quantity: formQty.value,
      repair_note: formNote.value,
      priority: formPriority.value,
      description: formNote.value,
    });
    if (resp.success) {
      showToast("备件申请单创建成功", "success");
      showCreate.value = false;
      resetForm();
      load();
    } else {
      showToast(resp.message || "创建失败", "error");
    }
  }

  function resetForm() {
    formTitle.value = ""; formCustomer.value = ""; formAddress.value = "";
    formDevice.value = ""; formParts.value = ""; formQty.value = 1;
    formNote.value = ""; formPriority.value = "normal";
  }

  const canCreate = user.value?.role === "customer_service";
  const actions = getRoleActions();

  return (
    <div>
      <div class="filter-bar">
        <span style={{ fontSize: 13, color: "#64748b" }}>状态筛选：</span>
        <select value={statusFilter.value} onChange={e => statusFilter.value = (e.target as HTMLSelectElement).value}>
          <option value="">全部</option>
          <option value="待签收">待签收</option>
          <option value="异常回传">异常回传</option>
          <option value="签收完成">签收完成</option>
        </select>
        <div style={{ flex: 1 }}></div>
        {canCreate && (
          <button class="btn btn-primary" onClick={() => { resetForm(); showCreate.value = true; }}>
            + 新建备件申请单
          </button>
        )}
      </div>

      {selected.value.size > 0 && actions.length > 0 && (
        <div class="action-bar">
          <div class="info">已选择 <b>{selected.value.size}</b> 条申请单</div>
          {actions.map(a => (
            <button key={a.action} class={`btn ${a.cls}`} onClick={() => doBatch(a.action)}>
              {a.label}
            </button>
          ))}
          <button class="btn btn-sm" onClick={() => selected.value = new Set()}>取消选择</button>
        </div>
      )}

      <div class="card">
        <div class="card-body" style={{ padding: 0 }}>
          {loading.value ? (
            <div class="empty-state">加载中...</div>
          ) : (
            <table class="data-table">
              <thead>
                <tr>
                  <th class="checkbox-cell">
                    {actions.length > 0 && (
                      <input
                        type="checkbox"
                        checked={selected.value.size === visibleOrders.length && visibleOrders.length > 0}
                        onChange={toggleSelectAll}
                      />
                    )}
                  </th>
                  <th>预警</th>
                  <th>单号</th>
                  <th>标题</th>
                  <th>客户</th>
                  <th>备件</th>
                  <th>状态</th>
                  <th>版本</th>
                  <th>当前处理人</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {visibleOrders.map(o => (
                  <tr key={o.id}>
                    <td class="checkbox-cell">
                      {actions.length > 0 && (
                        <input
                          type="checkbox"
                          checked={selected.value.has(o.id)}
                          onChange={() => toggleSelect(o.id)}
                        />
                      )}
                    </td>
                    <td>
                      <span class={`warning-tag ${WARNING_COLORS[o.warning_level] || ""}`}>
                        {WARNING_LABELS[o.warning_level] || o.warning_level}
                      </span>
                    </td>
                    <td style={{ fontFamily: "monospace" }}>{o.order_no}</td>
                    <td>{o.title}</td>
                    <td>{o.customer_name || "-"}</td>
                    <td>{o.parts_name || "-"} x{o.parts_quantity}</td>
                    <td>
                      <span class={`status-tag ${STATUS_COLORS[o.status] || ""}`}>
                        {o.status}
                      </span>
                    </td>
                    <td>v{o.version}</td>
                    <td>{o.current_handler}</td>
                    <td>
                      <a class="order-link" href={`/orders/${o.id}`}>查看 / 处理</a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {showCreate.value && (
        <div class="modal-mask" onClick={e => { if (e.target === e.currentTarget) showCreate.value = false; }}>
          <div class="modal">
            <div class="modal-header">
              <h3>新建备件申请单（客服专员）</h3>
              <button class="close-x" onClick={() => showCreate.value = false}>×</button>
            </div>
            <div class="modal-body">
              <div class="form-grid">
                <div class="form-item full">
                  <label>申请单标题 *</label>
                  <input type="text" value={formTitle.value} onInput={e => formTitle.value = (e.target as HTMLInputElement).value} placeholder="如：月底备件申请-北京朝阳区空调维修" />
                </div>
                <div class="form-item">
                  <label>客户姓名</label>
                  <input type="text" value={formCustomer.value} onInput={e => formCustomer.value = (e.target as HTMLInputElement).value} />
                </div>
                <div class="form-item">
                  <label>设备型号</label>
                  <input type="text" value={formDevice.value} onInput={e => formDevice.value = (e.target as HTMLInputElement).value} />
                </div>
                <div class="form-item full">
                  <label>服务地址</label>
                  <input type="text" value={formAddress.value} onInput={e => formAddress.value = (e.target as HTMLInputElement).value} />
                </div>
                <div class="form-item">
                  <label>备件名称 *</label>
                  <input type="text" value={formParts.value} onInput={e => formParts.value = (e.target as HTMLInputElement).value} />
                </div>
                <div class="form-item">
                  <label>数量</label>
                  <input type="text" value={String(formQty.value)} onInput={e => formQty.value = parseInt((e.target as HTMLInputElement).value) || 1} />
                </div>
                <div class="form-item">
                  <label>优先级</label>
                  <select class="form-input" value={formPriority.value} onInput={e => formPriority.value = (e.target as HTMLSelectElement).value}>
                    <option value="normal">普通</option>
                    <option value="urgent">紧急</option>
                    <option value="low">低</option>
                  </select>
                </div>
                <div class="form-item full">
                  <label>维修说明</label>
                  <textarea rows={3} value={formNote.value} onInput={e => formNote.value = (e.target as HTMLTextAreaElement).value} />
                </div>
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn" onClick={() => showCreate.value = false}>取消</button>
              <button class="btn btn-primary" onClick={doCreate}>提交创建</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
