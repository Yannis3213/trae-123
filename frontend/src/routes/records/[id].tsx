import { createSignal, For, Show, onMount, onCleanup } from "solid-js";
import { useNavigate, useParams } from "@solidjs/router";
import Layout from "~/components/Layout";
import { apiRequest, apiFormRequest, useAuth, emitRefresh, onRefresh } from "~/api";
import { TransitionModal } from "~/components/TransitionModal";
import { EditRecordModal } from "~/components/EditRecordModal";

interface RecordDetail {
  id: number;
  record_no: string;
  batch_no: string;
  sample_name: string;
  sample_code: string;
  source: string;
  applicant: string;
  applicant_dept: string;
  inspection_type: string;
  original_result: string;
  review_result: string;
  status: string;
  status_label: string;
  current_handler: string;
  deadline: string;
  materials_complete: number;
  missing_materials: string;
  version: number;
  created_by: string;
  created_at: string;
  updated_at: string;
  remark: string;
  exception_type: string;
  exception_type_label: string;
  exception_reason: string;
  attachments: any[];
  logs: any[];
  audit_notes: any[];
}

export default function RecordDetail() {
  const params = useParams();
  const auth = useAuth();
  const nav = useNavigate();
  const [record, setRecord] = createSignal<RecordDetail | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [showTransition, setShowTransition] = createSignal(false);
  const [showEdit, setShowEdit] = createSignal(false);
  const [newNote, setNewNote] = createSignal("");
  const [noteError, setNoteError] = createSignal("");
  const [uploading, setUploading] = createSignal<string>("");
  const materialRef = document.createElement("input");
  const evidenceRef = document.createElement("input");

  onMount(() => {
    materialRef.type = "file";
    materialRef.multiple = true;
    evidenceRef.type = "file";
    evidenceRef.multiple = true;

    materialRef.addEventListener("change", async (e) => {
      const files = (e.target as HTMLInputElement).files;
      if (files && files.length > 0) {
        await uploadAttachments(files, "material");
        materialRef.value = "";
      }
    });

    evidenceRef.addEventListener("change", async (e) => {
      const files = (e.target as HTMLInputElement).files;
      if (files && files.length > 0) {
        await uploadAttachments(files, "evidence");
        evidenceRef.value = "";
      }
    });

    if (!auth.user()) {
      nav("/login");
      return;
    }
    loadRecord();

    const offRefresh = onRefresh("records", () => {
      loadRecord();
    });

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        loadRecord();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    onCleanup(() => {
      offRefresh();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    });
  });

  async function loadRecord() {
    setLoading(true);
    const res = await apiRequest<RecordDetail>(`/api/records/${params.id}`);
    setLoading(false);
    if (res.success && res.data) {
      setRecord(res.data);
    } else {
      setRecord(null);
    }
  }

  async function addNote() {
    if (!newNote().trim()) {
      setNoteError("备注不能为空");
      return;
    }
    setNoteError("");
    const res = await apiRequest(`/api/records/${params.id}/audit-notes`, {
      method: "POST",
      body: JSON.stringify({ note: newNote() }),
    });
    if (res.success) {
      setNewNote("");
      loadRecord();
      emitRefresh("records");
    } else {
      setNoteError(res.error || "添加失败");
    }
  }

  async function uploadAttachments(files: FileList, category: "material" | "evidence") {
    const r = record();
    if (!r) return;
    setUploading(category);
    try {
      const formData = new FormData();
      for (let i = 0; i < files.length; i++) {
        formData.append("files", files[i]);
      }
      formData.append("category", category);
      formData.append("note", `上传${category === "material" ? "材料" : "证据"}，共${files.length}个`);
      const res = await apiFormRequest(`/api/records/${r.id}/attachments`, {
        method: "POST",
        body: formData,
      });
      if (!res.success) {
        alert(`上传失败: ${res.error}`);
      }
      loadRecord();
      emitRefresh("both");
    } catch (e: any) {
      console.error("上传失败", e);
      alert(`上传失败: ${e.message || "未知错误"}`);
    } finally {
      setUploading("");
    }
  }

  async function deleteAttachment(attId: number) {
    const r = record();
    if (!r) return;
    if (!confirm("确定删除该附件？删除后材料完整性将重新计算")) return;
    await apiRequest(`/api/records/${r.id}/attachments/${attId}`, { method: "DELETE" });
    loadRecord();
    emitRefresh("both");
  }

  function canTransition() {
    const r = record();
    if (!r || !auth.user()) return false;
    if (r.status === "reviewed") return false;
    if (r.current_handler && r.current_handler !== auth.user()?.username) return false;
    return true;
  }

  function canEdit() {
    const r = record();
    if (!r || !auth.user()) return false;
    if (r.status === "reviewed") return false;
    const role = auth.user()?.role;
    if (role === "director") return false;
    if (role === "engineer" && r.current_handler !== auth.user()?.username) return false;
    return true;
  }

  function isOverdue() {
    const r = record();
    if (!r || !r.deadline) return false;
    return new Date(r.deadline) < new Date();
  }

  function fmtDate(s: string) {
    if (!s) return "-";
    try {
      return new Date(s).toLocaleString("zh-CN");
    } catch {
      return s;
    }
  }

  return (
    <Layout>
      <h2 class="page-title">
        复检记录详情
        <button class="btn" style="margin-left:12px" onClick={() => nav("/records")}>← 返回列表</button>
      </h2>

      <Show when={loading()}>
        <div class="card"><div class="empty-state">加载中...</div></div>
      </Show>

      <Show when={!loading() && !record()}>
        <div class="card"><div class="empty-state">记录不存在或加载失败</div></div>
      </Show>

      <Show when={record()}>
        {(r) => (
          <>
            <div class="card">
              <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:14px">
                <div>
                  <div style="font-size:17px; font-weight:600;">
                    {r.record_no}
                    <span class={`status-tag status-${r.status}`} style="margin-left:10px">{r.status_label}</span>
                    <Show when={r.exception_type}>
                      <span class={`exc-tag exc-${r.exception_type}`} style="margin-left:6px">{r.exception_type_label}</span>
                    </Show>
                    <Show when={r.status !== "reviewed" && isOverdue()}>
                      <span class="overdue-mark" style="margin-left:6px">已超期</span>
                    </Show>
                  </div>
                  <div class="version-info" style="margin-top:4px">
                    批次号：{r.batch_no || "-"} | 来源：{r.source || "-"} | 版本 v{r.version} | 创建于 {fmtDate(r.created_at)}
                  </div>
                </div>
                <div>
                  <Show when={canEdit()}>
                    <button class="btn" onClick={() => setShowEdit(true)}>编辑资料</button>
                  </Show>
                  <Show when={canTransition()}>
                    <button class="btn btn-primary" onClick={() => setShowTransition(true)}>办理 / 复核</button>
                  </Show>
                </div>
              </div>

              <Show when={r.exception_reason}>
                <div class="alert alert-warn">
                  <b>异常原因（{r.exception_type_label}）：</b>{r.exception_reason}
                </div>
              </Show>

              <h3 class="section-title">复检申请信息</h3>
              <div class="detail-grid">
                <div class="detail-item">
                  <div class="label">样品名称</div>
                  <div class="value">{r.sample_name}</div>
                </div>
                <div class="detail-item">
                  <div class="label">样品编号</div>
                  <div class="value">{r.sample_code}</div>
                </div>
                <div class="detail-item">
                  <div class="label">申请方</div>
                  <div class="value">{r.applicant || "-"}</div>
                </div>
                <div class="detail-item">
                  <div class="label">申请部门</div>
                  <div class="value">{r.applicant_dept || "-"}</div>
                </div>
                <div class="detail-item">
                  <div class="label">检测类型</div>
                  <div class="value">{r.inspection_type}</div>
                </div>
                <div class="detail-item">
                  <div class="label">当前处理人</div>
                  <div class="value">{r.current_handler || "未分配 / 流程结束"}</div>
                </div>
                <div class="detail-item">
                  <div class="label">办理截止</div>
                  <div class="value">
                    {fmtDate(r.deadline)}
                    <Show when={r.status !== "reviewed" && isOverdue()}>
                      <span class="overdue-mark" style="margin-left:6px">（超期）</span>
                    </Show>
                  </div>
                </div>
                <div class="detail-item">
                  <div class="label">材料完整性</div>
                  <div class="value">
                    {r.materials_complete ? (
                      <span style="color:#16a34a">✓ 齐全</span>
                    ) : (
                      <span style="color:#dc2626">✗ 缺失：{r.missing_materials || "未知"}</span>
                    )}
                  </div>
                </div>
                <div class="detail-item" style="grid-column: span 2">
                  <div class="label">原始检测结果</div>
                  <div class="value">{r.original_result}</div>
                </div>
                <div class="detail-item" style="grid-column: span 2">
                  <div class="label">复检结果</div>
                  <div class="value">{r.review_result || "（检测工程师待填写）"}</div>
                </div>
                <div class="detail-item" style="grid-column: span 2">
                  <div class="label">备注</div>
                  <div class="value">{r.remark || "-"}</div>
                </div>
              </div>

              <h3 class="section-title">
                材料附件
                <span style="float:right; display:flex; gap:6px">
                  <button
                    class="btn btn-primary"
                    onClick={() => materialRef.click()}
                    disabled={uploading() === "material" || r.status === "reviewed"}
                  >
                    {uploading() === "material" ? "上传中..." : "+ 补充材料"}
                  </button>
                  <button
                    class="btn btn-warn"
                    onClick={() => evidenceRef.click()}
                    disabled={uploading() === "evidence" || r.status === "reviewed"}
                  >
                    {uploading() === "evidence" ? "上传中..." : "+ 上传证据"}
                  </button>
                </span>
              </h3>

              <Show when={r.missing_materials}>
                <div class="alert alert-warn" style="margin-bottom:10px">
                  ⚠️ 材料不完整，缺少：{r.missing_materials}
                </div>
              </Show>

              <div style="margin-bottom:10px">
                <div style="font-size:13px; font-weight:600; margin-bottom:4px; color:#6b7280">📋 申请材料（category: material）</div>
                <Show when={r.attachments.filter((a: any) => a.category === "material").length > 0}>
                  <div class="attachment-list">
                    <For each={r.attachments.filter((a: any) => a.category === "material")}>
                      {(att) => (
                        <span class="attachment-item">
                          📄 {att.filename}
                          <span style="color:#9ca3af; margin-left:4px; font-size:11px">
                            {att.uploaded_by} · {fmtDate(att.uploaded_at)}
                          </span>
                          <button
                            class="btn-close-small"
                            title="删除"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteAttachment(att.id);
                            }}
                            disabled={r.status === "reviewed"}
                          >
                            ×
                          </button>
                        </span>
                      )}
                    </For>
                  </div>
                </Show>
                <Show when={r.attachments.filter((a: any) => a.category === "material").length === 0}>
                  <div style="color:#9ca3af; font-size:13px">暂无材料附件</div>
                </Show>
              </div>

              <div>
                <div style="font-size:13px; font-weight:600; margin-bottom:4px; color:#6b7280">🔬 检测证据（category: evidence）</div>
                <Show when={r.attachments.filter((a: any) => a.category === "evidence").length > 0}>
                  <div class="attachment-list">
                    <For each={r.attachments.filter((a: any) => a.category === "evidence")}>
                      {(att) => (
                        <span class="attachment-item">
                          🔬 {att.filename}
                          <span style="color:#9ca3af; margin-left:4px; font-size:11px">
                            {att.uploaded_by} · {fmtDate(att.uploaded_at)}
                          </span>
                          <button
                            class="btn-close-small"
                            title="删除"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteAttachment(att.id);
                            }}
                            disabled={r.status === "reviewed"}
                          >
                            ×
                          </button>
                        </span>
                      )}
                    </For>
                  </div>
                </Show>
                <Show when={r.attachments.filter((a: any) => a.category === "evidence").length === 0}>
                  <div style="color:#9ca3af; font-size:13px">暂无证据附件</div>
                </Show>
              </div>

              <h3 class="section-title">审计备注</h3>
              <div style="margin-bottom:12px">
                <div class="form-group" style="max-width:520px">
                  <label>添加审计备注</label>
                  <textarea
                    value={newNote()}
                    onInput={(e) => setNewNote(e.target.value)}
                    placeholder="填写备注以留痕，所有人可见"
                  />
                  <Show when={noteError()}>
                    <div class="form-error">{noteError()}</div>
                  </Show>
                  <div style="margin-top:6px">
                    <button class="btn btn-primary" onClick={addNote}>提交备注</button>
                  </div>
                </div>
              </div>
              <Show when={r.audit_notes.length > 0}>
                <For each={r.audit_notes}>
                  {(note) => (
                    <div class="audit-note-item">
                      <div class="audit-note-meta">
                        <b>{note.operator}</b>
                        <span class={`exc-tag exc-${note.operator_role === 'receiver' ? 'permission' : note.operator_role === 'engineer' ? 'material' : 'status'}`}>
                          {note.operator_role_label}
                        </span>
                        <span style="margin-left:6px">{fmtDate(note.created_at)}</span>
                      </div>
                      <div class="audit-note-content">{note.note}</div>
                    </div>
                  )}
                </For>
              </Show>
              <Show when={r.audit_notes.length === 0}>
                <div style="color:#9ca3af; font-size:13px">暂无审计备注</div>
              </Show>

              <h3 class="section-title">处理记录（时间线）</h3>
              <Show when={r.logs.length > 0}>
                <div class="timeline">
                  <For each={r.logs}>
                    {(log) => (
                      <div class={`timeline-item ${log.result === 'failed' ? 'failed' : ''}`}>
                        <div class="timeline-action">
                          {log.action}
                          <span class={log.result === 'success' ? 'timeline-result-success' : 'timeline-result-failed'}>
                            {log.result === 'success' ? '成功' : '失败'}
                          </span>
                        </div>
                        <div class="timeline-meta">
                          {log.operator}
                          <span class={`exc-tag exc-${log.operator_role === 'receiver' ? 'permission' : log.operator_role === 'engineer' ? 'material' : 'status'}`}>
                            {log.operator_role_label}
                          </span>
                          {log.from_status && (
                            <span style="margin-left:4px">
                              {log.from_status} → {log.to_status}
                            </span>
                          )}
                          <span style="margin-left:6px">{fmtDate(log.created_at)}</span>
                        </div>
                        <Show when={log.exception_reason}>
                          <div class="timeline-note" style="background:#fef2f2; color:#991b1b">
                            <span class={`exc-tag exc-${log.exception_type}`}>{log.exception_type_label}</span>
                            {log.exception_reason}
                          </div>
                        </Show>
                        <Show when={log.evidence_submitted}>
                          <div class="timeline-note">
                            证据：{log.evidence_submitted}
                          </div>
                        </Show>
                        <Show when={log.note}>
                          <div class="timeline-note">{log.note}</div>
                        </Show>
                      </div>
                    )}
                  </For>
                </div>
              </Show>
              <Show when={r.logs.length === 0}>
                <div style="color:#9ca3af; font-size:13px">暂无处理记录</div>
              </Show>
            </div>

            <Show when={showTransition()}>
              <TransitionModal
                mode="single"
                singleRecord={record()}
                onClose={() => setShowTransition(false)}
                onSuccess={() => {
                  setShowTransition(false);
                  loadRecord();
                  emitRefresh("both");
                }}
              />
            </Show>

            <Show when={showEdit()}>
              <EditRecordModal
                record={record()}
                onClose={() => setShowEdit(false)}
                onSuccess={() => {
                  setShowEdit(false);
                  loadRecord();
                  emitRefresh("both");
                }}
              />
            </Show>
          </>
        )}
      </Show>
    </Layout>
  );
}
