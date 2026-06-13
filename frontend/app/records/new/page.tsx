"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import AppLayout from "@/components/AppLayout";
import { useAuth } from "@/lib/auth-context";
import { createRecord } from "@/lib/api";

export default function NewRecordPage() {
  const { user } = useAuth();
  const router = useRouter();

  const [formData, setFormData] = useState({
    record_no: "",
    patient_name: "",
    gender: "",
    age: "",
    department: user?.role === "DEPT_SECRETARY" ? user.department || "" : "",
    admitting_diagnosis: "",
    discharge_diagnosis: "",
    admission_date: "",
    discharge_date: "",
    attending_doctor: "",
    qc_deadline: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const isDeptSecretary = user?.role === "DEPT_SECRETARY";

  const handleChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    setError("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.record_no.trim()) {
      setError("请输入病历号");
      return;
    }
    if (!formData.patient_name.trim()) {
      setError("请输入患者姓名");
      return;
    }
    if (!formData.department.trim()) {
      setError("请输入科室");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const payload: Record<string, any> = {
        record_no: formData.record_no.trim(),
        patient_name: formData.patient_name.trim(),
        gender: formData.gender || null,
        age: formData.age ? Number(formData.age) : null,
        department: formData.department.trim(),
        admitting_diagnosis: formData.admitting_diagnosis.trim() || null,
        discharge_diagnosis: formData.discharge_diagnosis.trim() || null,
        admission_date: formData.admission_date || null,
        discharge_date: formData.discharge_date || null,
        attending_doctor: formData.attending_doctor.trim() || null,
        qc_deadline: formData.qc_deadline || null,
      };
      await createRecord(payload);
      router.push("/records");
    } catch (err: any) {
      setError(err.message || "创建失败");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppLayout>
      <div className="breadcrumb">
        <a onClick={() => router.push("/records")}>病历整改单</a> / 新建
      </div>

      <div className="card">
        <div className="card-header">新建病历整改单</div>
        <div className="card-body">
          {error && <div className="alert alert-error">{error}</div>}

          <form onSubmit={handleSubmit}>
            <h3 className="section-title">患者信息</h3>
            <div className="detail-grid">
              <div className="form-item">
                <label className="form-label required">病历号</label>
                <input
                  type="text"
                  className="form-input"
                  value={formData.record_no}
                  onChange={(e) => handleChange("record_no", e.target.value)}
                  placeholder="请输入病历号"
                />
              </div>
              <div className="form-item">
                <label className="form-label required">患者姓名</label>
                <input
                  type="text"
                  className="form-input"
                  value={formData.patient_name}
                  onChange={(e) => handleChange("patient_name", e.target.value)}
                  placeholder="请输入患者姓名"
                />
              </div>
              <div className="form-item">
                <label className="form-label">性别</label>
                <select
                  className="form-select"
                  value={formData.gender}
                  onChange={(e) => handleChange("gender", e.target.value)}
                >
                  <option value="">请选择</option>
                  <option value="男">男</option>
                  <option value="女">女</option>
                </select>
              </div>
              <div className="form-item">
                <label className="form-label">年龄</label>
                <input
                  type="number"
                  className="form-input"
                  value={formData.age}
                  onChange={(e) => handleChange("age", e.target.value)}
                  placeholder="请输入年龄"
                  min="0"
                  max="200"
                />
              </div>
              <div className="form-item">
                <label className="form-label required">科室</label>
                <input
                  type="text"
                  className="form-input"
                  value={formData.department}
                  onChange={(e) => handleChange("department", e.target.value)}
                  placeholder="请输入科室"
                  disabled={isDeptSecretary}
                />
              </div>
              <div className="form-item">
                <label className="form-label">主管医生</label>
                <input
                  type="text"
                  className="form-input"
                  value={formData.attending_doctor}
                  onChange={(e) => handleChange("attending_doctor", e.target.value)}
                  placeholder="请输入主管医生"
                />
              </div>
              <div className="form-item">
                <label className="form-label">入院日期</label>
                <input
                  type="date"
                  className="form-input"
                  value={formData.admission_date}
                  onChange={(e) => handleChange("admission_date", e.target.value)}
                />
              </div>
              <div className="form-item">
                <label className="form-label">出院日期</label>
                <input
                  type="date"
                  className="form-input"
                  value={formData.discharge_date}
                  onChange={(e) => handleChange("discharge_date", e.target.value)}
                />
              </div>
            </div>

            <h3 className="section-title" style={{ marginTop: 24 }}>诊断信息</h3>
            <div className="form-item">
              <label className="form-label">入院诊断</label>
              <textarea
                className="form-textarea"
                value={formData.admitting_diagnosis}
                onChange={(e) => handleChange("admitting_diagnosis", e.target.value)}
                placeholder="请输入入院诊断"
                rows={3}
              />
            </div>
            <div className="form-item">
              <label className="form-label">出院诊断</label>
              <textarea
                className="form-textarea"
                value={formData.discharge_diagnosis}
                onChange={(e) => handleChange("discharge_diagnosis", e.target.value)}
                placeholder="请输入出院诊断"
                rows={3}
              />
            </div>

            <h3 className="section-title" style={{ marginTop: 24 }}>质控信息</h3>
            <div className="form-item">
              <label className="form-label">质控截止日期</label>
              <input
                type="date"
                className="form-input"
                value={formData.qc_deadline}
                onChange={(e) => handleChange("qc_deadline", e.target.value)}
              />
            </div>

            <div style={{ marginTop: 24, display: "flex", gap: 12 }}>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={submitting}
              >
                {submitting ? "提交中..." : "创建病历整改单"}
              </button>
              <button
                type="button"
                className="btn btn-default"
                onClick={() => router.push("/records")}
              >
                取消
              </button>
            </div>
          </form>
        </div>
      </div>
    </AppLayout>
  );
}
