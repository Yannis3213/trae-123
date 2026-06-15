import { useSignal, useComputed } from "@preact/signals";
import { useEffect } from "preact/hooks";
import {
  api, STATUS_STYLE, EVIDENCE_STATUS_LABEL, EVIDENCE_STATUS_STYLE,
  cls, formatDate, ROLE_LABEL, addApiErrorHandler
} from "../utils/api.ts";
import { DialogShell } from "./OrdersListIsland.tsx";
import { User } from "./LayoutIsland.tsx";

interface Props { user: User; orderId: string; }

export default function DetailIsland({ user, orderId }: Props) {
  const loading = useSignal(true);
  const data = useSignal<any>(null);
  const toast = useSignal("");
  const tab = useSignal<"base" | "evidence" | "ops" | "ledger" | "exception">("base");
  const preAction = useSignal<string | null>(null);

  const load = async () => {
    loading.value = true;
    const res = await api<any>(`/orders/${orderId}`);
    loading.value = false;
    if (res.success && res.data) {
      data.value = res.data;
      const sp = new URLSearchParams(globalThis.location.search);
      const act = sp.get("action");
      if (act) {
        setTimeout(() => (preAction.value = act), 300);
      }
    } else if (res.code === 40302 || res.message?.includes('无数据访问权限')) {
      showToast(res.message || '无权限查看该签约服务单', false);
      setTimeout(() => {
        if (globalThis.location) globalThis.location.href = '/';
      }, 1500);
    }
  };

  useEffect(() => { load(); }, [orderId]);

  useEffect(() => {
    const unsub = addApiErrorHandler((status, code, message) => {
      if (status === 403) {
        showToast(message || '无操作权限', false);
      }
    });
    return () => unsub();
  }, []);

  const showToast = (msg: string, ok = true) => {
    toast.value = (ok ? "✅ " : "❌ ") + msg;
    setTimeout(() => (toast.value = ""), 2500);
  };

  const d = data.value;
  const p = d?.permissions || {};

  const canSubmit = !!p.can_submit;
  const canCorrect = !!p.can_correct;
  const canDoctorProcess = !!p.can_doctor_process;
  const canDoctorReturn = !!p.can_doctor_return;
  const canDirectorReview = !!p.can_director_review;
  const canDirectorReturn = !!p.can_director_return;
  const canReturn = canDoctorReturn || canDirectorReturn;
  const canUpdateEvidence = !!p.can_update_evidence;
  const canResolveException = !!p.can_resolve_exception;

  const submitOrder = async () => {
    if (!confirm("确定提交该签约服务单至下一环节？")) return;
    const res = await api(`/orders/${orderId}/submit`, {
      method: "POST",
    });
    showToast(res.message || "提交成功", res.success);
    if (res.success) load();
  };

  // ==================== 渲染 ====================
  if (loading.value && !d) return (
    <div class="card p-10 text-center text-gray-400 text-sm">加载中...</div>
  );

  if (!d) return (
    <div class="card p-10 text-center">
      <div class="text-red-500 mb-2">未找到签约服务单</div>
      <a href="/" class="text-blue-600 text-sm">← 返回列表</a>
    </div>
  );

  return (
    <div class="space-y-4">
      {/* 面包屑 + 标题 */}
      <div class="flex items-center justify-between flex-wrap gap-2">
        <div>
          <a href="/" class="text-xs text-gray-500 hover:text-blue-600">← 返回列表</a>
          <div class="flex items-center gap-3 mt-1">
            <h1 class="text-lg font-bold text-gray-800">签约服务单详情</h1>
            <span class="text-xs font-mono text-gray-400">{d.order_no}</span>
            <span class={cls("badge", STATUS_STYLE[d.status])}>{d.status_label}</span>
            {d.is_overdue ? <span class="badge bg-rose-100 text-rose-700 border-rose-300">已逾期</span> : null}
            {d.has_evidence_conflict ? <span class="badge bg-orange-100 text-orange-700 border-orange-300">证据冲突</span> : null}
          </div>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          {canSubmit && <button class="btn btn-success" onClick={submitOrder}>📤 提交</button>}
          {canCorrect && <button class="btn btn-primary" onClick={() => (preAction.value = "correct")}>✏️ 补正</button>}
          {canDoctorProcess && <button class="btn btn-success" onClick={() => (preAction.value = "doctor_process")}>⚕️ 全科医生处理</button>}
          {canReturn && <button class="btn btn-danger" onClick={() => (preAction.value = "return")}>↩️ 退回</button>}
          {canDirectorReview && (
            <>
              <button class="btn btn-danger" onClick={() => (preAction.value = "return")}>↩️ 退回补正</button>
              <button class="btn btn-success" onClick={() => (preAction.value = "director_review")}>✅ 复核通过</button>
            </>
          )}
        </div>
      </div>

      {/* 流程时间线 */}
      <div class="card p-5">
        <div class="text-sm font-medium text-gray-700 mb-3">📊 主流程状态流转（家庭医生签约 → 服务计划 → 履约确认）</div>
        <div class="grid grid-cols-4 gap-3">
          {[
            { k: "nurse", label: "导诊护士录入/补正", sub: "提交", done: !!d.submit_time, time: d.submit_time || d.create_time, icon: "👩‍⚕️" },
            { k: "doctor", label: "全科医生办理", sub: "审核三段证据", done: !!d.doctor_process_time, time: d.doctor_process_time, icon: "⚕️" },
            { k: "director", label: "医务科主任复核", sub: "最终确认", done: !!d.director_review_time, time: d.director_review_time, icon: "🎖️" },
            { k: "done", label: "完成归档", sub: "签约服务单生效", done: d.status === "completed" || d.status === "director_approved", time: d.complete_time, icon: "✅" },
          ].map((s, i) => {
            const active = d.queue_status === s.k || (s.k === "done" && s.done);
            return (
              <div key={s.k} class="relative">
                <div class={cls(
                  "rounded-xl border p-3 transition",
                  s.done ? "bg-emerald-50 border-emerald-200" : active ? "bg-blue-50 border-blue-300 ring-2 ring-blue-100" : "bg-gray-50 border-gray-200"
                )}>
                  <div class="flex items-center gap-2 mb-1">
                    <div class={cls(
                      "w-8 h-8 rounded-full flex items-center justify-center text-sm",
                      s.done ? "bg-emerald-500 text-white" : active ? "bg-blue-500 text-white" : "bg-gray-300 text-white"
                    )}>{s.icon}</div>
                    <div>
                      <div class={cls("text-sm font-medium", s.done ? "text-emerald-700" : active ? "text-blue-700" : "text-gray-500")}>{s.label}</div>
                      <div class="text-[11px] text-gray-400">{s.sub}</div>
                    </div>
                  </div>
                  <div class="text-[11px] text-gray-400 mt-2 pl-10">{formatDate(s.time)}</div>
                </div>
                {i < 3 && (
                  <div class={cls(
                    "absolute top-1/2 -right-1.5 -translate-y-1/2 w-3 h-0.5",
                    s.done ? "bg-emerald-300" : "bg-gray-300"
                  )} />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Tab 内容 */}
      <div class="card">
        <div class="flex items-center gap-0 border-b border-gray-100 px-5">
          {[
            { k: "base", label: "📄 基本信息" },
            { k: "evidence", label: `🖼️ 三段证据${d.evidences?.filter((e: any) => e.status === "missing" || e.status === "conflict").length ? ` (${d.evidences.filter((e: any) => e.status === "missing" || e.status === "conflict").length})` : ""}` },
            { k: "exception", label: `⚠️ 异常记录${d.exceptions?.length ? ` (${d.exceptions.length})` : ""}` },
            { k: "ops", label: `📝 操作日志${d.operations?.length ? ` (${d.operations.length})` : ""}` },
            { k: "ledger", label: `📒 线下台账${d.ledger?.length ? ` (${d.ledger.length})` : ""}` },
          ].map(t => (
            <div key={t.k} class={cls("tab", tab.value === t.k && "active")} onClick={() => (tab.value = t.k as any)}>
              {t.label}
            </div>
          ))}
        </div>

        <div class="p-5">
          {tab.value === "base" && <BaseTab d={d} />}
          {tab.value === "evidence" && <EvidenceTab d={d} onChange={load} canUpdate={canUpdateEvidence} userRole={user.role} />}
          {tab.value === "exception" && <ExceptionTab d={d} onChange={load} canResolve={canResolveException} userRole={user.role} />}
          {tab.value === "ops" && <OpsTab d={d} />}
          {tab.value === "ledger" && <LedgerTab d={d} />}
        </div>
      </div>

      {/* 各类操作弹窗 */}
      {preAction.value === "correct" && (
        <CorrectDialog d={d} onClose={() => (preAction.value = null)}
          onSuccess={() => { showToast("补正成功"); preAction.value = null; load(); }} />
      )}
      {preAction.value === "return" && (
        <ReturnDialog d={d} role={user.role} onClose={() => (preAction.value = null)}
          onSuccess={() => { showToast("退回成功"); preAction.value = null; load(); }} />
      )}
      {preAction.value === "doctor_process" && (
        <DoctorProcessDialog d={d} onClose={() => (preAction.value = null)}
          onSuccess={() => { showToast("全科医生处理完成，已提交主任复核"); preAction.value = null; load(); }} />
      )}
      {preAction.value === "director_review" && (
        <DirectorReviewDialog d={d} onClose={() => (preAction.value = null)}
          onSuccess={() => { showToast("医务科主任复核通过"); preAction.value = null; load(); }} />
      )}

      {/* Toast */}
      {toast.value && (
        <div class="fixed top-4 left-1/2 -translate-x-1/2 bg-gray-800 text-white px-5 py-2.5 rounded-lg shadow-lg text-sm z-50">
          {toast.value}
        </div>
      )}
    </div>
  );
}

// ============ 基本信息 ============
function BaseTab({ d }: { d: any }) {
  const item = (label: string, val: any, span = 1) => (
    <div class={span > 1 ? `col-span-${span}` : ""}>
      <div class="text-[11px] text-gray-400 mb-0.5">{label}</div>
      <div class="text-sm text-gray-700">{val || <span class="text-gray-300">-</span>}</div>
    </div>
  );

  return (
    <div class="space-y-4">
      <section>
        <div class="text-xs font-semibold text-gray-500 mb-2 pb-1 border-b border-gray-100">居民信息</div>
        <div class="grid grid-cols-4 gap-4">
          {item("姓名", d.resident_name)}
          {item("性别 / 年龄", `${d.gender || '-'} / ${d.age || '-'}岁`)}
          {item("身份证号", <span class="font-mono">{d.id_card}</span>)}
          {item("联系电话", d.phone)}
          {item("居住地址", d.address, 2)}
          {item("责任医生", d.doctor_name || "-")}
          {item("所属科室", "全科医学科")}
        </div>
      </section>

      <section>
        <div class="text-xs font-semibold text-gray-500 mb-2 pb-1 border-b border-gray-100">签约信息</div>
        <div class="grid grid-cols-4 gap-4">
          {item("签约类型", d.sign_type)}
          {item("签约套餐", <span class="font-medium text-blue-700">{d.sign_package}</span>)}
          {item("签约周期", `${d.start_date?.slice(0, 10) || '-'} ~ ${d.end_date?.slice(0, 10) || '-'}`)}
          {item("批次/来源", `${d.batch_no || '-'} / ${d.batch_source || ''}`)}
          {item("提交时间", formatDate(d.submit_time))}
          {item("医生处理", formatDate(d.doctor_process_time))}
          {item("主任复核", formatDate(d.director_review_time))}
          {item("完成时间", formatDate(d.complete_time))}
        </div>
      </section>

      {d.conflict_detail && (
        <section class="p-3 bg-orange-50 border border-orange-200 rounded-lg">
          <div class="text-xs font-semibold text-orange-700 mb-1">⚠️ 状态冲突说明</div>
          <div class="text-sm text-orange-800">{d.conflict_detail}</div>
        </section>
      )}
    </div>
  );
}

// ============ 三段证据 ============
function EvidenceTab({ d, onChange, canUpdate, userRole }:
  { d: any; onChange: () => void; canUpdate: boolean; userRole: string }) {
  const types = [
    { k: "sign", label: "第一段：家庭医生签约", icon: "📝", color: "blue" },
    { k: "service_plan", label: "第二段：服务计划", icon: "📋", color: "indigo" },
    { k: "fulfillment", label: "第三段：履约确认", icon: "✅", color: "emerald" },
  ];

  const updatingId = useSignal<number | null>(null);
  const updateForm = useSignal<any>({});

  const openUpdate = (ev: any) => {
    updatingId.value = ev.id;
    updateForm.value = {
      status: ev.status, file_name: ev.file_name || "", remark: ev.remark || "",
      evidence_type: ev.evidence_type,
    };
  };

  const doUpdate = async () => {
    const res = await api(`/evidences/${updatingId.value}`, {
      method: "POST",
      body: JSON.stringify({
        ...updateForm.value,
        log_order_id: d.id,
      }),
    });
    if (res.success) { updatingId.value = null; onChange(); }
    else alert(res.message || "失败");
  };

  return (
    <div class="space-y-4">
      {types.map(t => {
        const ev = d.evidences.find((e: any) => e.evidence_type === t.k);
        if (!ev) return null;
        return (
          <div key={t.k} class={`border rounded-xl overflow-hidden ${
            ev.status === "rejected" ? "border-red-200 bg-red-50/30"
              : ev.status === "missing" ? "border-gray-200 bg-gray-50/50"
              : ev.status === "conflict" ? "border-orange-200 bg-orange-50/40"
              : "border-gray-200"
          }`}>
            <div class="flex items-center justify-between px-4 py-3 bg-white/70 border-b border-gray-100">
              <div class="flex items-center gap-2">
                <div class={`w-9 h-9 rounded-lg bg-${t.color}-100 text-${t.color}-600 flex items-center justify-center`}>
                  {t.icon}
                </div>
                <div>
                  <div class="font-medium text-gray-800 text-sm">{t.label}</div>
                  <div class="text-[11px] text-gray-400">
                    {ev.verified_time ? `核验于 ${formatDate(ev.verified_time)}` : ev.uploaded_time ? `上传于 ${formatDate(ev.uploaded_time)}` : "尚未上传"}
                  </div>
                </div>
              </div>
              <div class="flex items-center gap-2">
                <span class={cls("badge", EVIDENCE_STATUS_STYLE[ev.status])}>{ev.status_label}</span>
                {canUpdate && (
                  <button class="btn !py-1 text-xs" onClick={() => openUpdate(ev)}>
                    {userRole === "nurse" ? "更新上传" : userRole === "doctor" ? "核验" : "查看/批注"}
                  </button>
                )}
              </div>
            </div>

            <div class="p-4 grid grid-cols-3 gap-4 text-sm">
              <div>
                <div class="text-[11px] text-gray-400 mb-0.5">文件名</div>
                <div class="text-gray-700 font-mono text-xs">{ev.file_name || <span class="text-gray-300">(未上传)</span>}</div>
              </div>
              <div>
                <div class="text-[11px] text-gray-400 mb-0.5">核验结果</div>
                <div class="text-gray-700">
                  {ev.verified_result === "pass" ? <span class="text-green-600">✅ 通过</span>
                    : ev.verified_result === "reject" ? <span class="text-red-600">❌ 驳回</span>
                    : ev.verified_result === "pending" ? <span class="text-orange-600">⏳ 待复核</span>
                    : <span class="text-gray-400">-</span>}
                </div>
              </div>
              <div>
                <div class="text-[11px] text-gray-400 mb-0.5">备注</div>
                <div class="text-gray-700 text-xs">{ev.remark || "-"}</div>
              </div>
            </div>

            {ev.status === "rejected" && (
              <div class="mx-4 mb-4 p-2.5 bg-red-100/60 rounded-lg border border-red-200 text-xs text-red-700">
                ❌ 驳回原因：{ev.remark || "请按规范补齐材料"}
              </div>
            )}
            {ev.status === "conflict" && (
              <div class="mx-4 mb-4 p-2.5 bg-orange-100/60 rounded-lg border border-orange-200 text-xs text-orange-700">
                ⚠️ 冲突提示：{ev.remark || "存在证据冲突，待人工复核"}
              </div>
            )}
          </div>
        );
      })}

      {updatingId.value !== null && (
        <DialogShell onClose={() => (updatingId.value = null)} title="更新证据信息">
          <div class="space-y-3">
            <div>
              <label class="block text-xs font-medium text-gray-600 mb-1">状态</label>
              <select class="input" value={updateForm.value.status}
                onChange={(e) => (updateForm.value = { ...updateForm.value, status: (e.target as HTMLSelectElement).value })}>
                <option value="missing">缺失</option>
                <option value="uploaded">已上传</option>
                <option value="verified">已核验通过</option>
                <option value="rejected">驳回</option>
                {userRole === "doctor" && <option value="conflict">冲突(待复核)</option>}
              </select>
            </div>
            <div>
              <label class="block text-xs font-medium text-gray-600 mb-1">文件名（模拟）</label>
              <input class="input" value={updateForm.value.file_name}
                onInput={(e) => (updateForm.value = { ...updateForm.value, file_name: (e.target as HTMLInputElement).value })}
                placeholder={`${d.resident_name}_${({ sign: "签约表", service_plan: "服务计划", fulfillment: "履约确认" } as any)[updateForm.value.evidence_type]}.pdf`} />
            </div>
            <div>
              <label class="block text-xs font-medium text-gray-600 mb-1">备注 / 核验意见</label>
              <textarea class="textarea min-h-[80px]" value={updateForm.value.remark}
                onInput={(e) => (updateForm.value = { ...updateForm.value, remark: (e.target as HTMLTextAreaElement).value })}
                placeholder={userRole === "nurse" ? "补正说明..." : userRole === "doctor" ? "核验意见/驳回原因..." : "批注意见..."} />
            </div>
          </div>
          <div class="flex justify-end gap-2 mt-5 pt-4 border-t border-gray-100">
            <button class="btn" onClick={() => (updatingId.value = null)}>取消</button>
            <button class="btn btn-primary" onClick={doUpdate}>保存</button>
          </div>
        </DialogShell>
      )}
    </div>
  );
}

// ============ 异常记录 ============
function ExceptionTab({ d, onChange, canResolve, userRole }:
  { d: any; onChange: () => void; canResolve: boolean; userRole: string }) {
  const resolveId = useSignal<number | null>(null);
  const resText = useSignal("");

  const doResolve = async () => {
    const res = await api(`/exceptions/${resolveId.value}/resolve`, {
      method: "POST",
      body: JSON.stringify({ resolution: resText.value }),
    });
    if (res.success) { resolveId.value = null; onChange(); }
    else alert(res.message || "失败");
  };

  if (!d.exceptions?.length) return (
    <div class="text-center py-10 text-sm text-gray-400">✨ 该签约服务单暂无异常记录</div>
  );

  const SEV_COLOR: Record<string, string> = {
    high: "bg-red-100 text-red-700 border-red-200",
    medium: "bg-orange-100 text-orange-700 border-orange-200",
    low: "bg-yellow-100 text-yellow-700 border-yellow-200",
  };
  const ST_COLOR: Record<string, string> = {
    open: "bg-red-50 text-red-600",
    processing: "bg-yellow-50 text-yellow-700",
    resolved: "bg-green-50 text-green-700",
    closed: "bg-gray-100 text-gray-600",
  };
  const ST_LABEL: Record<string, string> = { open: "待处理", processing: "处理中", resolved: "已解决", closed: "已关闭" };

  return (
    <div class="space-y-2">
      {d.exceptions.map((e: any) => (
        <div key={e.id} class="border border-gray-100 rounded-xl p-4 hover:shadow-sm transition">
          <div class="flex items-start justify-between gap-4">
            <div class="flex-1">
              <div class="flex items-center gap-2 mb-1 flex-wrap">
                <span class={cls("badge", SEV_COLOR[e.severity])}>
                  <span class="mr-1">{{ high: "🔴", medium: "🟠", low: "🟡" }[e.severity]}</span>
                  {e.severity_label} · {e.type_label}
                </span>
                <span class={cls("badge", ST_COLOR[e.status])}>{ST_LABEL[e.status]}</span>
              </div>
              <div class="text-sm text-gray-700 mt-1.5">{e.description}</div>
              {e.resolution && (
                <div class="mt-2 text-xs text-green-700 bg-green-50/50 border border-green-100 rounded p-2">
                  ✅ 处理方案：{e.resolution}
                  <span class="text-gray-400 ml-2">@ {formatDate(e.resolve_time)}</span>
                </div>
              )}
              <div class="text-[11px] text-gray-400 mt-2">
                创建于 {formatDate(e.create_time)}
                {e.handler_role ? ` · 处理人: ${ROLE_LABEL[e.handler_role]}` : ""}
              </div>
            </div>
            {canResolve && (e.status === "open" || e.status === "processing") && (
              <button class="btn btn-success !py-1 text-xs" onClick={() => { resolveId.value = e.id; resText.value = ""; }}>
                处理解决
              </button>
            )}
          </div>
        </div>
      ))}

      {resolveId.value !== null && (
        <DialogShell onClose={() => (resolveId.value = null)} title="处理异常">
          <div>
            <label class="block text-xs font-medium text-gray-600 mb-1">处理说明 / 解决方案</label>
            <textarea class="textarea min-h-[100px]" placeholder="请输入处理详情..."
              onInput={(e) => (resText.value = (e.target as HTMLTextAreaElement).value)} />
          </div>
          <div class="flex justify-end gap-2 mt-5 pt-4 border-t border-gray-100">
            <button class="btn" onClick={() => (resolveId.value = null)}>取消</button>
            <button class="btn btn-success" onClick={doResolve}>标记已解决</button>
          </div>
        </DialogShell>
      )}
    </div>
  );
}

// ============ 操作日志 ============
function OpsTab({ d }: { d: any }) {
  if (!d.operations?.length) return <div class="text-center py-10 text-sm text-gray-400">暂无操作日志</div>;

  const OP_COLOR: Record<string, string> = {
    create: "blue", submit: "green", resubmit: "blue",
    correct: "purple",
    doctor_approve: "indigo", doctor_reject: "rose", doctor_process: "indigo",
    director_approve: "emerald", director_reject: "rose", director_review: "emerald",
    return: "rose", abnormal: "orange",
    evidence_upload: "sky", evidence_verify: "teal",
    complete: "gray",
    unauthorized_access: "red",
  };
  const OP_LABEL: Record<string, string> = {
    create: "录入", submit: "提交", resubmit: "重新提交", correct: "补正",
    doctor_process: "医生处理", doctor_approve: "医生通过", doctor_reject: "医生退回",
    director_review: "主任复核", director_approve: "主任通过", director_reject: "主任退回",
    return: "退回", abnormal: "异常",
    evidence_upload: "证据上传", evidence_verify: "证据核验",
    complete: "完成", unauthorized_access: "越权拦截",
  };
  const UNAUTH_TYPE_LABEL: Record<string, string> = {
    queue_mismatch: "队列不匹配",
    doctor_mismatch: "责任医生不匹配",
    role_mismatch: "角色权限不足",
    handler_mismatch: "处理人不匹配",
  };

  return (
    <div class="relative pl-6">
      <div class="absolute left-2.5 top-2 bottom-2 w-px bg-gray-200" />
      <div class="space-y-5">
        {d.operations.map((op: any) => {
          const c = OP_COLOR[op.operation_type] || "gray";
          return (
            <div key={op.id} class="relative">
              <div class={`absolute -left-[22px] top-1.5 w-4 h-4 rounded-full bg-${c}-100 border-2 border-${c}-400 ring-4 ring-white`} />
              <div class="border border-gray-100 rounded-xl p-3 hover:shadow-sm transition">
                <div class="flex items-center justify-between flex-wrap gap-2">
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class={`badge bg-${c}-100 text-${c}-700 border-${c}-200`}>
                      {OP_LABEL[op.operation_type] || op.operation_type}
                    </span>
                    <span class="text-xs text-gray-600">{op.operator_name || "系统"}</span>
                    <span class="text-[11px] text-gray-400">{op.operator_role ? `(${ROLE_LABEL[op.operator_role] || op.operator_role})` : ""}</span>
                  </div>
                  <div class="text-[11px] text-gray-400">{formatDate(op.create_time)}</div>
                </div>
                <div class="text-sm text-gray-700 mt-2">{op.content}</div>
                <div class="mt-2 space-y-1 text-xs">
                  {op.correction_content && (
                    <div class="text-purple-700 bg-purple-50/60 rounded p-1.5 border border-purple-100">
                      ✏️ 补正内容：{op.correction_content}
                    </div>
                  )}
                  {op.reject_reason && (
                    <div class="text-red-700 bg-red-50/60 rounded p-1.5 border border-red-100">
                      ❌ 退回/驳回原因：{op.reject_reason}
                    </div>
                  )}
                  {op.abnormal_reason && (
                    <div class="text-orange-700 bg-orange-50/60 rounded p-1.5 border border-orange-100">
                      ⚠️ 异常原因：{op.abnormal_reason}
                    </div>
                  )}
                  {op.operation_type === "unauthorized_access" && op.unauthorized_type && (
                    <div class="text-red-700 bg-red-50/60 rounded p-2 border border-red-200 space-y-1">
                      <div class="font-semibold text-xs mb-1">🛡️ 越权访问审计详情</div>
                      <div>类型：<span class="font-medium">{UNAUTH_TYPE_LABEL[op.unauthorized_type] || op.unauthorized_type}</span></div>
                      {op.process_stage && <div>处理环节：<span class="font-mono text-xs">{op.process_stage}</span></div>}
                      {op.denied_resource && <div>被拒绝资源：<span class="font-mono text-xs text-red-600">{op.denied_resource}</span></div>}
                      {op.target_role && <div>目标处理角色：<span class="font-medium">{ROLE_LABEL[op.target_role] || op.target_role}</span></div>}
                      {op.target_handler && <div>实际处理人：<span class="font-medium">{op.target_handler}</span></div>}
                    </div>
                  )}
                  {op.before_status && op.after_status && op.before_status !== op.after_status && (
                    <div class="text-gray-500">
                      状态变化：{op.before_status} → <span class="text-blue-600 font-medium">{op.after_status}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============ 线下台账 ============
function LedgerTab({ d }: { d: any }) {
  if (!d.ledger?.length) return <div class="text-center py-10 text-sm text-gray-400">暂无线下台账</div>;

  return (
    <div class="space-y-3">
      <div class="text-xs text-gray-500 mb-2">
        💡 线下台账不仅存原文，还记录批次、来源、差异比对、重复回填拦截等审计信息，便于回溯。
      </div>
      {d.ledger.map((l: any) => (
        <div key={l.id} class="border border-gray-100 rounded-xl overflow-hidden">
          <div class="px-4 py-2.5 bg-gray-50/50 border-b border-gray-100 flex items-center gap-3 flex-wrap">
            <span class="font-mono text-xs text-gray-500">#{l.id}</span>
            <span class="badge bg-blue-50 text-blue-700 border-blue-200">{l.batch_no || "未绑定批次"}</span>
            <span class="text-xs text-gray-500">来源：{l.source}</span>
            <span class="text-[11px] text-gray-400 ml-auto">录入时间：{formatDate(l.ledger_time)}</span>
          </div>
          <div class="p-4 grid grid-cols-2 gap-4 text-sm">
            <div>
              <div class="text-[11px] text-gray-400 mb-0.5">📄 原文内容</div>
              <div class="text-gray-700 font-mono text-xs bg-gray-50 p-2 rounded border border-gray-100 break-all">
                {l.original_content}
              </div>
            </div>
            <div>
              <div class="text-[11px] text-gray-400 mb-0.5">🔀 差异内容 / 修正记录</div>
              <div class={`text-xs p-2 rounded border ${
                l.diff_content ? "text-purple-700 bg-purple-50/50 border-purple-100" : "text-gray-400 bg-gray-50 border-gray-100"
              }`}>
                {l.diff_content || "（无差异）原文入库，与系统录入一致"}
              </div>
            </div>
            <div class="col-span-2 flex gap-4 flex-wrap text-xs">
              <div class={`px-2 py-1 rounded border ${l.is_duplicate ? "bg-yellow-50 text-yellow-700 border-yellow-200" : "bg-gray-50 text-gray-400 border-gray-100"}`}>
                {l.is_duplicate ? `⚠️ 重复回填 → 原单号: ${l.duplicate_order_no}` : "✅ 非重复回填"}
              </div>
              <div class={`px-2 py-1 rounded border ${l.is_intercepted ? "bg-red-50 text-red-700 border-red-200" : "bg-gray-50 text-gray-400 border-gray-100"}`}>
                {l.is_intercepted ? `🚫 拦截：${l.intercept_reason || "已拦截入库"}` : "✅ 未触发拦截"}
              </div>
              <div class="text-gray-500">创建人：{l.created_by || "system"}</div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

// ============ 补正弹窗 ============
function CorrectDialog({ d, onClose, onSuccess }:
  { d: any; onClose: () => void; onSuccess: () => void }) {
  const form = useSignal<any>({
    resident_name: d.resident_name,
    phone: d.phone, address: d.address,
    doctor_name: d.doctor_name,
    sign_package: d.sign_package,
    start_date: d.start_date?.slice(0, 10) || "",
    end_date: d.end_date?.slice(0, 10) || "",
    correction_content: "",
    evidence_updates: d.evidences.map((e: any) => ({
      id: e.id, evidence_type: e.evidence_type,
      status: e.status, file_name: e.file_name || "", remark: e.remark || "",
    })),
  });

  const doSubmit = async () => {
    if (!form.value.correction_content.trim()) { alert("请填写补正说明"); return; }
    const res = await api(`/orders/${d.id}/correct`, {
      method: "POST",
      body: JSON.stringify({
        correction_fields: {
          resident_name: form.value.resident_name, phone: form.value.phone,
          address: form.value.address, doctor_name: form.value.doctor_name,
          sign_package: form.value.sign_package,
          start_date: form.value.start_date, end_date: form.value.end_date,
        },
        evidence_updates: form.value.evidence_updates,
        correction_content: form.value.correction_content,
      }),
    });
    if (res.success) onSuccess(); else alert(res.message || "失败");
  };

  return (
    <DialogShell onClose={onClose} title="✏️ 导诊护士补正" width="max-w-2xl">
      <div class="text-xs bg-amber-50 text-amber-700 border border-amber-200 rounded p-2 mb-4">
        💡 补正不改变状态（仍为「已退回」），完成后可返回详情页点击【提交】重新进入主流程。
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div><label class="block text-xs text-gray-600 mb-1">居民姓名</label>
          <input class="input" value={form.value.resident_name}
            onInput={(e) => (form.value = { ...form.value, resident_name: (e.target as HTMLInputElement).value })} /></div>
        <div><label class="block text-xs text-gray-600 mb-1">联系电话</label>
          <input class="input" value={form.value.phone}
            onInput={(e) => (form.value = { ...form.value, phone: (e.target as HTMLInputElement).value })} /></div>
        <div class="col-span-2"><label class="block text-xs text-gray-600 mb-1">居住地址</label>
          <input class="input" value={form.value.address}
            onInput={(e) => (form.value = { ...form.value, address: (e.target as HTMLInputElement).value })} /></div>
        <div><label class="block text-xs text-gray-600 mb-1">责任医生</label>
          <input class="input" value={form.value.doctor_name}
            onInput={(e) => (form.value = { ...form.value, doctor_name: (e.target as HTMLInputElement).value })} /></div>
        <div><label class="block text-xs text-gray-600 mb-1">签约套餐</label>
          <input class="input" value={form.value.sign_package}
            onInput={(e) => (form.value = { ...form.value, sign_package: (e.target as HTMLInputElement).value })} /></div>
        <div className="col-span-2 flex gap-2">
          <div class="flex-1"><label class="block text-xs text-gray-600 mb-1">起始日期</label>
            <input type="date" class="input" value={form.value.start_date}
              onInput={(e) => (form.value = { ...form.value, start_date: (e.target as HTMLInputElement).value })} /></div>
          <div class="flex-1"><label class="block text-xs text-gray-600 mb-1">结束日期</label>
            <input type="date" class="input" value={form.value.end_date}
              onInput={(e) => (form.value = { ...form.value, end_date: (e.target as HTMLInputElement).value })} /></div>
        </div>
      </div>

      <div class="divider" />
      <div class="text-sm font-medium text-gray-700 mb-2">📎 证据补正</div>
      <div class="space-y-2">
        {form.value.evidence_updates.map((e: any, i: number) => (
          <div key={i} class="p-2.5 bg-gray-50 rounded-lg border border-gray-100 grid grid-cols-12 gap-2 items-center">
            <div class="col-span-3 text-sm text-gray-600">
              {({ sign: "📝 签约表", service_plan: "📋 服务计划", fulfillment: "✅ 履约确认" } as any)[e.evidence_type]}
            </div>
            <select class="col-span-2 input !py-1" value={e.status}
              onChange={(ev) => {
                const arr = [...form.value.evidence_updates];
                arr[i] = { ...e, status: (ev.target as HTMLSelectElement).value };
                form.value = { ...form.value, evidence_updates: arr };
              }}>
              <option value="missing">缺失</option>
              <option value="uploaded">已上传</option>
              <option value="verified">已核验</option>
            </select>
            <input class="col-span-5 input !py-1" placeholder="文件名" value={e.file_name}
              onInput={(ev) => {
                const arr = [...form.value.evidence_updates];
                arr[i] = { ...e, file_name: (ev.target as HTMLInputElement).value };
                form.value = { ...form.value, evidence_updates: arr };
              }} />
            <input class="col-span-2 input !py-1" placeholder="备注" value={e.remark}
              onInput={(ev) => {
                const arr = [...form.value.evidence_updates];
                arr[i] = { ...e, remark: (ev.target as HTMLInputElement).value };
                form.value = { ...form.value, evidence_updates: arr };
              }} />
          </div>
        ))}
      </div>

      <div class="divider" />
      <div>
        <label class="block text-xs font-medium text-gray-600 mb-1">✏️ 补正说明 <span class="text-red-500">*</span></label>
        <textarea class="textarea min-h-[80px]" placeholder="详细描述补正内容，例如：补充签约日期、调整服务频次等"
          onInput={(e) => (form.value.correction_content = (e.target as HTMLTextAreaElement).value)} />
      </div>

      <div class="flex justify-end gap-2 mt-5 pt-4 border-t border-gray-100">
        <button class="btn" onClick={onClose}>取消</button>
        <button class="btn btn-primary" onClick={doSubmit}>保存补正</button>
      </div>
    </DialogShell>
  );
}

// ============ 退回弹窗 ============
function ReturnDialog({ d, role, onClose, onSuccess }:
  { d: any; role: string; onClose: () => void; onSuccess: () => void }) {
  const reason = useSignal("");
  const evidence_rejects = useSignal<{ evidence_id: number; reason: string }[]>(
    d.evidences.filter((e: any) => e.status !== "verified" && e.status !== "missing").map((e: any) => ({ evidence_id: e.id, reason: "" }))
  );

  const doSubmit = async () => {
    if (!reason.value.trim()) { alert("请填写退回原因"); return; }
    const res = await api(`/orders/${d.id}/return`, {
      method: "POST",
      body: JSON.stringify({
        reject_reason: reason.value,
        evidence_rejects: evidence_rejects.value.filter(r => r.reason),
      }),
    });
    if (res.success) onSuccess(); else alert(res.message || "失败");
  };

  const presetReasons = role === "director"
    ? ["证据链不完整", "流程不符合规范", "签约资料存疑待核实", "全科医生审核意见不充分", "其他原因"]
    : ["居民信息不一致", "签约人未签字/授权缺失", "服务计划与套餐不符", "证据缺失", "其他原因"];

  return (
    <DialogShell onClose={onClose} title={`↩️ ${ROLE_LABEL[role]}退回`}>
      <div class="space-y-4">
        <div>
          <label class="block text-xs font-medium text-gray-600 mb-2">快捷选择原因：</label>
          <div class="flex gap-2 flex-wrap">
            {presetReasons.map(p => (
              <button key={p} type="button"
                onClick={() => (reason.value = p)}
                class="px-2.5 py-1 text-xs border border-gray-200 rounded hover:bg-gray-50 transition">
                {p}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label class="block text-xs font-medium text-gray-600 mb-1">退回原因 <span class="text-red-500">*</span></label>
          <textarea class="textarea min-h-[100px]" placeholder="请详细说明退回原因，便于导诊护士准确补正..."
            value={reason.value}
            onInput={(e) => (reason.value = (e.target as HTMLTextAreaElement).value)} />
        </div>

        {evidence_rejects.value.length > 0 && (
          <div>
            <label class="block text-xs font-medium text-gray-600 mb-2">针对证据的驳回意见（可选）：</label>
            <div class="space-y-2">
              {evidence_rejects.value.map((r, i) => {
                const ev = d.evidences.find((e: any) => e.id === r.evidence_id);
                if (!ev) return null;
                return (
                  <div key={r.evidence_id} class="p-2 bg-gray-50 rounded border border-gray-100">
                    <div class="text-xs text-gray-600 mb-1">
                      {({ sign: "📝 签约表", service_plan: "📋 服务计划", fulfillment: "✅ 履约确认" } as any)[ev.evidence_type]}
                      <span class="text-gray-400 ml-2">当前：{ev.status_label}</span>
                    </div>
                    <input class="input !py-1" placeholder={`驳回${({ sign: "签约表", service_plan: "服务计划", fulfillment: "履约确认" } as any)[ev.evidence_type]}的原因...`}
                      value={r.reason}
                      onInput={(e) => {
                        const arr = [...evidence_rejects.value];
                        arr[i] = { ...r, reason: (e.target as HTMLInputElement).value };
                        evidence_rejects.value = arr;
                      }} />
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div class="flex justify-end gap-2 mt-5 pt-4 border-t border-gray-100">
        <button class="btn" onClick={onClose}>取消</button>
        <button class="btn btn-danger" onClick={doSubmit}>确认退回</button>
      </div>
    </DialogShell>
  );
}

// ============ 全科医生处理弹窗 ============
function DoctorProcessDialog({ d, onClose, onSuccess }:
  { d: any; onClose: () => void; onSuccess: () => void }) {
  const checks = useSignal<any[]>(
    d.evidences.map((e: any) => ({
      id: e.id, evidence_type: e.evidence_type,
      status: e.status === "uploaded" ? "verified" : e.status === "missing" ? "missing" : e.status,
      remark: e.remark || "",
    }))
  );
  const fulfillment = useSignal<any>({ has_new: false, file_name: "", remark: "" });
  const conflict_mark = useSignal<any>({ conflict: false, conflict_evidence_id: 0, remark: "" });
  const remark_ = useSignal("");

  const doSubmit = async () => {
    const body: any = {
      check_remark: remark_.value,
      evidence_checks: checks.value,
    };
    if (fulfillment.value.has_new && fulfillment.value.file_name) {
      body.fulfillment_evidence = { file_name: fulfillment.value.file_name, remark: fulfillment.value.remark };
    }
    if (conflict_mark.value.conflict) {
      const target = checks.value.find(c => c.id === conflict_mark.value.conflict_evidence_id);
      if (target) { target.status = "conflict"; target.remark = conflict_mark.value.remark; }
    }
    const res = await api(`/orders/${d.id}/doctor-process`, { method: "POST", body: JSON.stringify(body) });
    if (res.success) onSuccess(); else alert(res.message || "失败");
  };

  return (
    <DialogShell onClose={onClose} title="⚕️ 全科医生处理（审核三段证据）" width="max-w-2xl">
      <div class="text-xs bg-indigo-50 text-indigo-700 border border-indigo-200 rounded p-2 mb-4">
        💡 审核签约表、服务计划、履约确认三段证据，可标记状态冲突，通过后将提交医务科主任复核。
      </div>

      <div class="space-y-3">
        {checks.value.map((c, i) => (
          <div key={c.id} class="p-3 bg-gray-50 rounded-lg border border-gray-100">
            <div class="flex items-center justify-between gap-2 mb-2">
              <div class="font-medium text-sm text-gray-700">
                {({ sign: "📝 第一段：签约表", service_plan: "📋 第二段：服务计划", fulfillment: "✅ 第三段：履约确认" } as any)[c.evidence_type]}
              </div>
              <select class="input !w-32 !py-1" value={c.status}
                onChange={(e) => {
                  const arr = [...checks.value];
                  arr[i] = { ...c, status: (e.target as HTMLSelectElement).value };
                  checks.value = arr;
                }}>
                <option value="verified">核验通过</option>
                <option value="conflict">冲突待复核</option>
                <option value="rejected">驳回</option>
                <option value="missing">缺失</option>
              </select>
            </div>
            <input class="input !py-1" placeholder="核验意见 / 驳回原因 / 冲突说明..." value={c.remark}
              onInput={(e) => {
                const arr = [...checks.value];
                arr[i] = { ...c, remark: (e.target as HTMLInputElement).value };
                checks.value = arr;
              }} />
          </div>
        ))}
      </div>

      <div class="divider" />

      <div class="space-y-3">
        <div class="p-3 bg-emerald-50/60 rounded-lg border border-emerald-100">
          <label class="flex items-center gap-2 text-sm text-gray-700 mb-2 cursor-pointer">
            <input type="checkbox" checked={fulfillment.value.has_new}
              onChange={(e) => (fulfillment.value = { ...fulfillment.value, has_new: (e.target as HTMLInputElement).checked })} />
            <span class="font-medium">➕ 同步上传本次履约确认（如已完成首次履约）</span>
          </label>
          {fulfillment.value.has_new && (
            <div class="grid grid-cols-2 gap-2 mt-2">
              <input class="input !py-1" placeholder="文件名：履约确认_XXX.pdf" value={fulfillment.value.file_name}
                onInput={(e) => (fulfillment.value = { ...fulfillment.value, file_name: (e.target as HTMLInputElement).value })} />
              <input class="input !py-1" placeholder="备注：首次上门履约/电话随访等" value={fulfillment.value.remark}
                onInput={(e) => (fulfillment.value = { ...fulfillment.value, remark: (e.target as HTMLInputElement).value })} />
            </div>
          )}
        </div>

        <div class="p-3 bg-orange-50/60 rounded-lg border border-orange-100">
          <label class="flex items-center gap-2 text-sm text-gray-700 mb-2 cursor-pointer">
            <input type="checkbox" checked={conflict_mark.value.conflict}
              onChange={(e) => (conflict_mark.value = { ...conflict_mark.value, conflict: (e.target as HTMLInputElement).checked })} />
            <span class="font-medium">⚠️ 标记证据冲突（需主任进一步复核）</span>
          </label>
          {conflict_mark.value.conflict && (
            <div class="space-y-2 mt-2">
              <select class="input !py-1" value={conflict_mark.value.conflict_evidence_id}
                onChange={(e) => (conflict_mark.value = { ...conflict_mark.value, conflict_evidence_id: Number((e.target as HTMLSelectElement).value) })}>
                <option value={0}>请选择冲突的证据...</option>
                {checks.value.map(c => (
                  <option key={c.id} value={c.id}>
                    {({ sign: "签约表", service_plan: "服务计划", fulfillment: "履约确认" } as any)[c.evidence_type]}
                  </option>
                ))}
              </select>
              <input class="input !py-1" placeholder="冲突说明，例如：签约笔迹与履约签名不一致..." value={conflict_mark.value.remark}
                onInput={(e) => (conflict_mark.value = { ...conflict_mark.value, remark: (e.target as HTMLInputElement).value })} />
            </div>
          )}
        </div>
      </div>

      <div class="divider" />
      <div>
        <label class="block text-xs font-medium text-gray-600 mb-1">综合审核意见</label>
        <textarea class="textarea min-h-[60px]" placeholder="可选，总结性审核意见..."
          onInput={(e) => (remark_.value = (e.target as HTMLTextAreaElement).value)} />
      </div>

      <div class="flex justify-end gap-2 mt-5 pt-4 border-t border-gray-100">
        <button class="btn" onClick={onClose}>取消</button>
        <button class="btn btn-success" onClick={doSubmit}>审核通过 → 提交主任复核</button>
      </div>
    </DialogShell>
  );
}

// ============ 主任复核弹窗 ============
function DirectorReviewDialog({ d, onClose, onSuccess }:
  { d: any; onClose: () => void; onSuccess: () => void }) {
  const review_remark = useSignal("");
  const action = useSignal<"approve" | "reject">("approve");
  const reject_reason = useSignal("");

  const doSubmit = async () => {
    if (action.value === "reject" && !reject_reason.value.trim()) { alert("请填写退回原因"); return; }
    const res = await api(`/orders/${d.id}/director-review`, {
      method: "POST",
      body: JSON.stringify({
        action: action.value,
        reject_reason: reject_reason.value,
        review_remark: review_remark.value,
      }),
    });
    if (res.success) onSuccess(); else alert(res.message || "失败");
  };

  return (
    <DialogShell onClose={onClose} title="🎖️ 医务科主任复核">
      <div class="space-y-4">
        <div class="grid grid-cols-2 gap-3 text-sm">
          <div class="p-2.5 bg-gray-50 rounded">
            <div class="text-[11px] text-gray-400">居民</div>
            <div class="font-medium">{d.resident_name} · {d.gender} · {d.age}岁</div>
          </div>
          <div class="p-2.5 bg-gray-50 rounded">
            <div class="text-[11px] text-gray-400">套餐 / 医生</div>
            <div class="font-medium">{d.sign_package} · {d.doctor_name}</div>
          </div>
        </div>

        {/* 三段证据概览 */}
        <div class="border border-gray-100 rounded-lg overflow-hidden">
          <div class="px-3 py-2 bg-gray-50/70 text-xs font-medium text-gray-600 border-b border-gray-100">
            三段证据复核概览（共 {d.evidences.length} 份）
          </div>
          {d.evidences.map((e: any) => (
            <div key={e.id} class="flex items-center gap-3 px-3 py-2 border-b border-gray-50 last:border-0 text-sm">
              <span>{({ sign: "📝", service_plan: "📋", fulfillment: "✅" } as any)[e.evidence_type]}</span>
              <div class="flex-1">
                <div class="text-gray-700">
                  {({ sign: "签约表", service_plan: "服务计划", fulfillment: "履约确认" } as any)[e.evidence_type]}
                  <span class="text-gray-400 text-xs ml-2 font-mono">{e.file_name || "(未命名)"}</span>
                </div>
                {e.remark && <div class="text-[11px] text-gray-400 mt-0.5">{e.remark}</div>}
              </div>
              <span class={cls("badge", EVIDENCE_STATUS_STYLE[e.status])}>{e.status_label}</span>
            </div>
          ))}
        </div>

        <div>
          <label class="block text-xs font-medium text-gray-600 mb-1">复核操作</label>
          <div class="grid grid-cols-2 gap-2">
            <button type="button"
              onClick={() => (action.value = "approve")}
              class={cls(
                "p-3 rounded-lg border-2 text-left transition",
                action.value === "approve" ? "border-emerald-400 bg-emerald-50" : "border-gray-200 hover:border-gray-300"
              )}>
              <div class="text-emerald-700 font-medium">✅ 复核通过</div>
              <div class="text-[11px] text-gray-500 mt-0.5">完成签约服务单全流程，归档生效</div>
            </button>
            <button type="button"
              onClick={() => (action.value = "reject")}
              class={cls(
                "p-3 rounded-lg border-2 text-left transition",
                action.value === "reject" ? "border-red-400 bg-red-50" : "border-gray-200 hover:border-gray-300"
              )}>
              <div class="text-red-700 font-medium">↩️ 退回补正</div>
              <div class="text-[11px] text-gray-500 mt-0.5">返回导诊护士环节重新补正</div>
            </button>
          </div>
        </div>

        {action.value === "reject" && (
          <div>
            <label class="block text-xs font-medium text-gray-600 mb-1">退回原因 <span class="text-red-500">*</span></label>
            <textarea class="textarea min-h-[80px]" placeholder="请详细说明退回原因..."
              onInput={(e) => (reject_reason.value = (e.target as HTMLTextAreaElement).value)} />
          </div>
        )}

        <div>
          <label class="block text-xs font-medium text-gray-600 mb-1">复核意见 / 主任批注（可选）</label>
          <textarea class="textarea min-h-[60px]" placeholder="如：同意该家庭医生签约方案 / 建议加强慢病随访频次等"
            onInput={(e) => (review_remark.value = (e.target as HTMLTextAreaElement).value)} />
        </div>
      </div>

      <div class="flex justify-end gap-2 mt-5 pt-4 border-t border-gray-100">
        <button class="btn" onClick={onClose}>取消</button>
        <button class={cls("btn", action.value === "approve" ? "btn-success" : "btn-danger")} onClick={doSubmit}>
          {action.value === "approve" ? "确认通过 · 完成归档" : "确认退回"}
        </button>
      </div>
    </DialogShell>
  );
}
