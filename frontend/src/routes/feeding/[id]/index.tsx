import { component$, useSignal, useVisibleTask$, $ } from "@builder.io/qwik";
import type { DocumentHead } from "@builder.io/qwik-city";
import { Link, useLocation } from "@builder.io/qwik-city";
import { getRecord, submitRecord, returnRecord, archiveConfirm, addAuditNote, addAttachment, updateRecord, getCurrentUser, setRole, initRole } from "../../../services/api";
import type { FeedingRecord, UserInfo } from "../../../types";

const ROLES = [
  { role: "pond_manager", label: "塘口管理员", username: "zhangwei", icon: "🎣" },
  { role: "water_engineer", label: "水质工程师", username: "lishui", icon: "🔬" },
  { role: "base_director", label: "基地负责人", username: "wangchang", icon: "🏛️" },
];

const STATUS_MAP: Record<string, string> = {
  draft: "草稿",
  pending_review: "待复核",
  archived: "已归档",
};

export default component$(() => {
  const loc = useLocation();
  const record = useSignal<FeedingRecord | null>(null);
  const currentUser = useSignal<UserInfo>({ id: 0, username: "", role: "", role_display: "" });
  const loading = useSignal(true);
  const error = useSignal("");
  const actionMsg = useSignal("");
  const actionError = useSignal("");
  const activeTab = useSignal("plan");
  const submitNote = useSignal("");
  const returnNote = useSignal("");
  const newNote = useSignal("");
  const showCorrectionForm = useSignal(false);
  const correctionData = useSignal({ pond_name: "", feed_quantity: "", execution_summary: "" });
  const selectedRole = useSignal("pond_manager");

  const recordId = parseInt(loc.params.id, 10);

  const loadRecord = $(async () => {
    try {
      loading.value = true;
      error.value = "";
      const data = await getRecord(recordId);
      record.value = data;
    } catch (e: any) {
      error.value = e.message || "加载失败";
    } finally {
      loading.value = false;
    }
  });

  const loadUser = $(async () => {
    try {
      const u = await getCurrentUser();
      currentUser.value = u;
      selectedRole.value = u.role;
    } catch {}
  });

  useVisibleTask$(() => {
    initRole();
    loadUser();
    loadRecord();
  });

  const handleRoleSwitch = $(async (role: string) => {
    setRole(role);
    selectedRole.value = role;
    await loadUser();
  });

  const handleSubmit = $(async () => {
    if (!record.value) return;
    actionMsg.value = "";
    actionError.value = "";
    try {
      const result = await submitRecord(record.value.id, submitNote.value);
      if (result.success && result.record) {
        record.value = result.record;
        actionMsg.value = "提交成功，已流转至下一环节";
        submitNote.value = "";
      } else {
        actionError.value = result.error || "提交失败";
      }
    } catch (e: any) {
      actionError.value = e.message || "提交异常";
    }
  });

  const handleReturn = $(async () => {
    if (!record.value) return;
    if (!returnNote.value.trim()) {
      actionError.value = "退回补正必须填写原因";
      return;
    }
    actionMsg.value = "";
    actionError.value = "";
    try {
      const result = await returnRecord(record.value.id, returnNote.value);
      if (result.success && result.record) {
        record.value = result.record;
        actionMsg.value = "已退回塘口管理员补正";
        returnNote.value = "";
      } else {
        actionError.value = result.error || "退回失败";
      }
    } catch (e: any) {
      actionError.value = e.message || "退回异常";
    }
  });

  const handleArchiveConfirm = $(async () => {
    if (!record.value) return;
    actionMsg.value = "";
    actionError.value = "";
    try {
      const result = await archiveConfirm(record.value.id, submitNote.value);
      if (result.success && result.record) {
        record.value = result.record;
        actionMsg.value = "基地负责人已确认归档（终审完成）";
        submitNote.value = "";
      } else {
        actionError.value = result.error || "确认失败";
      }
    } catch (e: any) {
      actionError.value = e.message || "确认异常";
    }
  });

  const handleAddNote = $(async () => {
    if (!record.value || !newNote.value.trim()) return;
    try {
      await addAuditNote(record.value.id, newNote.value);
      newNote.value = "";
      loadRecord();
    } catch (e: any) {
      actionError.value = e.message || "备注添加失败";
    }
  });

  const handleCorrection = $(async () => {
    if (!record.value) return;
    actionMsg.value = "";
    actionError.value = "";
    try {
      const updates: any = {};
      if (correctionData.value.pond_name) updates.pond_name = correctionData.value.pond_name;
      if (correctionData.value.feed_quantity) updates.feed_quantity = parseFloat(correctionData.value.feed_quantity);
      if (correctionData.value.execution_summary) updates.execution_summary = correctionData.value.execution_summary;
      await updateRecord(record.value.id, updates);
      showCorrectionForm.value = false;
      correctionData.value = { pond_name: "", feed_quantity: "", execution_summary: "" };
      actionMsg.value = "补正内容已保存";
      loadRecord();
    } catch (e: any) {
      actionError.value = e.message || "补正失败";
    }
  });

  const handleFileUpload = $(async (_e: Event) => {
    const input = _e.target as HTMLInputElement;
    if (!input.files || !input.files.length || !record.value) return;
    const file = input.files[0];
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = (reader.result as string).split(",")[1] || "";
      try {
        await addAttachment(record.value!.id, file.name, file.type, base64);
        actionMsg.value = "附件上传成功";
        loadRecord();
      } catch (e: any) {
        actionError.value = e.message || "上传失败";
      }
    };
    reader.readAsDataURL(file);
  });

  const canSubmit = record.value
    ? (record.value.status === "draft" && currentUser.value.role === "pond_manager") ||
      (record.value.status === "pending_review" && currentUser.value.role === "water_engineer")
    : false;

  const canReturn = record.value
    ? record.value.status === "pending_review" && currentUser.value.role === "water_engineer"
    : false;

  const canArchiveConfirm = record.value
    ? record.value.status === "archived" && currentUser.value.role === "base_director"
    : false;

  const canCorrect = record.value
    ? record.value.status === "draft" && currentUser.value.role === "pond_manager" && record.value.category === "returned"
    : false;

  if (loading.value) {
    return <div class="page-container"><div class="empty-state"><div class="empty-icon">⏳</div>加载中...</div></div>;
  }

  if (error.value || !record.value) {
    return (
      <div class="page-container">
        <div class="alert alert-error">{error.value || "记录不存在"}</div>
        <Link href="/" class="back-link">← 返回列表</Link>
      </div>
    );
  }

  const r = record.value;

  return (
    <div class="page-container">
      <Link href="/" class="back-link">← 返回投喂记录队列</Link>

      <div class="page-header">
        <h1>
          {r.pond_name} - {r.feeding_date}
          <small>v{r.version} · {r.category_display}</small>
        </h1>
        <div style="display:flex;gap:6px;align-items:center;">
          <span class={`badge badge-${r.status}`} style="font-size:14px;padding:6px 14px;">{r.status_display}</span>
          {r.is_urgent && <span class="badge badge-urgent">临期</span>}
          {r.is_overdue && <span class="badge badge-overdue">逾期</span>}
        </div>
      </div>

      <div class="card" style="padding:12px 20px;">
        <div class="user-switcher">
          <span style="font-size:12px;color:var(--color-gray-500);">切换角色:</span>
          {ROLES.map((ro) => (
            <button
              key={ro.role}
              class={`user-btn ${selectedRole.value === ro.role ? "active" : ""}`}
              onClick$={() => handleRoleSwitch(ro.role)}
            >
              {ro.icon} {ro.label}
            </button>
          ))}
          <span style="font-size:12px;color:var(--color-gray-500);margin-left:8px;">
            当前: {currentUser.value.role_display} ({currentUser.value.username})
          </span>
        </div>
      </div>

      {actionMsg.value && <div class="alert alert-success">{actionMsg.value}</div>}
      {actionError.value && <div class="alert alert-error">{actionError.value}</div>}

      <div class="card">
        <div class="detail-grid">
          <div class="detail-field">
            <div class="field-label">塘口名称</div>
            <div class="field-value">{r.pond_name}</div>
          </div>
          <div class="detail-field">
            <div class="field-label">投喂日期</div>
            <div class="field-value">{r.feeding_date}</div>
          </div>
          <div class="detail-field">
            <div class="field-label">饲料类型</div>
            <div class="field-value">{r.feed_type}</div>
          </div>
          <div class="detail-field">
            <div class="field-label">投喂量</div>
            <div class="field-value">{r.feed_quantity} kg</div>
          </div>
          <div class="detail-field">
            <div class="field-label">当前处理人</div>
            <div class="field-value">{r.current_handler_role_display}{r.current_handler_name ? ` (${r.current_handler_name})` : ""}</div>
          </div>
          <div class="detail-field">
            <div class="field-label">创建人</div>
            <div class="field-value">{r.created_by_name || "-"}</div>
          </div>
          <div class="detail-field">
            <div class="field-label">处理类别</div>
            <div class="field-value"><span class={`badge badge-${r.category}`}>{r.category_display}</span></div>
          </div>
          <div class="detail-field">
            <div class="field-label">版本号</div>
            <div class="field-value"><span class="version-badge">v{r.version}</span></div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="section-title">证据摘要</div>
        <div class="evidence-tabs">
          <button
            class={`evidence-tab ${activeTab.value === "plan" ? "active" : ""}`}
            onClick$={() => { activeTab.value = "plan"; }}
          >
            📋 投喂计划
          </button>
          <button
            class={`evidence-tab ${activeTab.value === "execution" ? "active" : ""}`}
            onClick$={() => { activeTab.value = "execution"; }}
          >
            ✅ 执行登记
          </button>
          <button
            class={`evidence-tab ${activeTab.value === "material" ? "active" : ""}`}
            onClick$={() => { activeTab.value = "material"; }}
          >
            💰 用料核算
          </button>
        </div>
        <div class="evidence-content">
          {activeTab.value === "plan" && (r.feeding_plan_summary || "暂无投喂计划摘要")}
          {activeTab.value === "execution" && (r.execution_summary || "暂无执行登记摘要")}
          {activeTab.value === "material" && (r.material_summary || "暂无用料核算摘要")}
        </div>
      </div>

      <div class="card">
        <div class="section-title">附件</div>
        {r.attachments.length === 0 && <p style="font-size:13px;color:var(--color-gray-500);">暂无附件</p>}
        <div class="attachment-list">
          {r.attachments.map((a) => (
            <div key={a.id} class="attachment-item">
              <span class="file-icon">📎</span>
              <span>{a.file_name}</span>
              <span style="margin-left:auto;font-size:11px;color:var(--color-gray-500);">{a.uploaded_by_name} · {new Date(a.uploaded_at).toLocaleString("zh-CN")}</span>
            </div>
          ))}
        </div>
        <div style="margin-top:12px;">
          <label class="btn btn-outline btn-sm" style="cursor:pointer;">
            📎 上传附件
            <input type="file" style="display:none;" onChange$={handleFileUpload} />
          </label>
        </div>
      </div>

      {canSubmit && (
        <div class="card" style="border-left:3px solid var(--color-primary);">
          <div class="section-title">
            {r.status === "draft" ? "提交处理" : "复核通过"}
          </div>
          <p style="font-size:13px;color:var(--color-gray-500);margin-bottom:10px;">
            当前角色: {currentUser.value.role_display} → 确认后将流转至{
              r.status === "draft" ? "水质工程师" : "基地负责人"
            }
          </p>
          <div class="form-group">
            <label>处理备注</label>
            <textarea
              rows={3}
              value={submitNote.value}
              onInput$={(e: any) => { submitNote.value = e.target.value; }}
              placeholder="请填写处理备注（可选）"
            />
          </div>
          <button class="btn btn-primary" onClick$={handleSubmit}>
            {r.status === "draft" ? "确认提交" : "复核通过"}
          </button>
        </div>
      )}

      {canReturn && (
        <div class="card" style="border-left:3px solid var(--color-danger);">
          <div class="section-title">退回补正</div>
          <p style="font-size:13px;color:var(--color-gray-500);margin-bottom:10px;">
            当前角色: {currentUser.value.role_display} → 退回后塘口管理员需补正重新提交
          </p>
          <div class="form-group">
            <label>退回原因（必填）</label>
            <textarea
              rows={3}
              value={returnNote.value}
              onInput$={(e: any) => { returnNote.value = e.target.value; }}
              placeholder="请填写退回补正原因"
            />
          </div>
          <button class="btn btn-danger" onClick$={handleReturn}>退回塘口管理员补正</button>
        </div>
      )}

      {canArchiveConfirm && (
        <div class="card" style="border-left:3px solid var(--color-success);">
          <div class="section-title">归档终审确认</div>
          <p style="font-size:13px;color:var(--color-gray-500);margin-bottom:10px;">
            当前角色: {currentUser.value.role_display} → 基地负责人最终确认归档
          </p>
          <div class="form-group">
            <label>终审备注</label>
            <textarea
              rows={3}
              value={submitNote.value}
              onInput$={(e: any) => { submitNote.value = e.target.value; }}
              placeholder="请填写终审确认备注（可选）"
            />
          </div>
          <button class="btn btn-primary" onClick$={handleArchiveConfirm}>确认归档（终审）</button>
        </div>
      )}

      {canCorrect && (
        <div class="card">
          <div class="section-title">补正操作</div>
          <p style="font-size:13px;color:var(--color-danger);margin-bottom:10px;">
            此记录已被退回补正，请修改后重新提交
          </p>
          {!showCorrectionForm.value && (
            <button class="btn btn-danger" onClick$={() => { showCorrectionForm.value = true; }}>开始补正</button>
          )}
          {showCorrectionForm.value && (
            <div class="correction-form">
              <h4>补正表单</h4>
              <div class="form-group">
                <label>塘口名称</label>
                <input
                  type="text"
                  value={correctionData.value.pond_name}
                  onInput$={(e: any) => { correctionData.value = { ...correctionData.value, pond_name: e.target.value }; }}
                  placeholder={r.pond_name}
                />
              </div>
              <div class="form-group">
                <label>投喂量(kg)</label>
                <input
                  type="number"
                  value={correctionData.value.feed_quantity}
                  onInput$={(e: any) => { correctionData.value = { ...correctionData.value, feed_quantity: e.target.value }; }}
                  placeholder={String(r.feed_quantity)}
                />
              </div>
              <div class="form-group">
                <label>执行登记摘要</label>
                <textarea
                  rows={3}
                  value={correctionData.value.execution_summary}
                  onInput$={(e: any) => { correctionData.value = { ...correctionData.value, execution_summary: e.target.value }; }}
                  placeholder={r.execution_summary}
                />
              </div>
              <div style="display:flex;gap:8px;">
                <button class="btn btn-primary" onClick$={handleCorrection}>保存补正</button>
                <button class="btn btn-outline" onClick$={() => { showCorrectionForm.value = false; }}>取消</button>
              </div>
            </div>
          )}
        </div>
      )}

      <div class="card">
        <div class="section-title">状态流转记录</div>
        {r.transitions.length === 0 && <p style="font-size:13px;color:var(--color-gray-500);">暂无流转记录</p>}
        <div class="timeline">
          {r.transitions.map((t) => (
            <div key={t.id} class="timeline-item">
              <div class="timeline-time">{new Date(t.created_at).toLocaleString("zh-CN")}</div>
              <div class="timeline-content">
                <strong>{t.handler_role_display}</strong>
                {t.handler_name && ` (${t.handler_name})`}
                ：{STATUS_MAP[t.from_status] || t.from_status} → {STATUS_MAP[t.to_status] || t.to_status}
                {t.note && <span style="color:var(--color-gray-500);"> — {t.note}</span>}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div class="card">
        <div class="section-title">审计备注</div>
        <div class="note-list">
          {r.audit_notes.map((n) => (
            <div key={n.id} class="note-item">
              <div class="note-meta">
                {n.role_display}{n.author_name && ` (${n.author_name})`} · {new Date(n.created_at).toLocaleString("zh-CN")}
              </div>
              <div class="note-content">{n.content}</div>
            </div>
          ))}
        </div>
        <div style="margin-top:12px;display:flex;gap:8px;">
          <input
            type="text"
            value={newNote.value}
            onInput$={(e: any) => { newNote.value = e.target.value; }}
            placeholder="添加审计备注..."
            style="flex:1;padding:8px 12px;border:1px solid var(--color-gray-300);border-radius:var(--radius-sm);"
          />
          <button class="btn btn-outline btn-sm" onClick$={handleAddNote}>添加</button>
        </div>
      </div>
    </div>
  );
});

export const head: DocumentHead = {
  title: "投喂记录详情",
};
