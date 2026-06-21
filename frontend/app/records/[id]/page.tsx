"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type {
  HarvestRecord,
  OperationLog,
  ExceptionLog,
  AppointmentData,
  WarehousingData,
  HandoverData,
  RoleType,
} from "@/lib/types";
import {
  formatDate,
  STATUS_CLASSES,
  deadlineClass,
} from "@/lib/utils";

export default function RecordDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { user, users, effectiveRole } = useAuth();

  const id = Number(params?.id);
  const [record, setRecord] = useState<HarvestRecord | null>(null);
  const [logs, setLogs] = useState<{ operations: OperationLog[]; exceptions: ExceptionLog[] }>({
    operations: [],
    exceptions: [],
  });
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [showExceptionModal, setShowExceptionModal] = useState(false);
  const [exceptionReason, setExceptionReason] = useState("");
  const [exceptionStage, setExceptionStage] = useState("分级入库");
  const [notes, setNotes] = useState("");
  const [evidence, setEvidence] = useState("");
  const [resolution, setResolution] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [editAppt, setEditAppt] = useState(false);
  const [editWh, setEditWh] = useState(false);
  const [editHd, setEditHd] = useState(false);

  const [appt, setAppt] = useState<AppointmentData>({});
  const [wh, setWh] = useState<WarehousingData>({});
  const [hd, setHandover] = useState<HandoverData>({});

  const load = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [r, l] = await Promise.all([api.getRecord(id), api.getLogs(id)]);
      setRecord(r);
      setLogs(l);
      setAppt({
        appointment_date: r.appointment_date || undefined,
        appointment_time: r.appointment_time || undefined,
        appointment_equipment: r.appointment_equipment || undefined,
        appointment_workers: r.appointment_workers,
        appointment_notes: r.appointment_notes || undefined,
      });
      setWh({
        grade_superior: r.grade_superior,
        grade_normal: r.grade_normal,
        grade_inferior: r.grade_inferior,
        warehouse_no: r.warehouse_no || undefined,
        warehousing_notes: r.warehousing_notes || undefined,
      });
      setHandover({
        buyer_name: r.buyer_name || undefined,
        sale_weight: r.sale_weight,
        sale_unit_price: r.sale_unit_price,
        handover_notes: r.handover_notes || undefined,
      });
    } catch (e: any) {
      setErr(e.message || "加载失败");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [id]);

  const showToast = (msg: string, type: "success" | "error" = "success") => {
    setToast(msg);
    setToastType(type);
    setTimeout(() => setToast(null), 2400);
  };

  const action = async (type: string) => {
    if (!record || !user) return;
    setSubmitting(true);
    try {
      const evidenceList = evidence
        ? evidence.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean)
        : [];
      const data: any = {
        action: type,
        role: effectiveRole,
        operator_id: user.id,
        notes: notes || undefined,
        evidence_urls: evidenceList.length ? evidenceList : undefined,
      };
      if (editAppt) data.appointment = appt;
      if (editWh) data.warehousing = wh;
      if (editHd) data.handover = hd;

      if (type === "exception") {
        data.exception_reason = exceptionReason;
        data.exception_stage = exceptionStage;
      }
      if (type === "reassign") {
        data.resolution = resolution || undefined;
      }
      const r = await api.processRecord(record.id, data);
      setRecord(r);
      const freshLogs = await api.getLogs(r.id);
      setLogs(freshLogs);
      setEditAppt(false);
      setEditWh(false);
      setEditHd(false);
      setNotes("");
      setEvidence("");
      setResolution("");
      setExceptionReason("");
      setShowExceptionModal(false);
      showToast("操作成功", "success");
      // 让列表页也同步：router.refresh 配合服务端组件
      router.refresh();
    } catch (e: any) {
      showToast(e.message || "操作失败", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const saveRectify = async () => {
    if (!record || !user) return;
    if (!editAppt && !editWh && !editHd) {
      showToast("请先编辑需要补正的区域", "error");
      return;
    }
    setSubmitting(true);
    try {
      const evidenceList = evidence
        ? evidence.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean)
        : [];
      const data: any = {
        evidence_urls: evidenceList.length ? evidenceList : record.evidence_urls,
      };
      if (editAppt) data.appointment = appt;
      if (editWh) data.warehousing = wh;
      if (editHd) data.handover = hd;
      const r = await api.updateRecord(record.id, data, user.id);
      setRecord(r);
      setLogs(await api.getLogs(r.id));
      setEditAppt(false);
      setEditWh(false);
      setEditHd(false);
      setEvidence("");
      showToast("补正已保存，操作记录已留痕", "success");
      router.refresh();
    } catch (e: any) {
      showToast(e.message || "补正失败", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const stepIndex = useMemo(() => {
    if (!record) return 0;
    if (record.status === "签收完成") return 3;
    if (record.current_role === "合作社主任") return 2;
    if (record.current_role === "农技员") return 1;
    return 0;
  }, [record]);

  if (loading) return <div>加载中…</div>;
  if (err) return <div style={{ color: "var(--danger)" }}>❌ {err}</div>;
  if (!record) return <div>采收记录不存在</div>;

  const techUsers = users.filter((u) => u.role === "农技员");
  const directorUsers = users.filter((u) => u.role === "合作社主任");

  const totalGrade = (wh.grade_superior || 0) + (wh.grade_normal || 0) + (wh.grade_inferior || 0);
  const saleAmount = (hd.sale_weight || 0) * (hd.sale_unit_price || 0);

  const unresolvedExceptions = logs.exceptions.filter((e) => !e.resolved);
  const isExceptionReturned = record.status === "异常回传";
  const isMyFieldManager = user && record.field_manager === user.id;

  return (
    <div>
      <div className="breadcrumb">
        <Link href="/records">采收记录列表</Link> / {record.record_no}
      </div>

      <div className="meta-row">
        <div className="item">
          <span className="k">单据编号</span>
          <span className="v">{record.record_no}</span>
        </div>
        <div className="item">
          <span className="k">标题</span>
          <span className="v">{record.title}</span>
        </div>
        <div className="item">
          <span className="k">当前状态</span>
          <span className="v">
            <span className={`badge ${STATUS_CLASSES[record.status] || ""}`}>
              {record.status}
            </span>
          </span>
        </div>
        <div className="item">
          <span className="k">当前办理角色</span>
          <span className="v" style={{ color: "var(--primary-dark)" }}>
            {record.current_role}
          </span>
        </div>
        <div className="item">
          <span className="k">优先级</span>
          <span className="v">
            <span className={`priority-tag ${record.priority}`}>{record.priority}</span>
          </span>
        </div>
        <div className="item">
          <span className="k">截止时间</span>
          <span className={`v ${deadlineClass(record.deadline, record.status)}`}>
            {formatDate(record.deadline)}
          </span>
        </div>
        <div className="item">
          <span className="k">作物</span>
          <span className="v">{record.crop_type}</span>
        </div>
        <div className="item">
          <span className="k">田块</span>
          <span className="v">{record.field_name}（{record.acreage} 亩）</span>
        </div>
        <div className="item">
          <span className="k">田间管理员</span>
          <span className="v">{record.field_manager_user?.full_name || "-"}</span>
        </div>
        <div className="item">
          <span className="k">农技员</span>
          <span className="v">{record.agri_tech_user?.full_name || "待指派"}</span>
        </div>
        <div className="item">
          <span className="k">合作社主任</span>
          <span className="v">{record.director_user?.full_name || "待确认"}</span>
        </div>
      </div>

      {isExceptionReturned && (
        <div
          className="card"
          style={{
            background: "linear-gradient(135deg,#fff5f5 0%,#fffcbf 100%)",
            border: "1px solid #fc8181",
            boxShadow: "0 4px 12px rgba(197,48,48,0.08)",
          }}
        >
          <h3 style={{ color: "var(--danger)", marginTop: 0 }}>
            ⚠ 异常回传 —— 待田间管理员补正并重提
          </h3>
          {unresolvedExceptions.length === 0 ? (
            <div style={{ color: "var(--gray-600)" }}>
              未找到待解决的异常登记，但单据状态为异常回传。请补正后重新提交。
            </div>
          ) : (
            unresolvedExceptions.map((e) => (
              <div
                key={e.id}
                style={{
                  padding: "12px 16px",
                  background: "#fff",
                  borderRadius: 8,
                  marginBottom: 10,
                  border: "1px dashed #fc8181",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: 6,
                    fontSize: 12,
                    color: "var(--gray-500)",
                  }}
                >
                  <span>
                    <strong style={{ color: "var(--danger)" }}>【{e.stage}】</strong>
                    登记人：{e.reporter_name}（{e.reporter_role}） · {formatDate(e.created_at, true)}
                  </span>
                </div>
                <div style={{ fontWeight: 600, color: "var(--gray-800)", marginBottom: 6 }}>
                  异常原因：{e.reason}
                </div>
                {e.evidence_urls?.length > 0 && (
                  <div className="tag-list">
                    {e.evidence_urls.map((u, i) => (
                      <a
                        key={i}
                        href={u}
                        target="_blank"
                        rel="noreferrer"
                        style={{
                          padding: "2px 8px",
                          background: "var(--gray-100)",
                          borderRadius: 4,
                          fontSize: 11,
                          color: "var(--primary)",
                        }}
                      >
                        🔗 异常证据{i + 1}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
          {isMyFieldManager ? (
            <div style={{ marginTop: 8, fontSize: 13, color: "var(--gray-700)" }}>
              ✅ 您是该单据的田间管理员，请在下方三大区域点击「补正/编辑」，
              填写修改内容和补正证据，然后使用「保存补正并重新提交至农技员」按钮推进流程。
            </div>
          ) : (
            <div style={{ marginTop: 8, fontSize: 13, color: "var(--gray-600)" }}>
              💡 请通知该单据的田间管理员
              <strong style={{ color: "var(--primary-dark)" }}>
                （{record.field_manager_user?.full_name || "-"}）
              </strong>
              登录系统进行补正后重新提交。
            </div>
          )}
        </div>
      )}

      <div className="step-bar">
        {[
          { name: "田间管理员发起", role: "田间管理员" },
          { name: "农技员处理", role: "农技员" },
          { name: "主任确认", role: "合作社主任" },
          { name: "签收完成", role: "-" },
        ].map((s, i) => (
          <div
            key={i}
            className={`step ${stepIndex > i ? "done" : stepIndex === i ? "active" : ""}`}
          >
            <div className="num">{stepIndex > i ? "✓" : i + 1}</div>
            <div className="txt">{s.name}</div>
          </div>
        ))}
      </div>

      <div className="section-card">
        <div className="section-head">
          <h4>📅 采收预约（田间管理员发起 / 农技员核验）</h4>
          <div style={{ display: "flex", gap: 8 }}>
            <span className={`status-pill ${record.appointment_booked ? "pending" : ""}`}>
              {record.appointment_booked ? "已发起" : "未发起"}
            </span>
            <span className={`status-pill ${record.appointment_verified ? "verified" : ""}`}>
              {record.appointment_verified ? "已核验" : "待核验"}
            </span>
            {!editAppt ? (
              <button
                className="btn default"
                onClick={() => setEditAppt(true)}
                disabled={record.status === "签收完成"}
              >
                ✎ 补正 / 编辑
              </button>
            ) : (
              <button className="btn accent" onClick={() => setEditAppt(false)}>
                取消编辑
              </button>
            )}
          </div>
        </div>
        <div className="section-body">
          <div className="form-grid three">
            <div className="form-field">
              <label>预约采收日期</label>
              <input
                type="date"
                disabled={!editAppt}
                value={appt.appointment_date || ""}
                onChange={(e) => setAppt({ ...appt, appointment_date: e.target.value })}
              />
            </div>
            <div className="form-field">
              <label>预约时段</label>
              <input
                type="text"
                disabled={!editAppt}
                value={appt.appointment_time || ""}
                onChange={(e) => setAppt({ ...appt, appointment_time: e.target.value })}
              />
            </div>
            <div className="form-field">
              <label>采收设备</label>
              <input
                type="text"
                disabled={!editAppt}
                value={appt.appointment_equipment || ""}
                onChange={(e) => setAppt({ ...appt, appointment_equipment: e.target.value })}
              />
            </div>
            <div className="form-field">
              <label>参与工人数量</label>
              <input
                type="number"
                min="0"
                disabled={!editAppt}
                value={appt.appointment_workers ?? 0}
                onChange={(e) =>
                  setAppt({
                    ...appt,
                    appointment_workers: Number(e.target.value) || 0,
                  })
                }
              />
            </div>
            <div className="form-field full">
              <label>预约备注</label>
              <textarea
                rows={2}
                disabled={!editAppt}
                value={appt.appointment_notes || ""}
                onChange={(e) => setAppt({ ...appt, appointment_notes: e.target.value })}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="section-card">
        <div className="section-head">
          <h4>📦 分级入库（农技员处理 / 主任复核）</h4>
          <div style={{ display: "flex", gap: 8 }}>
            <span className={`status-pill ${record.warehousing_completed ? "done" : ""}`}>
              {record.warehousing_completed ? "已入库" : "待入库"}
            </span>
            <span className={`status-pill ${record.warehousing_verified ? "verified" : ""}`}>
              {record.warehousing_verified ? "已复核" : "待复核"}
            </span>
            {!editWh ? (
              <button
                className="btn default"
                onClick={() => setEditWh(true)}
                disabled={record.status === "签收完成"}
              >
                ✎ 补正 / 编辑
              </button>
            ) : (
              <button className="btn accent" onClick={() => setEditWh(false)}>
                取消编辑
              </button>
            )}
          </div>
        </div>
        <div className="section-body">
          <div className="form-grid three">
            <div className="form-field">
              <label>优等品（kg）</label>
              <input
                type="number"
                min="0"
                step="0.01"
                disabled={!editWh}
                value={wh.grade_superior ?? 0}
                onChange={(e) =>
                  setWh({ ...wh, grade_superior: Number(e.target.value) || 0 })
                }
              />
            </div>
            <div className="form-field">
              <label>合格品（kg）</label>
              <input
                type="number"
                min="0"
                step="0.01"
                disabled={!editWh}
                value={wh.grade_normal ?? 0}
                onChange={(e) =>
                  setWh({ ...wh, grade_normal: Number(e.target.value) || 0 })
                }
              />
            </div>
            <div className="form-field">
              <label>不合格品（kg）</label>
              <input
                type="number"
                min="0"
                step="0.01"
                disabled={!editWh}
                value={wh.grade_inferior ?? 0}
                onChange={(e) =>
                  setWh({ ...wh, grade_inferior: Number(e.target.value) || 0 })
                }
              />
            </div>
            <div className="form-field">
              <label>
                合计
                <span style={{ color: "var(--primary-dark)", fontWeight: 700 }}>
                  {" "}
                  {totalGrade.toFixed(2)} kg
                </span>
              </label>
              <div
                style={{
                  padding: "8px 11px",
                  background: "var(--primary-light)",
                  borderRadius: 7,
                  fontWeight: 600,
                  color: "var(--primary-dark)",
                }}
              >
                {totalGrade.toFixed(2)} kg
              </div>
            </div>
            <div className="form-field">
              <label>入库仓库号</label>
              <input
                type="text"
                disabled={!editWh}
                value={wh.warehouse_no || ""}
                onChange={(e) => setWh({ ...wh, warehouse_no: e.target.value })}
              />
            </div>
            <div className="form-field full">
              <label>入库备注</label>
              <textarea
                rows={2}
                disabled={!editWh}
                value={wh.warehousing_notes || ""}
                onChange={(e) => setWh({ ...wh, warehousing_notes: e.target.value })}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="section-card">
        <div className="section-head">
          <h4>🚚 销售交接（合作社主任确认）</h4>
          <div style={{ display: "flex", gap: 8 }}>
            <span className={`status-pill ${record.handover_completed ? "done" : ""}`}>
              {record.handover_completed ? "已交接" : "待交接"}
            </span>
            <span className={`status-pill ${record.handover_verified ? "verified" : ""}`}>
              {record.handover_verified ? "已签收" : "待签收"}
            </span>
            {!editHd ? (
              <button
                className="btn default"
                onClick={() => setEditHd(true)}
                disabled={record.status === "签收完成"}
              >
                ✎ 补正 / 编辑
              </button>
            ) : (
              <button className="btn accent" onClick={() => setEditHd(false)}>
                取消编辑
              </button>
            )}
          </div>
        </div>
        <div className="section-body">
          <div className="form-grid three">
            <div className="form-field">
              <label>收购方</label>
              <input
                type="text"
                disabled={!editHd}
                value={hd.buyer_name || ""}
                onChange={(e) => setHandover({ ...hd, buyer_name: e.target.value })}
              />
            </div>
            <div className="form-field">
              <label>交接重量（kg）</label>
              <input
                type="number"
                min="0"
                step="0.01"
                disabled={!editHd}
                value={hd.sale_weight ?? 0}
                onChange={(e) =>
                  setHandover({ ...hd, sale_weight: Number(e.target.value) || 0 })
                }
              />
            </div>
            <div className="form-field">
              <label>单价（元/kg）</label>
              <input
                type="number"
                min="0"
                step="0.01"
                disabled={!editHd}
                value={hd.sale_unit_price ?? 0}
                onChange={(e) =>
                  setHandover({ ...hd, sale_unit_price: Number(e.target.value) || 0 })
                }
              />
            </div>
            <div className="form-field">
              <label>
                总金额
                <span style={{ color: "var(--accent)", fontWeight: 700 }}>
                  {" "}
                  ¥ {saleAmount.toFixed(2)}
                </span>
              </label>
              <div
                style={{
                  padding: "8px 11px",
                  background: "var(--accent-light)",
                  borderRadius: 7,
                  fontWeight: 600,
                  color: "var(--accent)",
                }}
              >
                ¥ {saleAmount.toFixed(2)}
              </div>
            </div>
            <div className="form-field full">
              <label>交接备注</label>
              <textarea
                rows={2}
                disabled={!editHd}
                value={hd.handover_notes || ""}
                onChange={(e) => setHandover({ ...hd, handover_notes: e.target.value })}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <h3>📎 证据与操作备注（本次办理）</h3>
        <div className="form-grid">
          <div className="form-field">
            <label>证据链接（多个用逗号或换行分隔）</label>
            <textarea
              rows={2}
              value={evidence}
              onChange={(e) => setEvidence(e.target.value)}
              placeholder="例如：https://example.com/img1.jpg, https://example.com/img2.jpg"
            />
          </div>
          <div className="form-field">
            <label>操作备注</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="填写本次办理的说明或备注"
            />
          </div>
        </div>
        {isExceptionReturned && (
          <div style={{ marginTop: 14 }}>
            <div className="form-grid">
              <div className="form-field full">
                <label>
                  针对异常的补正说明
                  <span className="required">*</span>
                  <span style={{ fontWeight: 400, color: "var(--gray-500)", marginLeft: 6 }}>
                    （重提至农技员时会一并同步到异常日志的处理结果中）
                  </span>
                </label>
                <textarea
                  rows={3}
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value)}
                  placeholder="请说明针对上述异常你做了哪些补正，例如：已重新安排设备、调整了采收日期、按要求重新分级入库等。"
                />
              </div>
            </div>
          </div>
        )}
        {record.evidence_urls?.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: 12, color: "var(--gray-500)", marginBottom: 6 }}>
              历史已留痕证据：
            </div>
            <div className="tag-list">
              {record.evidence_urls.map((u, i) => (
                <a
                  key={i}
                  href={u}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    padding: "4px 10px",
                    background: "var(--gray-100)",
                    borderRadius: 6,
                    fontSize: 12,
                    color: "var(--primary)",
                  }}
                >
                  🔗 证据{i + 1}
                </a>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="card">
        <h3>
          🎯 业务办理按钮
          <span style={{ fontSize: 12, color: "var(--gray-500)", fontWeight: 400, marginLeft: 8 }}>
            （当前以「{effectiveRole}」身份操作，可在右上角切换）
          </span>
        </h3>
        <div className="actions-row" style={{ borderTop: "none", marginTop: 0, paddingTop: 0 }}>
          {renderRoleButtons(
            effectiveRole as RoleType,
            record,
            editAppt,
            editWh,
            editHd,
            submitting,
            action,
            saveRectify,
            () => setShowExceptionModal(true)
          )}
          <button className="btn default" onClick={() => router.push("/records")}>
            返回列表
          </button>
        </div>
      </div>

      <div className="card">
        <h3>📝 操作记录与异常日志（单据粒度）</h3>
        <div className="timeline">
          {mergeTimeline(logs.operations, logs.exceptions).map((item: any) => (
            <div key={item.key} className="timeline-item">
              <div className={`timeline-dot ${item.type === "exception" ? "exception" : ""}`} />
              <div className={`timeline-content ${item.type === "exception" ? "exception" : ""}`}>
                <div className="top">
                  <span>
                    <strong>{item.name}</strong> · {item.role}
                  </span>
                  <span>{formatDate(item.created_at, true)}</span>
                </div>
                <div className="action">
                  {item.type === "exception" ? "⚠ 异常登记：" : "➤ "}
                  {item.action}
                </div>
                <div className="desc">{item.description || item.reason || ""}</div>
                {item.evidence_urls?.length > 0 && (
                  <div className="tag-list" style={{ marginTop: 6 }}>
                    {item.evidence_urls.map((u: string, i: number) => (
                      <a
                        key={i}
                        href={u}
                        target="_blank"
                        rel="noreferrer"
                        style={{
                          padding: "2px 8px",
                          background: "rgba(255,255,255,0.6)",
                          borderRadius: 4,
                          fontSize: 11,
                          color: "var(--primary)",
                        }}
                      >
                        证据{i + 1}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
          {logs.operations.length === 0 && logs.exceptions.length === 0 && (
            <div className="empty">暂无操作记录</div>
          )}
        </div>
      </div>

      {showExceptionModal && (
        <div className="modal-mask" onClick={() => setShowExceptionModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>⚠ 登记异常回传原因</h3>
            <div className="form-field">
              <label>异常环节</label>
              <select value={exceptionStage} onChange={(e) => setExceptionStage(e.target.value)}>
                <option value="采收预约">采收预约</option>
                <option value="分级入库">分级入库</option>
                <option value="销售交接">销售交接</option>
              </select>
            </div>
            <div className="form-field" style={{ marginTop: 12 }}>
              <label>异常原因 / 回传说明</label>
              <textarea
                rows={4}
                value={exceptionReason}
                onChange={(e) => setExceptionReason(e.target.value)}
                placeholder="请描述具体异常情况和给田间管理员的补正要求"
              />
            </div>
            <div className="modal-actions">
              <button className="btn default" onClick={() => setShowExceptionModal(false)}>
                取消
              </button>
              <button
                className="btn danger"
                disabled={!exceptionReason.trim() || submitting}
                onClick={() => action("exception")}
              >
                {submitting ? "处理中…" : "确认异常回传"}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className={`toast ${toastType}`}>{toast}</div>}
    </div>
  );
}

function renderRoleButtons(
  role: RoleType,
  record: HarvestRecord,
  editA: boolean,
  editW: boolean,
  editH: boolean,
  submitting: boolean,
  onAction: (type: string) => void,
  onRectify: () => void,
  onOpenException: () => void
) {
  const disabledStatus = record.status === "签收完成";
  const anyEdit = editA || editW || editH;

  if (role === "田间管理员") {
    const isException = record.status === "异常回传";
    return (
      <>
        <button
          className="btn primary"
          disabled={disabledStatus || submitting || record.status !== "待签收"}
          onClick={() => onAction("submit")}
        >
          📤 提交至农技员处理
        </button>
        {isException && (
          <>
            <button
              className="btn accent"
              disabled={
                disabledStatus ||
                submitting
              }
              onClick={() => onAction("reassign")}
              title="保存已补正的字段、处理结果说明、证据链接，并标记异常为已解决，然后推进到农技员待签收"
            >
              🔄 保存补正并重新提交至农技员
            </button>
            {(!anyEdit) && (
              <span style={{ fontSize: 12, color: "var(--danger)" }}>
                💡 请先在三大区域点击「补正/编辑」填写修改内容
              </span>
            )}
          </>
        )}
        {anyEdit && (
          <button className="btn default" disabled={submitting} onClick={onRectify}>
            💾 仅保存补正（留痕，不推进状态）
          </button>
        )}
        {disabledStatus && (
          <span style={{ fontSize: 12, color: "var(--gray-400)" }}>
            本单据已签收完成，不可再办理
          </span>
        )}
      </>
    );
  }

  if (role === "农技员") {
    return (
      <>
        <button
          className="btn primary"
          disabled={disabledStatus || submitting || record.current_role !== "农技员"}
          onClick={() => onAction("handle")}
        >
          ✅ 核验预约 + 分级入库处理 → 提交主任
        </button>
        <button
          className="btn danger"
          disabled={disabledStatus || submitting || record.current_role !== "农技员"}
          onClick={onOpenException}
        >
          ⚠ 异常回传至田间管理员
        </button>
        {anyEdit && (
          <button className="btn default" disabled={submitting} onClick={onRectify}>
            💾 保存补正（留痕）
          </button>
        )}
      </>
    );
  }

  if (role === "合作社主任") {
    return (
      <>
        <button
          className="btn primary"
          disabled={disabledStatus || submitting || record.current_role !== "合作社主任"}
          onClick={() => onAction("confirm")}
        >
          🎉 确认签收完成
        </button>
        <button
          className="btn accent"
          disabled={disabledStatus || submitting || record.current_role !== "合作社主任"}
          onClick={() => onAction("review")}
        >
          🔍 仅复核分级入库
        </button>
        {anyEdit && (
          <button className="btn default" disabled={submitting} onClick={onRectify}>
            💾 保存补正（留痕）
          </button>
        )}
      </>
    );
  }
  return null;
}

function mergeTimeline(
  ops: OperationLog[],
  exs: ExceptionLog[]
): {
  key: string;
  type: "op" | "exception";
  created_at: string;
  name: string;
  role: string;
  action: string;
  description?: string | null;
  reason?: string;
  evidence_urls: string[];
  resolved?: boolean;
  resolved_by?: string | null;
  resolved_at?: string | null;
  resolution?: string | null;
}[] {
  const all = [
    ...ops.map((o) => ({
      key: `op_${o.id}`,
      type: "op" as const,
      created_at: o.created_at,
      name: o.operator_name,
      role: o.operator_role,
      action: o.action,
      description: o.description,
      evidence_urls: o.evidence_urls || [],
    })),
    ...exs.map((e) => ({
      key: `ex_${e.id}`,
      type: "exception" as const,
      created_at: e.created_at,
      name: e.reporter_name,
      role: e.reporter_role,
      action: `在【${e.stage}】环节登记异常${e.resolved ? "（✅ 已解决）" : "（⏳ 待补正）"}`,
      reason: e.reason,
      description: e.resolved
        ? `处理人：${e.resolved_by}，处理时间：${formatDate(e.resolved_at, true)}。处理结果：${e.resolution}`
        : undefined,
      evidence_urls: e.evidence_urls || [],
      resolved: e.resolved,
      resolved_by: e.resolved_by,
      resolved_at: e.resolved_at,
      resolution: e.resolution,
    })),
  ];
  return all.sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}
