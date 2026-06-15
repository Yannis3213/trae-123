import { useSignal, useComputed, effect } from "@preact/signals";
import { useEffect } from "preact/hooks";
import {
  api, STATUS_STYLE, EVIDENCE_STATUS_LABEL, EVIDENCE_STATUS_STYLE,
  cls, formatDate, ROLE_LABEL
} from "../utils/api.ts";

interface OrderItem {
  id: number;
  order_no: string;
  resident_name: string;
  id_card: string;
  phone: string;
  address: string;
  age: number;
  gender: string;
  doctor_name: string;
  sign_type: string;
  sign_package: string;
  status: string;
  status_label: string;
  queue_status: string;
  batch_no: string;
  batch_source: string;
  start_date: string;
  end_date: string;
  submit_time: string;
  is_overdue: number;
  has_evidence_conflict: number;
  conflict_detail: string;
  create_time: string;
  evidence_summary: { type: string; label: string; status: string; status_label: string }[];
  exception_summary: { total: number; open: number; processing: number; list: any[] };
}

interface Props { role: string; userName: string; userId: number; }

export default function OrdersListIsland({ role, userName, userId }: Props) {
  const loading = useSignal(true);
  const list = useSignal<OrderItem[]>([]);
  const total = useSignal(0);
  const page = useSignal(1);
  const pageSize = useSignal(10);
  const stats = useSignal<any>({});

  const keyword = useSignal("");
  const filterType = useSignal("");
  const activeTab = useSignal("queue");
  const batches = useSignal<any[]>([]);
  const selectedBatch = useSignal("");

  const selectedIds = useSignal<Set<number>>(new Set());

  const showCreate = useSignal(false);
  const showBatchDialog = useSignal<string>("");
  const toast = useSignal<string>("");

  const role_ = role;

  const loadList = async () => {
    loading.value = true;
    const qp = new URLSearchParams({
      role: role_,
      page: String(page.value),
      page_size: String(pageSize.value),
      keyword: keyword.value,
      filter_type: filterType.value,
      batch_id: selectedBatch.value,
    }).toString();
    const res = await api<any>(`/orders?${qp}`);
    loading.value = false;
    if (res.success && res.data) {
      list.value = res.data.list || [];
      total.value = res.data.total || 0;
    }
  };

  const loadStats = async () => {
    const res = await api<any>(`/orders/stats?role=${role_}`);
    if (res.success && res.data) stats.value = res.data;
  };

  const loadBatches = async () => {
    const res = await api<any>(`/batches`);
    if (res.success) batches.value = res.data || [];
  };

  useEffect(() => {
    loadList(); loadStats(); loadBatches();
  }, [page.value, filterType.value, selectedBatch.value]);

  // 防抖搜索
  let _t: number | null = null;
  effect(() => {
    if (_t) clearTimeout(_t);
    keyword.value;
    _t = setTimeout(() => { page.value = 1; loadList(); }, 400) as unknown as number;
  });

  const showToast = (msg: string) => {
    toast.value = msg;
    setTimeout(() => (toast.value = ""), 2500);
  };

  const toggleSelect = (id: number) => {
    const s = new Set(selectedIds.value);
    s.has(id) ? s.delete(id) : s.add(id);
    selectedIds.value = s;
  };

  const toggleSelectAll = () => {
    if (selectedIds.value.size === list.value.length) {
      selectedIds.value = new Set();
    } else {
      selectedIds.value = new Set(list.value.map(i => i.id));
    }
  };

  const batchAction = async (action: string, extra: any = {}) => {
    if (!selectedIds.value.size) return showToast("请先选择签约服务单");
    const res = await api(`/orders/batch`, {
      method: "POST",
      body: JSON.stringify({
        ids: Array.from(selectedIds.value),
        action,
        payload: { ...extra, operator_id: userId, operator_name: userName },
      }),
    });
    showToast(res.message || (res.success ? "操作成功" : "操作失败"));
    if (res.success) {
      selectedIds.value = new Set();
      loadList(); loadStats();
    }
    showBatchDialog.value = "";
  };

  const submitOne = async (id: number) => {
    const res = await api(`/orders/${id}/submit`, {
      method: "POST",
      body: JSON.stringify({ operator_id: userId, operator_name: userName }),
    });
    showToast(res.message || (res.success ? "提交成功" : "提交失败"));
    if (res.success) { loadList(); loadStats(); }
  };

  const totalPages = useComputed(() => Math.max(1, Math.ceil(total.value / pageSize.value)));

  const tabs = [
    { key: "queue", label: role === "nurse" ? "我的工作队列" : role === "doctor" ? "我的待办" : "待我复核" },
    { key: "all", label: "全部签约服务单" },
  ];

  const filterBtns = [
    { k: "pending_submit", label: "待提交", icon: "📝", color: "yellow" },
    { k: "returned", label: "已退回", icon: "↩️", color: "red" },
    { k: "resubmitted", label: "重新提交", icon: "🔄", color: "blue" },
  ];

  return (
    <div>
      {/* 统计卡片 */}
      <div class="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3 mb-5">
        {[
          { label: "待提交", v: stats.value.pending_submit || 0, k: "pending_submit", c: "from-yellow-400 to-orange-500" },
          { label: "已退回", v: stats.value.returned || 0, k: "returned", c: "from-red-400 to-rose-500" },
          { label: "重新提交", v: stats.value.resubmitted || 0, k: "resubmitted", c: "from-blue-400 to-indigo-500" },
          { label: "队列总数", v: stats.value.total_in_queue || 0, k: "", c: "from-purple-400 to-violet-500" },
          { label: "逾期异常", v: stats.value.overdue || 0, k: "overdue", c: "from-rose-500 to-pink-600" },
          { label: "已完成", v: stats.value.completed || 0, k: "", c: "from-emerald-400 to-teal-500" },
        ].map((s, i) => (
          <div key={i} class={`card p-4 cursor-pointer hover:shadow-md transition ${s.k && filterType.value === s.k ? "ring-2 ring-blue-400" : ""}`}
            onClick={() => { filterType.value = filterType.value === s.k ? "" : s.k; page.value = 1; }}>
            <div class="flex items-center justify-between mb-2">
              <div class="text-xs text-gray-500">{s.label}</div>
              <div class={`w-8 h-8 rounded-lg bg-gradient-to-br ${s.c} text-white flex items-center justify-center text-xs shadow-sm`}>
                {s.k ? filterBtns.find(f => f.k === s.k)?.icon || "📋" : (i === 3 ? "📁" : i === 4 ? "⚠️" : "✅")}
              </div>
            </div>
            <div class="text-2xl font-bold text-gray-800">{s.v}</div>
          </div>
        ))}
      </div>

      {/* 主卡片 */}
      <div class="card">
        {/* 顶部操作栏 */}
        <div class="border-b border-gray-100 px-5 pt-4">
          <div class="flex items-center gap-1 border-b border-gray-200 -mx-5 px-5">
            {tabs.map(t => (
              <div key={t.key} class={cls("tab", activeTab.value === t.key && "active")}
                onClick={() => (activeTab.value = t.key)}>
                {t.label}
              </div>
            ))}
            <div class="flex-1" />
            <div class="text-xs text-gray-400 py-2">
              共 <span class="text-blue-600 font-medium">{total.value}</span> 条
              {selectedIds.value.size > 0 && <span> · 已选 <span class="text-blue-600 font-medium">{selectedIds.value.size}</span> 条</span>}
            </div>
          </div>

          <div class="flex flex-wrap gap-3 py-3 items-center">
            <div class="flex gap-2 flex-wrap">
              {filterBtns.map(f => (
                <button key={f.k} onClick={() => { filterType.value = filterType.value === f.k ? "" : f.k; page.value = 1; }}
                  class={cls(
                    "px-3 py-1.5 rounded-md text-xs font-medium border transition flex items-center gap-1",
                    filterType.value === f.k
                      ? `bg-${f.color}-50 border-${f.color}-300 text-${f.color}-700`
                      : "bg-white border-gray-200 text-gray-600 hover:border-gray-300"
                  )}>
                  <span>{f.icon}</span> {f.label}
                  {f.k === "pending_submit" && stats.value.pending_submit ? <span class="ml-1 bg-yellow-100 text-yellow-700 rounded-full px-1.5 text-[10px]">{stats.value.pending_submit}</span> : null}
                  {f.k === "returned" && stats.value.returned ? <span class="ml-1 bg-red-100 text-red-700 rounded-full px-1.5 text-[10px]">{stats.value.returned}</span> : null}
                  {f.k === "resubmitted" && stats.value.resubmitted ? <span class="ml-1 bg-blue-100 text-blue-700 rounded-full px-1.5 text-[10px]">{stats.value.resubmitted}</span> : null}
                </button>
              ))}
            </div>

            <div class="flex-1" />

            <select class="select !w-40" value={selectedBatch.value}
              onChange={(e) => { selectedBatch.value = (e.target as HTMLSelectElement).value; page.value = 1; }}>
              <option value="">全部批次</option>
              {batches.value.map(b => (
                <option key={b.id} value={b.id}>{b.batch_no} · {b.source}</option>
              ))}
            </select>

            <div class="relative">
              <input class="input !w-56 pl-8" placeholder="搜索姓名/身份证/单号"
                value={keyword.value}
                onInput={(e) => (keyword.value = (e.target as HTMLInputElement).value)} />
              <span class="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400">🔍</span>
            </div>

            {role_ === "nurse" && (
              <button class="btn btn-primary" onClick={() => (showCreate.value = true)}>
                ➕ 录入签约单
              </button>
            )}
          </div>

          {/* 批量操作栏 */}
          {selectedIds.value.size > 0 && (
            <div class="bg-blue-50 -mx-5 px-5 py-2 mb-3 border-y border-blue-100 flex items-center gap-2 flex-wrap">
              <span class="text-sm text-blue-700">已选 {selectedIds.value.size} 条：</span>
              {role_ === "nurse" && (
                <>
                  <button class="btn btn-success !py-1" onClick={() => batchAction("submit")}>批量提交</button>
                </>
              )}
              {role_ === "doctor" && (
                <button class="btn btn-success !py-1" onClick={() => showBatchDialog.value = "doctor_process"}>批量审核通过</button>
              )}
              {role_ === "director" && (
                <button class="btn btn-success !py-1" onClick={() => showBatchDialog.value = "director_review"}>批量复核通过</button>
              )}
              <button class="btn !py-1" onClick={() => batchAction("export")}>导出选中</button>
              {(role_ === "director" || role_ === "doctor") && (
                <button class="btn btn-danger !py-1" onClick={() => batchAction("mark_overdue")}>标记逾期</button>
              )}
              {role_ === "director" && (
                <button class="btn !py-1 border-orange-300 text-orange-700" onClick={() => batchAction("resolve_conflict", { resolution: "批量解除冲突标记" })}>解除证据冲突</button>
              )}
              <button class="btn !py-1 ml-auto" onClick={() => (selectedIds.value = new Set())}>取消选择</button>
            </div>
          )}
        </div>

        {/* 表格 */}
        <div class="overflow-x-auto">
          <table class="table">
            <thead>
              <tr>
                <th class="w-9">
                  <input type="checkbox"
                    checked={list.value.length > 0 && selectedIds.value.size === list.value.length}
                    onChange={toggleSelectAll} />
                </th>
                <th>单号 / 居民</th>
                <th>签约套餐</th>
                <th>责任医生</th>
                <th>三段证据</th>
                <th>批次 / 来源</th>
                <th>状态</th>
                <th>异常提示</th>
                <th>创建时间</th>
                <th class="w-32">操作</th>
              </tr>
            </thead>
            <tbody>
              {loading.value && (
                <tr><td colspan="10" class="text-center py-12 text-gray-400 text-sm">加载中...</td></tr>
              )}
              {!loading.value && list.value.length === 0 && (
                <tr><td colspan="10" class="text-center py-12 text-gray-400 text-sm">暂无数据</td></tr>
              )}
              {list.value.map(o => (
                <tr key={o.id} class={cls(o.is_overdue && "bg-rose-50/40", o.has_evidence_conflict && "bg-orange-50/40")}>
                  <td>
                    <input type="checkbox" checked={selectedIds.value.has(o.id)} onChange={() => toggleSelect(o.id)} />
                  </td>
                  <td>
                    <div class="flex items-center gap-2">
                      <div class="w-8 h-8 rounded-full bg-gradient-to-br from-gray-200 to-gray-300 text-gray-600 flex items-center justify-center text-xs font-medium">
                        {o.resident_name?.slice(0, 1)}
                      </div>
                      <div>
                        <a href={`/orders/${o.id}`} class="font-medium text-gray-800 hover:text-blue-600 transition">
                          {o.resident_name}
                          <span class="text-gray-400 font-normal"> · {o.gender} · {o.age || '-'}岁</span>
                        </a>
                        <div class="text-[11px] text-gray-400 mt-0.5">
                          <span class="font-mono">{o.order_no}</span>
                          {o.phone && <span class="ml-2">📞 {o.phone}</span>}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div class="text-sm text-gray-700">{o.sign_package}</div>
                    <div class="text-[11px] text-gray-400 mt-0.5">{o.sign_type}</div>
                    {o.start_date && (
                      <div class="text-[11px] text-gray-400 mt-0.5">
                        📅 {o.start_date.slice(0, 10)} ~ {o.end_date?.slice(0, 10) || "-"}
                      </div>
                    )}
                  </td>
                  <td class="text-sm text-gray-700">
                    {o.doctor_name || <span class="text-gray-400">-</span>}
                  </td>
                  <td>
                    <div class="flex flex-col gap-1">
                      {o.evidence_summary.map((e, i) => (
                        <div key={i} class="flex items-center gap-1.5 text-[11px]">
                          <span class={cls(
                            "px-1.5 py-0.5 rounded",
                            EVIDENCE_STATUS_STYLE[e.status] || "bg-gray-100 text-gray-600"
                          )}>
                            {({ sign: "📝", service_plan: "📋", fulfillment: "✅" } as any)[e.type]} {e.label}
                          </span>
                          <span class="text-gray-500">{e.status_label}</span>
                        </div>
                      ))}
                    </div>
                  </td>
                  <td>
                    <div class="text-xs font-mono text-gray-600">{o.batch_no || "-"}</div>
                    <div class="text-[11px] text-gray-400 mt-0.5">{o.batch_source || ""}</div>
                  </td>
                  <td>
                    <div class="flex flex-col gap-1">
                      <span class={cls("badge", STATUS_STYLE[o.status])}>{o.status_label}</span>
                      {o.is_overdue ? <span class="badge bg-rose-100 text-rose-700 border-rose-300 w-fit">已逾期</span> : null}
                      {o.has_evidence_conflict ? <span class="badge bg-orange-100 text-orange-700 border-orange-300 w-fit">证据冲突</span> : null}
                    </div>
                  </td>
                  <td>
                    {o.exception_summary.total > 0 ? (
                      <div class="space-y-0.5">
                        <div class="flex gap-1 flex-wrap">
                          {o.exception_summary.open > 0 && (
                            <span class="text-[10px] px-1.5 py-0.5 rounded bg-red-100 text-red-700">待处理 {o.exception_summary.open}</span>
                          )}
                          {o.exception_summary.processing > 0 && (
                            <span class="text-[10px] px-1.5 py-0.5 rounded bg-yellow-100 text-yellow-700">处理中 {o.exception_summary.processing}</span>
                          )}
                        </div>
                        <div class="text-[10px] text-gray-400 max-w-[160px] truncate">
                          {o.exception_summary.list?.[0]?.description || o.conflict_detail || ""}
                        </div>
                      </div>
                    ) : (
                      <span class="text-[11px] text-gray-300">无异常</span>
                    )}
                  </td>
                  <td class="text-xs text-gray-500 whitespace-nowrap">
                    {formatDate(o.create_time)}
                  </td>
                  <td>
                    <div class="flex items-center gap-1 flex-wrap">
                      <a href={`/orders/${o.id}`} class="text-xs text-blue-600 hover:underline">详情</a>
                      {role_ === "nurse" && ["pending_submit", "returned"].includes(o.status) && (
                        <>
                          <span class="text-gray-300">|</span>
                          <button class="text-xs text-green-600 hover:underline" onClick={() => submitOne(o.id)}>提交</button>
                        </>
                      )}
                      {role_ === "doctor" && ["doctor_processing", "resubmitted"].includes(o.status) && (
                        <>
                          <span class="text-gray-300">|</span>
                          <button class="text-xs text-green-600 hover:underline"
                            onClick={() => globalThis.location.href = `/orders/${o.id}?action=doctor_process`}>
                            处理
                          </button>
                        </>
                      )}
                      {role_ === "director" && ["doctor_approved", "director_reviewing"].includes(o.status) && (
                        <>
                          <span class="text-gray-300">|</span>
                          <button class="text-xs text-green-600 hover:underline"
                            onClick={() => globalThis.location.href = `/orders/${o.id}?action=director_review`}>
                            复核
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 分页 */}
        {totalPages.value > 1 && (
          <div class="flex items-center justify-between px-5 py-3 border-t border-gray-100">
            <div class="text-xs text-gray-500">共 {total.value} 条，第 {page.value} / {totalPages.value} 页</div>
            <div class="flex items-center gap-1">
              <button class="btn !py-1" disabled={page.value === 1} onClick={() => page.value = Math.max(1, page.value - 1)}>上一页</button>
              {Array.from({ length: Math.min(5, totalPages.value) }, (_, i) => {
                let p = i + 1;
                if (totalPages.value > 5 && page.value > 3) p = page.value - 2 + i;
                if (p > totalPages.value) return null;
                return (
                  <button key={p}
                    class={cls("btn !py-1", p === page.value && "btn-primary")}
                    onClick={() => (page.value = p)}>{p}</button>
                );
              })}
              <button class="btn !py-1" disabled={page.value === totalPages.value} onClick={() => page.value = Math.min(totalPages.value, page.value + 1)}>下一页</button>
            </div>
          </div>
        )}
      </div>

      {/* 新建弹窗 */}
      {showCreate.value && (
        <CreateOrderDialog onClose={() => (showCreate.value = false)}
          onSuccess={() => { showCreate.value = false; loadList(); loadStats(); }}
          batches={batches.value} userId={userId} userName={userName} />
      )}

      {/* 批量医生处理弹窗 */}
      {showBatchDialog.value === "doctor_process" && (
        <BatchDialog
          title={`批量审核 - 共 ${selectedIds.value.size} 条`}
          fields={[
            { k: "check_remark", label: "审核说明", type: "textarea", placeholder: "可选：统一的审核意见" },
          ]}
          onClose={() => (showBatchDialog.value = "")}
          onConfirm={(vals) => {
            // 此处逐条调用医生处理
            Promise.all(
              Array.from(selectedIds.value).map(id =>
                api(`/orders/${id}/doctor-process`, {
                  method: "POST",
                  body: JSON.stringify({
                    operator_id: userId, operator_name: userName,
                    evidence_checks: [], check_remark: vals.check_remark,
                  }),
                })
              )
            ).then(rs => {
              const ok = rs.filter(r => r.success).length;
              showToast(`批量处理完成：成功${ok}条，失败${rs.length - ok}条`);
              selectedIds.value = new Set();
              loadList(); loadStats();
              showBatchDialog.value = "";
            });
          }} />
      )}

      {/* 批量主任复核弹窗 */}
      {showBatchDialog.value === "director_review" && (
        <BatchDialog
          title={`批量复核 - 共 ${selectedIds.value.size} 条`}
          fields={[
            { k: "review_remark", label: "复核意见", type: "textarea", placeholder: "可选：主任复核说明" },
          ]}
          onClose={() => (showBatchDialog.value = "")}
          onConfirm={(vals) => {
            Promise.all(
              Array.from(selectedIds.value).map(id =>
                api(`/orders/${id}/director-review`, {
                  method: "POST",
                  body: JSON.stringify({
                    action: "approve", operator_id: userId, operator_name: userName,
                    review_remark: vals.review_remark,
                  }),
                })
              )
            ).then(rs => {
              const ok = rs.filter(r => r.success).length;
              showToast(`批量复核完成：通过${ok}条，失败${rs.length - ok}条`);
              selectedIds.value = new Set();
              loadList(); loadStats();
              showBatchDialog.value = "";
            });
          }} />
      )}

      {/* Toast */}
      {toast.value && (
        <div class="fixed top-4 left-1/2 -translate-x-1/2 bg-gray-800 text-white px-5 py-2.5 rounded-lg shadow-lg text-sm z-50 animate-[fadeIn_.2s]">
          {toast.value}
        </div>
      )}
    </div>
  );
}

// ============ 子组件：创建弹窗 ============
function CreateOrderDialog({
  onClose, onSuccess, batches, userId, userName,
}: { onClose: () => void; onSuccess: () => void; batches: any[]; userId: number; userName: string; }) {
  const form = useSignal<any>({
    resident_name: "", id_card: "", phone: "", address: "", age: "", gender: "男",
    doctor_id: "", doctor_name: "", sign_type: "家庭医生签约", sign_package: "基础包",
    start_date: "", end_date: "", batch_id: "", batch_source: "线下手工录入",
    evidences: [
      { evidence_type: "sign", status: "missing", file_name: "", remark: "" },
      { evidence_type: "service_plan", status: "missing", file_name: "", remark: "" },
      { evidence_type: "fulfillment", status: "missing", file_name: "", remark: "" },
    ],
  });
  const submitting = useSignal(false);

  const submit = async () => {
    const v = form.value;
    if (!v.resident_name || !v.id_card) { alert("请填写姓名和身份证号"); return; }
    submitting.value = true;
    const res = await api(`/orders`, {
      method: "POST",
      body: JSON.stringify({ ...v, operator_id: userId, operator_name: userName, operator_username: "nurse01" }),
    });
    submitting.value = false;
    if (res.success) { onSuccess(); } else { alert(res.message || "失败"); }
  };

  return (
    <DialogShell onClose={onClose} title="录入签约服务单" width="max-w-2xl">
      <div class="grid grid-cols-2 gap-3">
        <Field label="居民姓名 *"><input class="input" value={form.value.resident_name} onInput={(e) => (form.value = { ...form.value, resident_name: (e.target as HTMLInputElement).value })} /></Field>
        <Field label="身份证号 *"><input class="input" value={form.value.id_card} onInput={(e) => (form.value = { ...form.value, id_card: (e.target as HTMLInputElement).value })} /></Field>
        <Field label="手机号"><input class="input" value={form.value.phone} onInput={(e) => (form.value = { ...form.value, phone: (e.target as HTMLInputElement).value })} /></Field>
        <Field label="年龄/性别">
          <div class="flex gap-2">
            <input type="number" class="input" placeholder="年龄" value={form.value.age} onInput={(e) => (form.value = { ...form.value, age: (e.target as HTMLInputElement).value })} />
            <select class="input !w-28" value={form.value.gender} onChange={(e) => (form.value = { ...form.value, gender: (e.target as HTMLSelectElement).value })}>
              <option>男</option><option>女</option>
            </select>
          </div>
        </Field>
        <Field label="责任医生"><input class="input" value={form.value.doctor_name} onInput={(e) => (form.value = { ...form.value, doctor_name: (e.target as HTMLInputElement).value })} /></Field>
        <Field label="签约类型"><input class="input" value={form.value.sign_type} onInput={(e) => (form.value = { ...form.value, sign_type: (e.target as HTMLInputElement).value })} /></Field>
        <Field label="签约套餐" full>
          <select class="input" value={form.value.sign_package} onChange={(e) => (form.value = { ...form.value, sign_package: (e.target as HTMLSelectElement).value })}>
            <option>基础包</option><option>基础包+高血压包</option><option>基础包+糖尿病包</option>
            <option>基础包+慢病综合包</option><option>高端家庭医生包</option>
            <option>中青年健康管理包</option><option>居家养老+基础包</option>
            <option>居家病床+慢病综合包</option><option>基础包+肿瘤康复</option>
          </select>
        </Field>
        <Field label="详细地址" full><input class="input" value={form.value.address} onInput={(e) => (form.value = { ...form.value, address: (e.target as HTMLInputElement).value })} /></Field>
        <Field label="签约周期"><div class="flex gap-2 items-center">
          <input type="date" class="input" value={form.value.start_date} onInput={(e) => (form.value = { ...form.value, start_date: (e.target as HTMLInputElement).value })} />
          <span class="text-gray-400">至</span>
          <input type="date" class="input" value={form.value.end_date} onInput={(e) => (form.value = { ...form.value, end_date: (e.target as HTMLInputElement).value })} />
        </div></Field>
        <Field label="归属批次">
          <select class="input" value={form.value.batch_id} onChange={(e) => (form.value = { ...form.value, batch_id: (e.target as HTMLSelectElement).value })}>
            <option value="">不关联批次</option>
            {batches.map(b => <option key={b.id} value={b.id}>{b.batch_no}</option>)}
          </select>
        </Field>
      </div>

      <div class="divider" />
      <div class="text-sm font-medium text-gray-700 mb-2">📎 三段证据（可选上传标记）</div>
      <div class="space-y-2">
        {form.value.evidences.map((e: any, i: number) => (
          <div key={i} class="flex items-center gap-3 p-2.5 bg-gray-50 rounded-lg border border-gray-100">
            <div class="w-28 text-sm text-gray-600">
              {({ sign: "📝 签约表", service_plan: "📋 服务计划", fulfillment: "✅ 履约确认" } as any)[e.evidence_type]}
            </div>
            <select class="input !w-28" value={e.status} onChange={(ev) => {
              const arr = [...form.value.evidences];
              arr[i] = { ...e, status: (ev.target as HTMLSelectElement).value };
              form.value = { ...form.value, evidences: arr };
            }}>
              <option value="missing">缺失</option>
              <option value="uploaded">已上传</option>
              <option value="verified">已核验</option>
            </select>
            <input class="input flex-1" placeholder="文件名（模拟）" value={e.file_name}
              onInput={(ev) => {
                const arr = [...form.value.evidences];
                arr[i] = { ...e, file_name: (ev.target as HTMLInputElement).value };
                form.value = { ...form.value, evidences: arr };
              }} />
          </div>
        ))}
      </div>

      <div class="flex justify-end gap-2 mt-5 pt-4 border-t border-gray-100">
        <button class="btn" onClick={onClose}>取消</button>
        <button class="btn btn-primary" disabled={submitting.value} onClick={submit}>
          {submitting.value ? "保存中..." : "保存为【待提交】"}
        </button>
      </div>
    </DialogShell>
  );
}

// ============ 通用弹窗壳 ============
export function DialogShell({ children, onClose, title, width = "max-w-lg" }:
  { children: preact.ComponentChildren; onClose: () => void; title: string; width?: string }) {
  return (
    <div class="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div class={`bg-white rounded-xl shadow-2xl w-full ${width} max-h-[90vh] overflow-y-auto`}
        onClick={(e) => e.stopPropagation()}>
        <div class="flex items-center justify-between px-5 py-3.5 border-b border-gray-100 sticky top-0 bg-white z-10">
          <div class="font-semibold text-gray-800">{title}</div>
          <button onClick={onClose} class="text-gray-400 hover:text-gray-600 w-8 h-8 flex items-center justify-center rounded hover:bg-gray-100">✕</button>
        </div>
        <div class="p-5">{children}</div>
      </div>
    </div>
  );
}

function Field({ label, children, full }: { label: string; children: preact.ComponentChildren; full?: boolean }) {
  return (
    <div class={full ? "col-span-2" : ""}>
      <label class="block text-xs font-medium text-gray-600 mb-1">{label}</label>
      {children}
    </div>
  );
}

// ============ 批量处理弹窗 ============
function BatchDialog({ title, fields, onClose, onConfirm }: {
  title: string; fields: { k: string; label: string; type?: string; placeholder?: string; }[];
  onClose: () => void; onConfirm: (vals: Record<string, string>) => void;
}) {
  const vals = useSignal<Record<string, string>>({});
  return (
    <DialogShell onClose={onClose} title={title}>
      <div class="space-y-3">
        {fields.map(f => (
          <Field key={f.k} label={f.label} full>
            {f.type === "textarea" ? (
              <textarea class="textarea min-h-[80px]" placeholder={f.placeholder}
                onInput={(e) => (vals.value[f.k] = (e.target as HTMLTextAreaElement).value)} />
            ) : (
              <input class="input" placeholder={f.placeholder}
                onInput={(e) => (vals.value[f.k] = (e.target as HTMLInputElement).value)} />
            )}
          </Field>
        ))}
      </div>
      <div class="flex justify-end gap-2 mt-5 pt-4 border-t border-gray-100">
        <button class="btn" onClick={onClose}>取消</button>
        <button class="btn btn-success" onClick={() => onConfirm(vals.value)}>确认执行</button>
      </div>
    </DialogShell>
  );
}
