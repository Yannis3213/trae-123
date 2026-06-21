"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { todayString, addDays, formatDate } from "@/lib/utils";

export default function NewRecordPage() {
  const router = useRouter();
  const { user, users } = useAuth();

  const [form, setForm] = useState({
    title: "",
    crop_type: "小麦",
    field_name: "东河一号田",
    acreage: 10,
    priority: "中",
    deadline: addDays(todayString(), 10),
    field_manager: user?.id || 0,
    appointment_date: addDays(todayString(), 9),
    appointment_time: "08:00-12:00",
    appointment_equipment: "联合收割机 x2",
    appointment_workers: 8,
    appointment_notes: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [toastType, setToastType] = useState<"success" | "error">("success");

  useEffect(() => {
    if (user) {
      setForm((f) => ({ ...f, field_manager: user.role === "田间管理员" ? user.id : f.field_manager }));
    }
  }, [user?.id]);

  const fieldManagers = users.filter((u) => u.role === "田间管理员");

  const showToast = (msg: string, type: "success" | "error" = "success") => {
    setToast(msg);
    setToastType(type);
    setTimeout(() => setToast(null), 2400);
  };

  const submit = async () => {
    if (!form.title.trim()) {
      showToast("请输入标题", "error");
      return;
    }
    if (!form.deadline) {
      showToast("请选择截止时间", "error");
      return;
    }
    if (!form.field_manager) {
      showToast("请指定田间管理员", "error");
      return;
    }
    setSubmitting(true);
    try {
      const rec = await api.createRecord({
        title: form.title.trim(),
        crop_type: form.crop_type,
        field_name: form.field_name,
        acreage: Number(form.acreage) || 0,
        priority: form.priority,
        deadline: form.deadline,
        field_manager: Number(form.field_manager),
        appointment: {
          appointment_date: form.appointment_date,
          appointment_time: form.appointment_time,
          appointment_equipment: form.appointment_equipment,
          appointment_workers: Number(form.appointment_workers) || 0,
          appointment_notes: form.appointment_notes,
        },
      });
      showToast("采收记录创建成功", "success");
      setTimeout(() => router.push(`/records/${rec.id}`), 800);
    } catch (e: any) {
      showToast(e.message || "创建失败", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="breadcrumb">
        <a href="/records">采收记录列表</a> / 新建采收记录
      </div>

      <div className="card">
        <h3>📝 发起采收记录（田间管理员）</h3>
        <div className="form-grid">
          <div className="form-field">
            <label>
              标题<span className="required">*</span>
            </label>
            <input
              type="text"
              placeholder="例如：东河一号田小麦采收-6月30日"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label>
              截止时间<span className="required">*</span>
            </label>
            <input
              type="date"
              value={form.deadline}
              onChange={(e) => setForm({ ...form, deadline: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label>作物类型</label>
            <select value={form.crop_type} onChange={(e) => setForm({ ...form, crop_type: e.target.value })}>
              <option>小麦</option>
              <option>水稻</option>
              <option>玉米</option>
              <option>大豆</option>
              <option>番茄</option>
              <option>黄瓜</option>
              <option>茄子</option>
              <option>青椒</option>
              <option>草莓</option>
              <option>西瓜</option>
            </select>
          </div>
          <div className="form-field">
            <label>田块名称</label>
            <select value={form.field_name} onChange={(e) => setForm({ ...form, field_name: e.target.value })}>
              <option>东河一号田</option>
              <option>东河二号田</option>
              <option>西河一号田</option>
              <option>西河二号田</option>
              <option>南坡试验田</option>
              <option>北洼丰产田</option>
            </select>
          </div>
          <div className="form-field">
            <label>面积（亩）</label>
            <input
              type="number"
              min="0"
              step="0.1"
              value={form.acreage}
              onChange={(e) => setForm({ ...form, acreage: e.target.value as any })}
            />
          </div>
          <div className="form-field">
            <label>优先级</label>
            <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
              <option value="高">高</option>
              <option value="中">中</option>
              <option value="低">低</option>
            </select>
          </div>
          <div className="form-field full">
            <label>
              田间管理员<span className="required">*</span>
            </label>
            <select
              value={form.field_manager}
              onChange={(e) => setForm({ ...form, field_manager: e.target.value as any })}
            >
              <option value={0}>请选择田间管理员</option>
              {fieldManagers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name} - {u.department || ""}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="section-card">
        <div className="section-head">
          <h4>📅 采收预约</h4>
          <span className="status-pill pending">待农技员核验</span>
        </div>
        <div className="section-body">
          <div className="form-grid three">
            <div className="form-field">
              <label>预约采收日期</label>
              <input
                type="date"
                value={form.appointment_date}
                onChange={(e) => setForm({ ...form, appointment_date: e.target.value })}
              />
            </div>
            <div className="form-field">
              <label>预约时段</label>
              <input
                type="text"
                value={form.appointment_time}
                onChange={(e) => setForm({ ...form, appointment_time: e.target.value })}
                placeholder="例如：08:00-12:00"
              />
            </div>
            <div className="form-field">
              <label>采收设备</label>
              <input
                type="text"
                value={form.appointment_equipment}
                onChange={(e) => setForm({ ...form, appointment_equipment: e.target.value })}
              />
            </div>
            <div className="form-field">
              <label>参与工人数量</label>
              <input
                type="number"
                min="0"
                value={form.appointment_workers}
                onChange={(e) => setForm({ ...form, appointment_workers: e.target.value as any })}
              />
            </div>
            <div className="form-field full">
              <label>备注</label>
              <textarea
                rows={3}
                value={form.appointment_notes}
                onChange={(e) => setForm({ ...form, appointment_notes: e.target.value })}
                placeholder="采收注意事项、田块特殊情况等"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="actions-row">
        <button
          className="btn primary"
          onClick={submit}
          disabled={submitting}
          style={{ padding: "10px 22px" }}
        >
          {submitting ? "创建中…" : "🚀 发起采收记录"}
        </button>
        <button className="btn default" onClick={() => router.back()}>
          返回
        </button>
      </div>

      {toast && <div className={`toast ${toastType}`}>{toast}</div>}
    </div>
  );
}
