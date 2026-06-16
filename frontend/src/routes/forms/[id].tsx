import { A, useNavigate, useParams } from "@solidjs/router";
import { createSignal, For, onMount } from "solid-js";
import {
  apiGet,
  apiPost,
  Attachment,
  ExceptionReason,
  FormDetail,
  getCurrentUser,
  ProcessRecord,
  roleLabel,
  statusBadge,
  stageBadge,
  User,
} from "~/lib/api";

export default function FormDetail() {
  const params = useParams();
  const nav = useNavigate();
  const user = getCurrentUser();

  const [form, setForm] = createSignal<FormDetail | null>(null);
  const [users, setUsers] = createSignal<User[]>([]);
  const [error, setError] = createSignal("");
  const [info, setInfo] = createSignal("");
  const [loading, setLoading] = createSignal(false);

  const [action, setAction] = createSignal("");
  const [remark, setRemark] = createSignal("");
  const [nextHandler, setNextHandler] = createSignal("");
  const [note, setNote] = createSignal("");

  const [fileCategory, setFileCategory] = createSignal("temperature_record");
  const [uploadFile, setUploadFile] = createSignal<File | null>(null);

  onMount(async () => {
    if (!user) nav("/login");
    await load();
    try {
      setUsers(await apiGet<User[]>("/users"));
    } catch {}
  });

  async function load() {
    try {
      const data = await apiGet<FormDetail>(`/forms/${params.id}`);
      setForm(data);
    } catch (e: any) {
      setError(e?.message || "加载失败");
    }
  }

  function availableActions(): string[] {
    const f = form();
    if (!f || !user) return [];
    const s = f.stage;
    const r = user.role;
    const map: Record<string, Record<string, string[]>> = {
      待办理: {
        pharmacist: ["退回补正", "办理"],
        inspector: ["退回补正", "补正", "办理"],
      },
      已办理: {
        regional_manager: ["复核"],
        inspector: ["复核"],
      },
      已复核: {
        regional_manager: ["归档"],
        inspector: ["归档"],
      },
    };
    const baseActions = map[s]?.[r] || [];
    if (f.status === "已退回" && r === "store_clerk") {
      baseActions.push("补正");
    }
    if ((f.status === "待提交" || f.status === "重新提交") && r === "pharmacist") {
      if (!baseActions.includes("退回补正")) baseActions.push("退回补正");
    }
    return baseActions;
  }

  async function handleAction() {
    if (!action()) {
      setError("请选择操作");
      return;
    }
    setLoading(true);
    setError("");
    setInfo("");
    try {
      const res = await apiPost(`/forms/${params.id}/action`, {
        action: action(),
        remark: remark(),
        next_handler: nextHandler() || undefined,
      });
      const handlerInfo = (res as any).next_handler_name
        ? `，下一处理人：${(res as any).next_handler_name}`
        : "";
      const stageInfo = (res as any).stage
        ? `，办理阶段：${(res as any).stage}`
        : "";
      setInfo(`操作成功，状态：${(res as any).status}${stageInfo}${handlerInfo}`);
      setAction("");
      setRemark("");
      setNextHandler("");
      await load();
    } catch (e: any) {
      setError(`[${e?.type || "错误"}] ${e?.message || "操作失败"}`);
    } finally {
      setLoading(false);
    }
  }

  async function handleAddNote() {
    if (!note()) {
      setError("备注内容不能为空");
      return;
    }
    try {
      await apiPost(`/forms/${params.id}/notes`, { note: note() });
      setNote("");
      setInfo("备注已添加");
      await load();
    } catch (e: any) {
      setError(e?.message || "添加失败");
    }
  }

  async function handleUpload() {
    if (!uploadFile()) {
      setError("请选择文件");
      return;
    }
    const fd = new FormData();
    fd.append("file", uploadFile()!);
    fd.append("form_id", params.id);
    fd.append("category", fileCategory());
    setLoading(true);
    try {
      await apiPost("/upload", fd);
      setUploadFile(null);
      setInfo("附件上传成功");
      await load();
    } catch (e: any) {
      setError(e?.message || "上传失败");
    } finally {
      setLoading(false);
    }
  }

  const attachmentLabels: Record<string, string> = {
    temperature_record: "温控记录",
    drug_record: "冷链药品台账",
    disposal_record: "异常处置记录",
    other: "其他",
  };

  return (
    <div class="space-y-4">
      <div class="flex items-center justify-between">
        <h2 class="text-xl font-bold">
          巡检单详情 <span class="text-sm font-normal text-slate-500">{form()?.form_no}</span>
        </h2>
        <A href="/forms" class="btn btn-secondary">← 返回列表</A>
      </div>

      {error() && <div class="alert alert-error">{error()}</div>}
      {info() && <div class="alert alert-info">{info()}</div>}

      {form() && (
        <div class="card">
          <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <div class="text-xs text-slate-500">门店</div>
              <div class="font-medium">{form()!.store}</div>
            </div>
            <div>
              <div class="text-xs text-slate-500">巡检日期</div>
              <div class="font-medium">{form()!.inspection_date}</div>
            </div>
            <div>
              <div class="text-xs text-slate-500">状态（三态）</div>
              <div>
                <span class={`badge ${statusBadge(form()!.status)}`}>{form()!.status}</span>
                {form()!.is_overdue === 1 && <span class="ml-1 badge badge-returned">逾期</span>}
              </div>
            </div>
            <div>
              <div class="text-xs text-slate-500">办理阶段</div>
              <div>
                <span class={`badge ${stageBadge(form()!.stage)}`}>{form()!.stage}</span>
              </div>
            </div>
            <div>
              <div class="text-xs text-slate-500">药品名称</div>
              <div class="font-medium">{form()!.drug_name}</div>
            </div>
            <div>
              <div class="text-xs text-slate-500">药品批次</div>
              <div class="font-mono text-sm">{form()!.drug_batch}</div>
            </div>
            <div>
              <div class="text-xs text-slate-500">温度 / 湿度</div>
              <div>
                <span class={form()!.temperature < 2 || form()!.temperature > 8 ? "text-red-600 font-bold" : ""}>
                  {form()!.temperature.toFixed(1)}℃
                </span>
                <span class="text-slate-500 ml-2">
                  {form()!.humidity?.toFixed(1) || "-"}%
                </span>
              </div>
            </div>
            <div>
              <div class="text-xs text-slate-500">当前处理人</div>
              <div>{form()!.current_handler_name || form()!.current_handler}</div>
            </div>
            <div>
              <div class="text-xs text-slate-500">下一处理人</div>
              <div>{form()!.next_handler_name || form()!.next_handler || "-"}</div>
            </div>
            <div>
              <div class="text-xs text-slate-500">期限</div>
              <div>{form()!.deadline_at || "-"}</div>
            </div>
            {form()!.abnormal_reason && (
              <div class="md:col-span-3">
                <div class="text-xs text-red-600">异常原因</div>
                <div class="text-red-700">{form()!.abnormal_reason}</div>
              </div>
            )}
            {form()!.exception_note && (
              <div class="md:col-span-3">
                <div class="text-xs text-amber-600">异常备注</div>
                <div class="text-amber-700">{form()!.exception_note}</div>
              </div>
            )}
          </div>
        </div>
      )}

      {availableActions().length > 0 && (
        <div class="card border-cyan-300 bg-cyan-50">
          <h3 class="font-bold mb-3">办理动作</h3>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label class="label">选择操作</label>
              <select class="input" value={action()} onInput={(e) => setAction(e.target.value)}>
                <option value="">-- 请选择 --</option>
                <For each={availableActions()}>{(a) => <option value={a}>{a}</option>}</For>
              </select>
            </div>
            {(action() === "办理") && (
              <div>
                <label class="label">下一处理人（区域经理）</label>
                <select class="input" value={nextHandler()} onInput={(e) => setNextHandler(e.target.value)}>
                  <option value="">自动分配</option>
                  <For each={users().filter(u => u.role === "regional_manager")}>
                    {(u) => <option value={u.username}>{u.name}（{roleLabel(u.role)}）</option>}
                  </For>
                </select>
              </div>
            )}
            <div class="md:col-span-2">
              <label class="label">备注/说明</label>
              <input class="input" value={remark()} onInput={(e) => setRemark(e.target.value)} placeholder="（退回补正时必填说明原因）" />
            </div>
            <div class="md:col-span-2">
              <button class="btn btn-primary" onClick={handleAction} disabled={loading()}>
                {loading() ? "处理中..." : "执行操作"}
              </button>
              <span class="ml-3 text-xs text-slate-500">
                操作前会自动校验：权限、当前状态、必填附件（温控记录/药品台账）、超温时是否有异常处置记录
              </span>
            </div>
          </div>
        </div>
      )}

      <div class="card">
        <div class="flex items-center justify-between mb-3">
          <h3 class="font-bold">附件（冷链药品 → 温控记录 → 异常处置）</h3>
        </div>
        <div class="space-y-2 mb-4">
          <For each={form()?.attachments || []} fallback={<div class="text-slate-400 text-sm">暂无附件</div>}>
            {(a: Attachment) => (
              <div class="flex items-center justify-between bg-slate-50 px-3 py-2 rounded">
                <div>
                  <span class="badge badge-pending mr-2">{attachmentLabels[a.category] || a.category}</span>
                  <span class="text-sm">{a.file_name}</span>
                  <span class="ml-3 text-xs text-slate-400">{a.uploaded_at}</span>
                </div>
              </div>
            )}
          </For>
        </div>

        <div class="border-t pt-4 grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label class="label">附件类别</label>
            <select class="input" value={fileCategory()} onInput={(e) => setFileCategory(e.target.value)}>
              <option value="temperature_record">温控记录</option>
              <option value="drug_record">冷链药品台账</option>
              <option value="disposal_record">异常处置记录</option>
              <option value="other">其他</option>
            </select>
          </div>
          <div>
            <label class="label">选择文件</label>
            <input type="file" class="input" onChange={(e) => setUploadFile(e.target.files?.[0] || null)} />
          </div>
          <div class="flex items-end">
            <button class="btn btn-secondary" onClick={handleUpload} disabled={loading()}>
              {loading() ? "上传中..." : "上传附件"}
            </button>
          </div>
        </div>
      </div>

      <div class="card">
        <h3 class="font-bold mb-3">处理记录</h3>
        <div class="space-y-2">
          <For each={form()?.process_records || []}>
            {(r: ProcessRecord) => (
              <div class="border-l-2 border-cyan-400 pl-3 py-1">
                <div class="text-sm">
                  <span class="badge badge-pending">{r.action}</span>
                  <span class="ml-2 text-slate-600">{r.from_status}</span>
                  <span class="mx-1 text-slate-400">→</span>
                  <span class={`badge ${statusBadge(r.to_status)}`}>{r.to_status}</span>
                  <span class="ml-3 text-slate-500 text-xs">
                    {r.operator_name || r.operator}（{roleLabel(r.operator_role)}）· {r.created_at}
                  </span>
                </div>
                {r.remark && <div class="text-sm text-slate-600 mt-1">备注：{r.remark}</div>}
              </div>
            )}
          </For>
        </div>
      </div>

      <div class="card">
        <h3 class="font-bold mb-3">审计备注</h3>
        <div class="space-y-2 mb-4">
          <For each={form()?.audit_notes || []} fallback={<div class="text-slate-400 text-sm">暂无备注</div>}>
            {(n) => (
              <div class="bg-slate-50 px-3 py-2 rounded">
                <div class="text-sm">
                  <span class="font-medium">{n.author_name || n.author}</span>
                  <span class="ml-2 text-xs text-slate-500">{roleLabel(n.author_role)} · {n.created_at}</span>
                </div>
                <div class="text-sm text-slate-700 mt-1">{n.note}</div>
              </div>
            )}
          </For>
        </div>
        <div class="flex gap-2">
          <input class="input flex-1" value={note()} onInput={(e) => setNote(e.target.value)} placeholder="添加审计备注..." />
          <button class="btn btn-primary" onClick={handleAddNote}>添加</button>
        </div>
      </div>

      {form()?.exceptions && form()!.exceptions.length > 0 && (
        <div class="card border-red-200 bg-red-50">
          <h3 class="font-bold mb-3 text-red-700">异常原因（材料/权限/时限/状态）</h3>
          <div class="space-y-2">
            <For each={form()!.exceptions}>
              {(e: ExceptionReason) => (
                <div class="bg-white rounded px-3 py-2">
                  <span class="badge badge-returned mr-2">{e.reason_type}</span>
                  <span class="text-sm">{e.description}</span>
                  <span class="ml-3 text-xs text-slate-400">{e.created_at}</span>
                </div>
              )}
            </For>
          </div>
        </div>
      )}
    </div>
  );
}
