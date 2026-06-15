import { component$, useSignal, $ } from "@builder.io/qwik";
import type { DocumentHead } from "@builder.io/qwik-city";
import { Link, useNavigate } from "@builder.io/qwik-city";
import { createRecord, getCurrentUser } from "../../../services/api";
import type { UserInfo } from "../../../types";

export default component$(() => {
  const nav = useNavigate();
  const currentUser = useSignal<UserInfo>({ id: 0, username: "", role: "", role_display: "" });
  const error = useSignal("");
  const submitting = useSignal(false);

  const form = useSignal({
    pond_name: "",
    feeding_date: "",
    feed_type: "",
    feed_quantity: "",
    category: "smooth",
    feeding_plan_summary: "",
    execution_summary: "",
    material_summary: "",
    is_urgent: false,
    is_overdue: false,
  });

  const loadUser = $(async () => {
    try {
      currentUser.value = await getCurrentUser();
    } catch {}
  });

  loadUser();

  const handleSubmit = $(async () => {
    error.value = "";
    const f = form.value;
    if (!f.pond_name || !f.feeding_date || !f.feed_type || !f.feed_quantity) {
      error.value = "请填写塘口名称、投喂日期、饲料类型和投喂量";
      return;
    }
    submitting.value = true;
    try {
      const record = await createRecord({
        pond_name: f.pond_name,
        feeding_date: f.feeding_date,
        feed_type: f.feed_type,
        feed_quantity: parseFloat(f.feed_quantity),
        category: f.category,
        feeding_plan_summary: f.feeding_plan_summary,
        execution_summary: f.execution_summary,
        material_summary: f.material_summary,
        is_urgent: f.is_urgent,
        is_overdue: f.is_overdue,
      });
      nav(`/feeding/${record.id}`);
    } catch (e: any) {
      error.value = e.message || "创建失败";
    } finally {
      submitting.value = false;
    }
  });

  return (
    <div class="page-container">
      <Link href="/" class="back-link">← 返回投喂记录队列</Link>

      <div class="page-header">
        <h1>新建投喂记录</h1>
      </div>

      {error.value && <div class="alert alert-error">{error.value}</div>}

      <div class="card">
        <div class="section-title">基本信息</div>
        <div class="form-row">
          <div class="form-group">
            <label>塘口名称 *</label>
            <input
              type="text"
              value={form.value.pond_name}
              onInput$={(e: any) => { form.value = { ...form.value, pond_name: e.target.value }; }}
              placeholder="例如：1号塘"
            />
          </div>
          <div class="form-group">
            <label>投喂日期 *</label>
            <input
              type="date"
              value={form.value.feeding_date}
              onInput$={(e: any) => { form.value = { ...form.value, feeding_date: e.target.value }; }}
            />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>饲料类型 *</label>
            <input
              type="text"
              value={form.value.feed_type}
              onInput$={(e: any) => { form.value = { ...form.value, feed_type: e.target.value }; }}
              placeholder="例如：配合饲料A"
            />
          </div>
          <div class="form-group">
            <label>投喂量(kg) *</label>
            <input
              type="number"
              step="0.01"
              value={form.value.feed_quantity}
              onInput$={(e: any) => { form.value = { ...form.value, feed_quantity: e.target.value }; }}
              placeholder="0.00"
            />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>处理类别</label>
            <select
              value={form.value.category}
              onChange$={(e: any) => { form.value = { ...form.value, category: e.target.value }; }}
            >
              <option value="smooth">顺利</option>
              <option value="shortage">缺料</option>
              <option value="overtime">超时</option>
              <option value="returned">退回补正</option>
              <option value="conflict">状态冲突</option>
            </select>
          </div>
          <div class="form-group">
            <label>标记</label>
            <div style="display:flex;gap:16px;padding-top:8px;">
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
                <input
                  type="checkbox"
                  checked={form.value.is_urgent}
                  onChange$={(e: any) => { form.value = { ...form.value, is_urgent: e.target.checked }; }}
                />
                临期
              </label>
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
                <input
                  type="checkbox"
                  checked={form.value.is_overdue}
                  onChange$={(e: any) => { form.value = { ...form.value, is_overdue: e.target.checked }; }}
                />
                逾期
              </label>
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="section-title">证据摘要</div>
        <div class="form-group">
          <label>投喂计划摘要</label>
          <textarea
            rows={3}
            value={form.value.feeding_plan_summary}
            onInput$={(e: any) => { form.value = { ...form.value, feeding_plan_summary: e.target.value }; }}
            placeholder="描述投喂计划..."
          />
        </div>
        <div class="form-group">
          <label>执行登记摘要</label>
          <textarea
            rows={3}
            value={form.value.execution_summary}
            onInput$={(e: any) => { form.value = { ...form.value, execution_summary: e.target.value }; }}
            placeholder="描述执行情况..."
          />
        </div>
        <div class="form-group">
          <label>用料核算摘要</label>
          <textarea
            rows={3}
            value={form.value.material_summary}
            onInput$={(e: any) => { form.value = { ...form.value, material_summary: e.target.value }; }}
            placeholder="描述用料核算..."
          />
        </div>
      </div>

      <div style="display:flex;gap:10px;">
        <button class="btn btn-primary" onClick$={handleSubmit} disabled={submitting.value}>
          {submitting.value ? "创建中..." : "创建记录"}
        </button>
        <Link href="/" class="btn btn-outline">取消</Link>
      </div>
    </div>
  );
});

export const head: DocumentHead = {
  title: "新建投喂记录",
};
