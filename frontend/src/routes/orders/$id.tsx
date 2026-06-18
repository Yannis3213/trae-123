import { createFileRoute, Link, useRouter } from "@tanstack/react-router"
import { useEffect, useMemo, useState } from "react"
import { useRequireAuth } from "../../hooks/useRequireAuth"
import {
  getOrderDetail,
  updateOrder,
  listUsers,
  type UpdateOrderReq,
} from "../../api"
import type {
  RepairOrderDetail,
  OrderStatus,
  Priority,
  User,
} from "../../types"
import {
  STATUS_LABEL,
  PRIORITY_LABEL,
  ROLE_LABEL,
  ERROR_TYPE_LABEL,
} from "../../types"
import { StatusBadge, PriorityBadge, WarningBadge } from "../../components/Badges"
import { fmtDate, countdownText } from "../../utils/date"
import { cls } from "../../utils/cls"

export const Route = createFileRoute("/orders/$id")({
  component: OrderDetailPage,
})

function OrderDetailPage() {
  const params = Route.useParams()
  const id = Number(params.id)
  const { user } = useRequireAuth()
  const router = useRouter()
  const [detail, setDetail] = useState<RepairOrderDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [users, setUsers] = useState<User[]>([])
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [conflictOpen, setConflictOpen] = useState(false)

  useEffect(() => {
    let alive = true
    listUsers().then((us) => alive && setUsers(us))
    return () => { alive = false }
  }, [])

  const reload = async (showMsg = false) => {
    try {
      const d = await getOrderDetail(id)
      setDetail(d)
      if (showMsg) {
        setSuccessMsg("✅ 操作成功，数据已刷新")
        setTimeout(() => setSuccessMsg(null), 2500)
      }
    } catch (e: any) {
      setErr(e.message || "加载失败")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!id) return
    setLoading(true)
    reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const save = async (req: UpdateOrderReq, onSuccessMsg?: string) => {
    if (!detail) return
    setSaving(true)
    setErr(null)
    try {
      const result = await updateOrder(id, req, detail.version)
      setDetail(result)
      if (onSuccessMsg) {
        setSuccessMsg("✅ " + onSuccessMsg)
        setTimeout(() => setSuccessMsg(null), 2500)
      }
    } catch (e: any) {
      if (e.isConflict) {
        setConflictOpen(true)
      } else {
        setErr(e.message || "保存失败")
        setTimeout(() => setErr(null), 4000)
      }
    } finally {
      setSaving(false)
    }
  }

  const refreshAndIgnore = async () => {
    setConflictOpen(false)
    await reload()
  }

  if (!user) return null
  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-slate-500">
        加载工单详情...
      </div>
    )
  }
  if (!detail) {
    return (
      <div className="card p-10 text-center text-slate-500">
        工单不存在
        <div className="mt-4">
          <Link to="/orders" className="btn-primary">返回列表</Link>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <HeaderBar
        detail={detail}
        onBack={() => router.navigate({ to: "/orders" })}
        onRefresh={reload}
      />

      {(err || successMsg) && (
        <div className={cls(
          "rounded-lg px-4 py-2.5 text-sm flex items-center justify-between",
          err ? "bg-red-50 border border-red-200 text-red-700"
              : "bg-emerald-50 border border-emerald-200 text-emerald-700"
        )}>
          <span>{err || successMsg}</span>
          <button
            onClick={() => { setErr(null); setSuccessMsg(null) }}
            className="text-xs opacity-70 hover:opacity-100"
          >✕</button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 space-y-4">
          <ReportSection
            detail={detail}
            users={users}
            editable={detail.report_editable}
            saving={saving}
            onSave={(req, msg) => save(req, msg)}
          />
          <DispatchSection
            detail={detail}
            users={users}
            editable={detail.dispatch_editable}
            saving={saving}
            onSave={(req, msg) => save(req, msg)}
          />
          <VisitSection
            detail={detail}
            editable={detail.visit_editable}
            saving={saving}
            onSave={(req, msg) => save(req, msg)}
          />
          <ReviewSection
            detail={detail}
            editable={detail.review_editable}
            saving={saving}
            onSave={(req, msg) => save(req, msg)}
          />
          <EvidencesPanel evidences={detail.evidences} />
          <OperationLogsPanel logs={detail.operation_logs} />
        </div>

        <div className="space-y-4">
          <StatusFlowPanel
            detail={detail}
            saving={saving}
            onSave={(req, msg) => save(req, msg)}
          />
          <OrderMetaPanel detail={detail} users={users} />
        </div>
      </div>

      {conflictOpen && (
        <ConflictModal
          onRefresh={refreshAndIgnore}
          onOverride={async () => {
            setConflictOpen(false)
            await reload()
            setSuccessMsg("已重新加载最新版本，请重新修改后提交")
            setTimeout(() => setSuccessMsg(null), 3000)
          }}
        />
      )}
    </div>
  )
}

/* ------------------------ HeaderBar ------------------------ */

function HeaderBar({
  detail, onBack, onRefresh,
}: {
  detail: RepairOrderDetail
  onBack: () => void
  onRefresh: () => void
}) {
  return (
    <div className="card">
      <div className="card-body space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button onClick={onBack} className="btn-ghost -ml-2">
              ← 返回
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl font-bold text-slate-800 font-mono text-sm">
                  {detail.order_no}
                </h2>
                <StatusBadge status={detail.status} />
                <PriorityBadge priority={detail.priority} />
                <WarningBadge level={detail.warning_level} isOverdue={detail.is_overdue} />
              </div>
              <div className="text-xs text-slate-500 mt-1 flex items-center gap-3 flex-wrap">
                <span>用户: <b className="text-slate-700">{detail.report.user_name}</b></span>
                <span>📞 {detail.report.user_phone}</span>
                {detail.deadline && (
                  <span className={cls(
                    detail.is_overdue && "text-red-600 font-medium",
                    detail.warning_level === "approaching" && !detail.is_overdue && "text-amber-600",
                  )}>
                    ⏰ {fmtDate(detail.deadline)} · {countdownText(detail.deadline)}
                  </span>
                )}
                <span className="text-slate-400">v{detail.version}</span>
              </div>
            </div>
          </div>
          <button onClick={() => onRefresh()} className="btn-secondary">
            🔄 刷新
          </button>
        </div>

        {(detail.abnormal_reason || detail.return_reason) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {detail.abnormal_reason && (
              <div className="p-2.5 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-800">
                <b>异常原因：</b>{detail.abnormal_reason}
              </div>
            )}
            {detail.return_reason && (
              <div className="p-2.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-800">
                <b>退回原因：</b>{detail.return_reason}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

/* ------------------------ 各阶段分区 ------------------------ */

function SectionCard({
  stage, title, icon, desc, editable, children,
}: {
  stage: string
  title: string
  icon: string
  desc: string
  editable: boolean
  children: React.ReactNode
}) {
  return (
    <div className={editable ? "section-editable" : "section-readonly"}>
      <div className="card-header">
        <div className="flex items-start gap-2.5">
          <span className="text-xl">{icon}</span>
          <div>
            <h3 className="font-semibold text-slate-800">
              {title}
              {editable && (
                <span className="ml-2 badge bg-water-50 text-water-700 border-water-200 text-[10px]">
                  可编辑
                </span>
              )}
              {!editable && (
                <span className="ml-2 badge bg-slate-100 text-slate-500 border-slate-200 text-[10px]">
                  核验区
                </span>
              )}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">{desc}</p>
          </div>
        </div>
        <span className="badge bg-slate-50 text-slate-500 border-slate-200">
          {stage}
        </span>
      </div>
      <div className="card-body">{children}</div>
    </div>
  )
}

type ReportState = NonNullable<RepairOrderDetail["report"]>

function ReportSection({
  detail, editable, saving, onSave,
}: {
  detail: RepairOrderDetail
  users: User[]
  editable: boolean
  saving: boolean
  onSave: (req: UpdateOrderReq, msg?: string) => void
}) {
  const [form, setForm] = useState<ReportState>(detail.report)
  useEffect(() => setForm(detail.report), [detail])

  const changed = JSON.stringify(form) !== JSON.stringify(detail.report)

  return (
    <SectionCard
      stage="报漏报修"
      icon="📞"
      title="报漏报修信息"
      desc="窗口人员维护入口数据（来源、用户、位置、描述）"
      editable={editable}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field label="来源渠道" editable={editable}>
          <InputOrText
            editable={editable}
            value={form.report_source || ""}
            onChange={(v) => setForm({ ...form, report_source: v })}
          />
        </Field>
        <Field label="漏水类型" editable={editable}>
          <InputOrText
            editable={editable}
            value={form.leak_type || ""}
            onChange={(v) => setForm({ ...form, leak_type: v })}
          />
        </Field>
        <Field label="用户姓名" required editable={editable}>
          <InputOrText
            editable={editable}
            value={form.user_name || ""}
            onChange={(v) => setForm({ ...form, user_name: v })}
          />
        </Field>
        <Field label="联系电话" required editable={editable}>
          <InputOrText
            editable={editable}
            value={form.user_phone || ""}
            onChange={(v) => setForm({ ...form, user_phone: v })}
          />
        </Field>
        <Field label="用户地址" required full editable={editable}>
          <InputOrText
            editable={editable}
            value={form.user_address || ""}
            onChange={(v) => setForm({ ...form, user_address: v })}
          />
        </Field>
        <Field label="漏水位置" full editable={editable}>
          <InputOrText
            editable={editable}
            value={form.leak_location || ""}
            onChange={(v) => setForm({ ...form, leak_location: v })}
          />
        </Field>
        <Field label="报修描述" required full editable={editable}>
          <TextareaOrText
            editable={editable}
            value={form.report_desc || ""}
            onChange={(v) => setForm({ ...form, report_desc: v })}
          />
        </Field>
        <Field label="报漏时间" editable={false}>
          <div className="text-sm text-slate-600">
            {fmtDate(form.report_time)}
          </div>
        </Field>
      </div>

      {editable && (
        <div className="flex items-center justify-between mt-5 pt-4 border-t border-slate-100">
          <div className="text-xs text-slate-400">
            状态：当前为 {STATUS_LABEL[detail.status]}
          </div>
          <div className="flex gap-2">
            {detail.status === "draft" || detail.status === "returned" ? (
              <button
                disabled={saving || !changed}
                className="btn-secondary"
                onClick={() => onSave({ report: form }, "草稿已保存")}
              >
                💾 保存草稿
              </button>
            ) : null}
            {(detail.status === "draft" || detail.status === "returned") && (
              <button
                disabled={saving}
                className="btn-primary"
                onClick={() => onSave(
                  { report: form, status: "pending_dispatch" as OrderStatus },
                  "已提交，等待抄表主管派单"
                )}
              >
                ✅ 提交派单
              </button>
            )}
            {detail.status === "repair_completed" && (
              <button
                disabled={saving || !changed}
                className="btn-primary"
                onClick={() => onSave({ report: form }, "报漏信息已补正")}
              >
                💾 补正保存
              </button>
            )}
          </div>
        </div>
      )}
      {editable && (
        <div className="mt-4 pt-3 border-t border-slate-100">
          <EvidenceInlineForm stage="report" onAdd={(ev) => onSave({ evidences: [ev] }, "证据已添加")} />
          <div className="mt-3">
            <Field label="异常原因" editable={editable}>
              <InputOrText
                editable={editable}
                value={detail.abnormal_reason || ""}
                onChange={(v) => onSave({ abnormal_reason: v || undefined }, "异常原因已更新")}
              />
            </Field>
          </div>
        </div>
      )}
    </SectionCard>
  )
}

type DispatchState = NonNullable<RepairOrderDetail["dispatch"]>

function DispatchSection({
  detail, users, editable, saving, onSave,
}: {
  detail: RepairOrderDetail
  users: User[]
  editable: boolean
  saving: boolean
  onSave: (req: UpdateOrderReq, msg?: string) => void
}) {
  const [form, setForm] = useState<DispatchState>(detail.dispatch)
  useEffect(() => setForm(detail.dispatch), [detail])

  const changed = JSON.stringify(form) !== JSON.stringify(detail.dispatch)

  const assignableUsers = users.filter(
    (u) => u.role === "meter_supervisor" || u.role === "business_manager"
  )

  return (
    <SectionCard
      stage="抢修派单"
      icon="🚚"
      title="抢修派单 / 施工"
      desc="抄表主管派单与过程管理（责任人、班组、材料、结果、费用）"
      editable={editable}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field label="派单责任人" editable={editable}>
          {editable ? (
            <select
              className="select"
              value={form.assigned_to_id ?? ""}
              onChange={(e) => setForm({
                ...form,
                assigned_to_id: e.target.value ? Number(e.target.value) : null
              })}
            >
              <option value="">请选择</option>
              {assignableUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name}（{ROLE_LABEL[u.role]}）
                </option>
              ))}
            </select>
          ) : (
            <div className="text-sm text-slate-600">
              {users.find((u) => u.id === form.assigned_to_id)?.full_name || "-"}
            </div>
          )}
        </Field>
        <Field label="抢修班组" editable={editable}>
          <InputOrText
            editable={editable}
            value={form.repair_team || ""}
            onChange={(v) => setForm({ ...form, repair_team: v })}
          />
        </Field>
        <Field label="派单备注" full editable={editable}>
          <TextareaOrText
            editable={editable}
            value={form.dispatch_note || ""}
            onChange={(v) => setForm({ ...form, dispatch_note: v })}
          />
        </Field>
        <Field label="开始抢修时间" editable={editable}>
          <div className="text-sm text-slate-600">
            {fmtDate(form.repair_start_time) || "—"}
            {editable && (
              <input
                type="datetime-local"
                className="input mt-1.5"
                value={toLocalInput(form.repair_start_time)}
                onChange={(e) => setForm({
                  ...form,
                  repair_start_time: fromLocalInput(e.target.value)
                })}
              />
            )}
          </div>
        </Field>
        <Field label="抢修完成时间" editable={editable}>
          <div className="text-sm text-slate-600">
            {fmtDate(form.repair_end_time) || "—"}
            {editable && (
              <input
                type="datetime-local"
                className="input mt-1.5"
                value={toLocalInput(form.repair_end_time)}
                onChange={(e) => setForm({
                  ...form,
                  repair_end_time: fromLocalInput(e.target.value)
                })}
              />
            )}
          </div>
        </Field>
        <Field label="抢修材料" full editable={editable}>
          <InputOrText
            editable={editable}
            value={form.repair_materials || ""}
            onChange={(v) => setForm({ ...form, repair_materials: v })}
          />
        </Field>
        <Field label="费用" editable={editable}>
          <InputOrText
            editable={editable}
            value={form.repair_cost || ""}
            onChange={(v) => setForm({ ...form, repair_cost: v })}
          />
        </Field>
        <Field label="抢修结果" required full editable={editable}>
          <TextareaOrText
            editable={editable}
            value={form.repair_result || ""}
            onChange={(v) => setForm({ ...form, repair_result: v })}
          />
        </Field>
      </div>

      {editable && (
        <div className="flex items-center justify-between mt-5 pt-4 border-t border-slate-100">
          <div className="text-xs text-slate-400">
            当前状态：{STATUS_LABEL[detail.status]}
          </div>
          <div className="flex gap-2 flex-wrap">
            <button
              disabled={saving || !changed}
              className="btn-secondary"
              onClick={() => onSave({ dispatch: form }, "派单信息已保存")}
            >
              💾 保存
            </button>
            {detail.status === "pending_dispatch" && (
              <button
                disabled={saving || !form.assigned_to_id}
                className="btn-primary"
                onClick={() => onSave(
                  { dispatch: form, status: "dispatched" as OrderStatus },
                  "派单成功"
                )}
              >
                🚚 确认派单
              </button>
            )}
            {(detail.status === "dispatched" || detail.status === "pending_dispatch") && (
              <button
                disabled={saving || !form.assigned_to_id}
                className="btn-primary"
                onClick={() => onSave(
                  {
                    dispatch: {
                      ...form,
                      repair_start_time: form.repair_start_time || new Date().toISOString(),
                    },
                    status: "repairing" as OrderStatus,
                  },
                  "已进入抢修中"
                )}
              >
                🔧 标记开始抢修
              </button>
            )}
            {detail.status === "repairing" && (
              <button
                disabled={saving || !form.repair_result}
                className="btn-primary"
                onClick={() => onSave(
                  {
                    dispatch: {
                      ...form,
                      repair_end_time: form.repair_end_time || new Date().toISOString(),
                    },
                    status: "repair_completed" as OrderStatus,
                  },
                  "抢修已完成，等待用户回访"
                )}
              >
                ✅ 标记抢修完成
              </button>
            )}
          </div>
        </div>
      )}
      {editable && (
        <div className="mt-4 pt-3 border-t border-slate-100">
          <EvidenceInlineForm stage="dispatch" onAdd={(ev) => onSave({ evidences: [ev] }, "证据已添加")} />
          <div className="mt-3">
            <Field label="异常原因" editable={editable}>
              <InputOrText
                editable={editable}
                value={detail.abnormal_reason || ""}
                onChange={(v) => onSave({ abnormal_reason: v || undefined }, "异常原因已更新")}
              />
            </Field>
          </div>
        </div>
      )}
    </SectionCard>
  )
}

type VisitState = NonNullable<RepairOrderDetail["visit"]>

function VisitSection({
  detail, editable, saving, onSave,
}: {
  detail: RepairOrderDetail
  editable: boolean
  saving: boolean
  onSave: (req: UpdateOrderReq, msg?: string) => void
}) {
  const [form, setForm] = useState<VisitState>(detail.visit)
  useEffect(() => setForm(detail.visit), [detail])

  const changed = JSON.stringify(form) !== JSON.stringify(detail.visit)

  return (
    <SectionCard
      stage="用户回访"
      icon="📞"
      title="用户回访信息"
      desc="窗口人员回访用户（结果、满意度、备注）"
      editable={editable}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field label="回访结果" editable={editable}>
          {editable ? (
            <select
              className="select"
              value={form.visit_result || ""}
              onChange={(e) => setForm({ ...form, visit_result: e.target.value })}
            >
              <option value="">请选择</option>
              {["非常满意", "满意", "基本满意", "待观察", "不满意"].map((v) => (
                <option key={v} value={v}>{v}</option>
              ))}
            </select>
          ) : (
            <div className="text-sm text-slate-600">{form.visit_result || "-"}</div>
          )}
        </Field>
        <Field label="用户满意度" editable={editable}>
          {editable ? (
            <div className="flex gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setForm({ ...form, user_satisfaction: n })}
                  className={cls(
                    "flex-1 py-2 rounded-md border text-sm transition-colors",
                    form.user_satisfaction === n
                      ? "bg-water-600 text-white border-water-600"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  )}
                >
                  {n}★
                </button>
              ))}
            </div>
          ) : (
            <div className="text-sm text-slate-600">
              {form.user_satisfaction ? `${form.user_satisfaction} 分` : "-"}
            </div>
          )}
        </Field>
        <Field label="回访时间" editable={false}>
          <div className="text-sm text-slate-600">
            {fmtDate(form.visited_at) || "—"}
          </div>
        </Field>
        <Field label="回访备注" full editable={editable}>
          <TextareaOrText
            editable={editable}
            value={form.visit_remark || ""}
            onChange={(v) => setForm({ ...form, visit_remark: v })}
          />
        </Field>
      </div>

      {editable && (
        <div className="flex items-center justify-between mt-5 pt-4 border-t border-slate-100">
          <div className="text-xs text-slate-400">
            当前状态：{STATUS_LABEL[detail.status]}
          </div>
          <div className="flex gap-2 flex-wrap">
            <button
              disabled={saving || !changed}
              className="btn-secondary"
              onClick={() => onSave({ visit: form }, "回访信息已保存")}
            >
              💾 保存
            </button>
            {detail.status === "repair_completed" && (
              <button
                disabled={saving || !form.visit_result || !form.user_satisfaction}
                className="btn-primary"
                onClick={() => onSave(
                  {
                    visit: {
                      ...form,
                      visited_at: form.visited_at || new Date().toISOString(),
                    },
                    status: "visit_completed" as OrderStatus,
                  },
                  "回访完成，等待复核"
                )}
              >
                ✅ 提交回访完成
              </button>
            )}
            {(detail.status === "visit_completed" || detail.status === "repair_completed") &&
              detail.status !== "repair_completed" && (
              <button
                disabled={saving}
                className="btn-primary"
                onClick={() => onSave(
                  { status: "pending_review" as OrderStatus },
                  "已提交营业经理复核"
                )}
              >
                📋 提交复核
              </button>
            )}
          </div>
        </div>
      )}
      {editable && (
        <div className="mt-4 pt-3 border-t border-slate-100">
          <EvidenceInlineForm stage="visit" onAdd={(ev) => onSave({ evidences: [ev] }, "证据已添加")} />
          <div className="mt-3">
            <Field label="异常原因" editable={editable}>
              <InputOrText
                editable={editable}
                value={detail.abnormal_reason || ""}
                onChange={(v) => onSave({ abnormal_reason: v || undefined }, "异常原因已更新")}
              />
            </Field>
          </div>
        </div>
      )}
    </SectionCard>
  )
}

function ReviewSection({
  detail, editable, saving, onSave,
}: {
  detail: RepairOrderDetail
  editable: boolean
  saving: boolean
  onSave: (req: UpdateOrderReq, msg?: string) => void
}) {
  const [note, setNote] = useState(detail.review_note || "")
  const [returnReason, setReturnReason] = useState(detail.return_reason || "")
  const [abnormal, setAbnormal] = useState(detail.abnormal_reason || "")
  useEffect(() => {
    setNote(detail.review_note || "")
    setReturnReason(detail.return_reason || "")
    setAbnormal(detail.abnormal_reason || "")
  }, [detail])

  if (!editable && !detail.reviewed_at) return null

  return (
    <SectionCard
      stage="复核归档"
      icon="✅"
      title="营业经理复核"
      desc="最终复核：证据齐全、流程合规、费用合理（可归档或退回）"
      editable={editable}
    >
      <div className="grid grid-cols-1 gap-4">
        <Field label="复核备注" full editable={editable}>
          <TextareaOrText
            editable={editable}
            value={note}
            onChange={setNote}
          />
        </Field>
        {detail.reviewed_at && !editable && (
          <div className="text-xs text-slate-500">
            复核时间：{fmtDate(detail.reviewed_at)}
          </div>
        )}

        {editable && (
          <>
            <div className="border-t border-slate-100 pt-4 mt-1">
              <div className="text-xs font-medium text-red-600 mb-2">
                ↩️ 退回（可选，退回后进入对应角色补正队列）
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Field label="退回原因" full editable>
                  <textarea
                    className="textarea"
                    value={returnReason}
                    onChange={(e) => setReturnReason(e.target.value)}
                    placeholder="请详细说明退回原因，便于相关角色补正"
                  />
                </Field>
                <Field label="异常类型" editable>
                  <select
                    className="select"
                    value={abnormal}
                    onChange={(e) => setAbnormal(e.target.value)}
                  >
                    <option value="">不设置</option>
                    <option value="缺材料">缺材料/证据不足</option>
                    <option value="逾期">已逾期</option>
                    <option value="流程不合规">流程不合规</option>
                    <option value="费用异常">费用异常</option>
                    <option value="其他">其他</option>
                  </select>
                </Field>
              </div>
            </div>
          </>
        )}
      </div>

      {editable && (
        <div className="flex items-center justify-end gap-2 mt-5 pt-4 border-t border-slate-100">
          <button
            disabled={saving || !returnReason}
            className="btn-danger"
            onClick={() => onSave(
              {
                review_note: note,
                return_reason: returnReason,
                abnormal_reason: abnormal || undefined,
                status: "returned" as OrderStatus,
              },
              "已退回，请相关角色补正"
            )}
          >
            ↩️ 退回工单
          </button>
          <button
            disabled={saving}
            className="btn-primary"
            onClick={() => onSave(
              {
                review_note: note,
                status: "archived" as OrderStatus,
              },
              "✅ 复核通过，工单已归档"
            )}
          >
            ✅ 通过并归档
          </button>
        </div>
      )}
    </SectionCard>
  )
}

/* ------------------------ Side panels ------------------------ */

function StatusFlowPanel({
  detail, saving, onSave,
}: {
  detail: RepairOrderDetail
  saving: boolean
  onSave: (req: UpdateOrderReq, msg?: string) => void
}) {
  const flow: { key: OrderStatus; label: string; icon: string }[] = [
    { key: "draft", label: "草稿", icon: "📝" },
    { key: "pending_dispatch", label: "待派单", icon: "📥" },
    { key: "dispatched", label: "已派单", icon: "🚚" },
    { key: "repairing", label: "抢修中", icon: "🔧" },
    { key: "repair_completed", label: "抢修完成", icon: "✅" },
    { key: "visit_completed", label: "回访完成", icon: "📞" },
    { key: "pending_review", label: "待复核", icon: "📋" },
    { key: "archived", label: "已归档", icon: "📦" },
  ]
  const curIdx = flow.findIndex((f) => f.key === detail.status)
  const returned = detail.status === "returned"

  return (
    <div className="card">
      <div className="card-header">
        <h3 className="font-semibold">状态流转</h3>
        <span className="text-xs text-slate-400">v{detail.version}</span>
      </div>
      <div className="card-body">
        {returned && (
          <div className="mb-3 p-2.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
            ↩️ 当前处于 <b>退回</b> 状态，返回对应环节补正
          </div>
        )}
        <ol className="relative border-s border-slate-200 ml-2 space-y-4">
          {flow.map((f, i) => {
            const done = i <= curIdx
            const current = i === curIdx
            return (
              <li key={f.key} className="pl-6 relative">
                <span className={cls(
                  "absolute -left-[7px] top-1 w-3.5 h-3.5 rounded-full border-2",
                  current
                    ? "bg-water-500 border-water-200 ring-4 ring-water-100"
                    : done
                    ? "bg-slate-800 border-slate-800"
                    : "bg-white border-slate-300"
                )} />
                <div className="flex items-center gap-1.5">
                  <span>{f.icon}</span>
                  <span className={cls(
                    "text-sm",
                    current ? "font-semibold text-water-700"
                            : done ? "text-slate-700" : "text-slate-400"
                  )}>
                    {f.label}
                  </span>
                </div>
              </li>
            )
          })}
        </ol>
      </div>
    </div>
  )
}

function OrderMetaPanel({
  detail, users,
}: { detail: RepairOrderDetail; users: User[] }) {
  return (
    <div className="card">
      <div className="card-header">
        <h3 className="font-semibold">工单信息</h3>
      </div>
      <div className="card-body space-y-3 text-sm">
        <MetaRow label="创建人">
          {detail.created_by?.full_name || "-"}
          {detail.created_by && (
            <span className="text-slate-400 text-xs ml-1">
              （{ROLE_LABEL[detail.created_by.role]}）
            </span>
          )}
        </MetaRow>
        <MetaRow label="责任人">
          {users.find((u) => u.id === detail.dispatch.assigned_to_id)?.full_name
            || detail.assigned_to?.full_name || "-"}
        </MetaRow>
        <MetaRow label="优先级">
          <PriorityBadge priority={detail.priority} />
        </MetaRow>
        <MetaRow label="到期预警">
          <WarningBadge level={detail.warning_level} isOverdue={detail.is_overdue} />
          {detail.deadline && (
            <span className="text-xs text-slate-400 ml-1">
              （{countdownText(detail.deadline)}）
            </span>
          )}
        </MetaRow>
        <MetaRow label="创建时间">
          {fmtDate(detail.created_at)}
        </MetaRow>
        <MetaRow label="更新时间">
          {fmtDate(detail.updated_at)}
        </MetaRow>
        {detail.archived_at && (
          <MetaRow label="归档时间">
            {fmtDate(detail.archived_at)}
          </MetaRow>
        )}
        <MetaRow label="证据数">
          <button
            type="button"
            className="text-water-600 hover:underline text-left"
            onClick={() => {
              const el = document.getElementById("evidences-panel")
              el?.scrollIntoView({ behavior: "smooth", block: "start" })
            }}
          >
            {detail.evidences.length} 个 ↓
          </button>
        </MetaRow>
        <MetaRow label="操作记录">
          {detail.operation_logs.length} 条
        </MetaRow>
      </div>
    </div>
  )
}

function EvidencesPanel({ evidences }: { evidences: RepairOrderDetail["evidences"] }) {
  const byStage = useMemo(() => {
    const m: Record<string, typeof evidences> = { report: [], dispatch: [], visit: [], review: [] }
    for (const e of evidences) {
      const stage = e.stage || "report"
      if (!m[stage]) m[stage] = []
      m[stage].push(e)
    }
    return m
  }, [evidences])

  const stageLabels: Record<string, string> = {
    report: "📞 报漏报修证据",
    dispatch: "🚚 抢修派单证据",
    visit: "📞 用户回访证据",
    review: "✅ 复核归档证据",
  }

  return (
    <div id="evidences-panel" className="card">
      <div className="card-header">
        <div>
          <h3 className="font-semibold">📎 证据附件</h3>
          <p className="text-xs text-slate-500 mt-0.5">按阶段分组展示</p>
        </div>
        <span className="text-xs text-slate-400">{evidences.length} 个</span>
      </div>
      <div className="card-body space-y-4">
        {Object.keys(stageLabels).map((stage) => (
          <div key={stage}>
            <div className="text-xs font-medium text-slate-600 mb-2">
              {stageLabels[stage]}
            </div>
            {byStage[stage]?.length ? (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                {byStage[stage].map((e) => (
                  <div
                    key={e.id}
                    className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs hover:bg-slate-100 transition-colors"
                  >
                    <div className="flex items-center gap-1.5">
                      <span>🖼️</span>
                      <span className="truncate font-medium text-slate-700">{e.file_name}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1 line-clamp-2">
                      {e.description || "（无描述）"}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      {fmtDate(e.created_at)}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-xs text-slate-400 p-2 bg-slate-50 rounded">
                — 暂无 —
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

function OperationLogsPanel({ logs }: { logs: RepairOrderDetail["operation_logs"] }) {
  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h3 className="font-semibold">📜 操作记录</h3>
          <p className="text-xs text-slate-500 mt-0.5">刷新后列表、详情、统计数据保持一致</p>
        </div>
        <span className="text-xs text-slate-400">{logs.length} 条</span>
      </div>
      <div className="card-body">
        <ol className="relative border-s border-slate-200 ml-2 space-y-3">
          {logs.map((l) => (
            <li key={l.id} className="pl-5 relative">
              <span className="absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full bg-water-500" />
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-sm font-medium text-slate-800">
                    {l.operation}
                  </span>
                  {l.old_status && l.new_status && (
                    <span className="text-xs text-slate-500 ml-2">
                      {STATUS_LABEL[l.old_status as OrderStatus] || l.old_status}
                      {" → "}
                      <span className="font-medium text-water-700">
                        {STATUS_LABEL[l.new_status as OrderStatus] || l.new_status}
                      </span>
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-slate-400 shrink-0">
                  {fmtDate(l.created_at)}
                </span>
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                操作人：{l.operator_name || "-"}
                {l.stage && <span className="ml-2 text-slate-400">（阶段：{l.stage}）</span>}
              </div>
              {l.detail && (
                <div className="text-xs text-slate-600 mt-1 p-2 rounded bg-slate-50">
                  {l.detail}
                </div>
              )}
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}

/* ------------------------ Shared helpers ------------------------ */

function Field({
  label, children, required, full, editable,
}: {
  label: string
  children: React.ReactNode
  required?: boolean
  full?: boolean
  editable?: boolean
}) {
  return (
    <div className={full ? "md:col-span-2" : ""}>
      <label className="label flex items-center gap-1">
        {label}
        {required && editable && <span className="text-red-500">*</span>}
      </label>
      {children}
    </div>
  )
}

function InputOrText({
  editable, value, onChange, placeholder,
}: {
  editable: boolean
  value: string
  onChange: (v: string) => void
  placeholder?: string
}) {
  return editable ? (
    <input
      className="input"
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
    />
  ) : (
    <div className="text-sm text-slate-600 min-h-[36px] flex items-center">
      {value || <span className="text-slate-400">-</span>}
    </div>
  )
}

function TextareaOrText({
  editable, value, onChange, placeholder,
}: {
  editable: boolean
  value: string
  onChange: (v: string) => void
  placeholder?: string
}) {
  return editable ? (
    <textarea
      className="textarea"
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
    />
  ) : (
    <div className="text-sm text-slate-600 whitespace-pre-wrap min-h-[72px] leading-relaxed">
      {value || <span className="text-slate-400">-</span>}
    </div>
  )
}

function MetaRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-1">
      <span className="text-slate-400 w-20 shrink-0 text-xs pt-0.5">{label}</span>
      <span className="text-slate-700 flex-1">{children}</span>
    </div>
  )
}

function EvidenceInlineForm({
  stage, onAdd,
}: {
  stage: "report" | "dispatch" | "visit"
  onAdd: (ev: { evidence_type: string; file_name: string; description: string; stage: string }) => void
}) {
  const [open, setOpen] = useState(false)
  const [evidenceType, setEvidenceType] = useState("photo")
  const [fileName, setFileName] = useState("")
  const [desc, setDesc] = useState("")

  if (!open) {
    return (
      <button
        className="text-xs text-water-600 hover:underline flex items-center gap-1"
        onClick={() => setOpen(true)}
      >
        📎 添加证据
      </button>
    )
  }

  return (
    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
      <div className="text-xs font-medium text-slate-700">📎 添加{stage === "report" ? "报漏" : stage === "dispatch" ? "抢修" : "回访"}证据</div>
      <div className="grid grid-cols-3 gap-2">
        <select
          className="select text-xs"
          value={evidenceType}
          onChange={(e) => setEvidenceType(e.target.value)}
        >
          <option value="photo">照片</option>
          <option value="document">文档</option>
          <option value="video">视频</option>
        </select>
        <input
          className="input text-xs"
          placeholder="文件名"
          value={fileName}
          onChange={(e) => setFileName(e.target.value)}
        />
        <input
          className="input text-xs"
          placeholder="描述"
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
        />
      </div>
      <div className="flex gap-2">
        <button
          className="btn-primary text-xs py-1 px-3"
          disabled={!fileName}
          onClick={() => {
            onAdd({ evidence_type: evidenceType, file_name: fileName, description: desc, stage })
            setFileName("")
            setDesc("")
            setOpen(false)
          }}
        >
          确认添加
        </button>
        <button
          className="btn-ghost text-xs py-1 px-3"
          onClick={() => setOpen(false)}
        >
          取消
        </button>
      </div>
    </div>
  )
}

function toLocalInput(iso?: string): string {
  if (!iso) return ""
  try {
    const d = new Date(iso)
    const pad = (n: number) => String(n).padStart(2, "0")
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
  } catch {
    return ""
  }
}

function fromLocalInput(v: string): string | undefined {
  if (!v) return undefined
  return new Date(v).toISOString()
}

function ConflictModal({
  onRefresh, onOverride,
}: { onRefresh: () => void; onOverride: () => void }) {
  return (
    <div className="fixed inset-0 bg-slate-900/40 flex items-center justify-center z-50 p-4">
      <div className="card w-full max-w-md p-6 space-y-4">
        <div className="flex items-center gap-3">
          <span className="text-3xl">⚠️</span>
          <div>
            <h3 className="text-lg font-bold text-slate-800">并发冲突</h3>
            <p className="text-sm text-slate-500 mt-0.5">
              错误类型：<b className="text-purple-700">
                {ERROR_TYPE_LABEL["conflict"]}
              </b>
            </p>
          </div>
        </div>
        <div className="p-3 rounded-md bg-amber-50 border border-amber-200 text-sm text-amber-800 leading-relaxed">
          该工单已被他人修改（版本号不一致）。<br />
          请先重新加载最新数据，再继续操作，以免覆盖他人修改。
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button className="btn-secondary" onClick={onRefresh}>
            🔄 加载最新版本
          </button>
          <button className="btn-primary" onClick={onOverride}>
            知道了
          </button>
        </div>
      </div>
    </div>
  )
}
