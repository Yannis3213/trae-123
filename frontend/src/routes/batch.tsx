import { createFileRoute, Link, useSearch, useRouter } from "@tanstack/react-router"
import { useEffect, useMemo, useState } from "react"
import { useRequireAuth } from "../hooks/useRequireAuth"
import {
  listOrders,
  batchAction,
  listUsers,
  type QueryParams,
} from "../api"
import type {
  RepairOrderListItem,
  BatchResult,
  BatchResultItem,
  OrderStatus,
  Priority,
  User,
  Role,
} from "../types"
import { STATUS_LABEL, PRIORITY_LABEL, ROLE_LABEL, ERROR_TYPE_LABEL } from "../types"
import { StatusBadge, PriorityBadge, WarningBadge } from "../components/Badges"
import { fmtDate, countdownText } from "../utils/date"
import { cls } from "../utils/cls"

type BatchSearch = {
  ids?: number[]
  status?: OrderStatus[]
  role_queue?: "window" | "meter" | "manager" | "my"
}

export const Route = createFileRoute("/batch")({
  component: BatchPage,
  validateSearch: (s: Record<string, any>): BatchSearch => ({
    ids: Array.isArray(s.ids) ? s.ids.map((x: any) => Number(x)) : undefined,
    status: Array.isArray(s.status) ? s.status : undefined,
    role_queue: s.role_queue,
  }),
})

type ActionKey =
  | "assign"
  | "update_priority"
  | "submit_review"
  | "archive"
  | "return"
  | "mark_overdue_complete"

const ACTIONS: {
  key: ActionKey
  label: string
  desc: string
  roles: Role[]
  needPayload: boolean
  color: string
  icon: string
}[] = [
  {
    key: "assign",
    label: "批量派单",
    desc: "批量指定责任人和抢修班组，进入已派单状态",
    roles: ["meter_supervisor", "business_manager"],
    needPayload: true,
    color: "primary",
    icon: "🚚",
  },
  {
    key: "submit_review",
    label: "批量提交复核",
    desc: "将回访完成的工单批量提交给营业经理复核",
    roles: ["window_staff", "business_manager"],
    needPayload: false,
    color: "primary",
    icon: "📋",
  },
  {
    key: "archive",
    label: "批量归档",
    desc: "批量通过复核并归档（典型失败：缺材料）",
    roles: ["business_manager"],
    needPayload: true,
    color: "primary",
    icon: "📦",
  },
  {
    key: "return",
    label: "批量退回",
    desc: "批量退回并附原因（典型失败：退回异常）",
    roles: ["business_manager"],
    needPayload: true,
    color: "danger",
    icon: "↩️",
  },
  {
    key: "update_priority",
    label: "调整优先级",
    desc: "批量调整工单优先级",
    roles: ["window_staff", "meter_supervisor", "business_manager"],
    needPayload: true,
    color: "secondary",
    icon: "🔥",
  },
  {
    key: "mark_overdue_complete",
    desc: "标记逾期补录完成（典型失败：逾期样例）",
    label: "逾期补录",
    roles: ["meter_supervisor", "business_manager"],
    needPayload: false,
    color: "secondary",
    icon: "⏰",
  },
]

function BatchPage() {
  const search = useSearch({ from: "/batch" })
  const nav = useRouter()
  const { user } = useRequireAuth()

  const [items, setItems] = useState<RepairOrderListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [users, setUsers] = useState<User[]>([])
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [result, setResult] = useState<BatchResult | null>(null)
  const [action, setAction] = useState<ActionKey>("assign")
  const [err, setErr] = useState<string | null>(null)
  const [running, setRunning] = useState(false)

  const [form, setForm] = useState({
    assigned_to_id: "" as string,
    repair_team: "第一抢修组",
    dispatch_note: "",
    priority: "high" as Priority,
    review_note: "复核通过，批量归档",
    return_reason: "请补正抢修现场照片和详细说明",
    abnormal_reason: "缺材料",
  })

  const availableActions = useMemo(
    () => ACTIONS.filter((a) => user && a.roles.includes(user.role)),
    [user]
  )
  const curAction = ACTIONS.find((a) => a.key === action)!

  // initial load
  useEffect(() => {
    let alive = true
    listUsers().then((us) => alive && setUsers(us))
    return () => { alive = false }
  }, [])

  useEffect(() => {
    let alive = true
    setLoading(true)
    const params: QueryParams = { page: 1, page_size: 100 }
    if (search.ids && search.ids.length > 0) {
      // We'll fetch by listing and then filter
      params.page_size = 500
    }
    if (search.status) params.status = search.status
    if (search.role_queue) params.role_queue = search.role_queue

    listOrders(params)
      .then((r) => {
        if (!alive) return
        let list = r.items
        if (search.ids && search.ids.length > 0) {
          list = list.filter((i) => search.ids!.includes(i.id))
        }
        setItems(list)
        setSelected(new Set(list.map((i) => i.id)))
      })
      .catch(() => alive && setItems([]))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [search.ids, search.status, search.role_queue])

  const toggleSelect = (id: number) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleSelectAll = () => {
    if (selected.size === items.length && items.length > 0) {
      setSelected(new Set())
    } else {
      setSelected(new Set(items.map((i) => i.id)))
    }
  }

  const runBatch = async () => {
    setErr(null)
    setResult(null)
    if (selected.size === 0) {
      setErr("请至少选择一条工单")
      return
    }
    let payload: Record<string, any> | undefined
    if (action === "assign") {
      if (!form.assigned_to_id) {
        setErr("请选择派单责任人")
        return
      }
      payload = {
        assigned_to_id: Number(form.assigned_to_id),
        repair_team: form.repair_team,
        dispatch_note: form.dispatch_note,
      }
    } else if (action === "update_priority") {
      payload = { priority: form.priority }
    } else if (action === "archive") {
      payload = { review_note: form.review_note }
    } else if (action === "return") {
      if (!form.return_reason) {
        setErr("请填写退回原因")
        return
      }
      payload = {
        return_reason: form.return_reason,
        abnormal_reason: form.abnormal_reason || undefined,
      }
    }

    setRunning(true)
    try {
      const r = await batchAction({
        order_ids: Array.from(selected),
        action,
        payload,
      })
      setResult(r)
      // reload
      const params: QueryParams = { page: 1, page_size: 100 }
      if (search.role_queue) params.role_queue = search.role_queue
      const r2 = await listOrders(params)
      let list = r2.items
      if (search.ids && search.ids.length > 0) {
        list = list.filter((i) => search.ids!.includes(i.id))
      }
      setItems(list)
    } catch (e: any) {
      setErr(e.message || "批量处理失败")
    } finally {
      setRunning(false)
    }
  }

  if (!user) return null

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-800">批量处理</h2>
          <p className="text-xs text-slate-500 mt-1">
            围绕抢修工单串起筛选、办理和批量处理，失败样例：缺材料、逾期、退回、并发冲突
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/orders" className="btn-secondary">
            ← 返回列表
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 space-y-4">
          <div className="card overflow-hidden">
            <div className="px-5 py-2.5 border-b border-slate-200 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-4 text-xs">
                <span className="text-slate-500">
                  共 <b className="text-slate-800">{items.length}</b> 条
                </span>
                <span className="text-water-700">
                  已选 <b>{selected.size}</b> 条
                </span>
              </div>
              <button
                onClick={toggleSelectAll}
                className="btn-ghost text-xs"
                disabled={items.length === 0}
              >
                {selected.size === items.length && items.length > 0 ? "取消全选" : "全选"}
              </button>
            </div>
            <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
              <table className="table">
                <thead className="sticky top-0 z-10">
                  <tr>
                    <th className="w-10"></th>
                    <th>工单编号</th>
                    <th>状态</th>
                    <th>优先级</th>
                    <th>预警</th>
                    <th>用户</th>
                    <th>责任人</th>
                    <th>截止</th>
                  </tr>
                </thead>
                <tbody>
                  {items.length === 0 && !loading && (
                    <tr>
                      <td colSpan={8} className="text-center py-10 text-slate-400">
                        暂无数据
                      </td>
                    </tr>
                  )}
                  {items.map((o) => {
                    const rowResult = result?.results.find((r) => r.order_id === o.id)
                    return (
                      <tr
                        key={o.id}
                        className={cls(
                          o.is_overdue && "bg-red-50/40",
                          o.warning_level === "approaching" && !o.is_overdue && "bg-amber-50/30",
                          rowResult && !rowResult.success && "bg-orange-50/50"
                        )}
                      >
                        <td onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            className="rounded border-slate-300 text-water-600"
                            checked={selected.has(o.id)}
                            onChange={() => toggleSelect(o.id)}
                          />
                        </td>
                        <td className="font-mono text-xs link-row">
                          <Link to={"/orders/$id"} params={{ id: String(o.id) }}>
                            {o.order_no}
                          </Link>
                        </td>
                        <td><StatusBadge status={o.status} /></td>
                        <td><PriorityBadge priority={o.priority} /></td>
                        <td>
                          <WarningBadge level={o.warning_level} isOverdue={o.is_overdue} />
                        </td>
                        <td>
                          <div className="font-medium text-sm">{o.user_name}</div>
                          <div className="text-xs text-slate-400">{o.user_phone}</div>
                        </td>
                        <td className="text-xs">
                          {o.assigned_to_name || "-"}
                        </td>
                        <td className="whitespace-nowrap text-xs">
                          <div className={cls(
                            o.is_overdue && "text-red-600 font-medium",
                            o.warning_level === "approaching" && !o.is_overdue && "text-amber-600",
                          )}>
                            {fmtDate(o.deadline)}
                          </div>
                          {o.deadline && (
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              {countdownText(o.deadline)}
                            </div>
                          )}
                          {rowResult && !rowResult.success && (
                            <RowErrorTag result={rowResult} />
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {result && <BatchResultPanel result={result} />}
        </div>

        <div className="space-y-4">
          <div className="card">
            <div className="card-header">
              <h3 className="font-semibold">批量操作</h3>
            </div>
            <div className="card-body space-y-4">
              <div>
                <label className="label">选择操作</label>
                <div className="space-y-1.5">
                  {availableActions.map((a) => (
                    <button
                      key={a.key}
                      onClick={() => setAction(a.key)}
                      className={cls(
                        "w-full text-left p-2.5 rounded-lg border text-sm transition-colors flex items-start gap-2",
                        action === a.key
                          ? "bg-water-50 border-water-300 ring-1 ring-water-300"
                          : "bg-white border-slate-200 hover:bg-slate-50"
                      )}
                    >
                      <span className="text-lg">{a.icon}</span>
                      <div className="flex-1 min-w-0">
                        <div className="font-medium">{a.label}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                          {a.desc}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <ActionForm
                action={action}
                curAction={curAction}
                users={users}
                form={form}
                setForm={setForm}
              />

              {err && (
                <div className="rounded-md bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">
                  ⚠️ {err}
                </div>
              )}

              <button
                onClick={runBatch}
                disabled={running || selected.size === 0}
                className={cls(
                  "w-full py-2.5 font-medium",
                  curAction.color === "danger"
                    ? "btn-danger"
                    : curAction.color === "primary"
                    ? "btn-primary"
                    : "btn-secondary"
                )}
              >
                {running ? "执行中..." : `${curAction.icon} 执行 ${curAction.label}`}
              </button>

              <div className="text-[11px] text-slate-400 leading-relaxed">
                已选 {selected.size} 条工单。批量处理可能部分成功，结果区会逐单展示失败原因。
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h3 className="font-semibold">四类失败样例</h3>
            </div>
            <div className="card-body space-y-3 text-xs">
              <FailSample
                title="缺材料"
                type="missing_materials"
                desc="草稿缺少必填字段（用户、电话、地址、报修描述），在批量归档、批量提交复核时触发"
              />
              <FailSample
                title="逾期"
                type="overdue"
                desc="截止时间已过仍未完成，列表、详情页红色高亮，责任人 = assigned_to_id"
              />
              <FailSample
                title="退回"
                type="returned"
                desc="经理复核不通过，附退回原因，回到对应角色补正（窗口/抄表主管队列）"
              />
              <FailSample
                title="并发冲突"
                type="conflict"
                desc="版本号 X-Expected-Version 校验失败，详情页中会弹出冲突模态框"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function ActionForm({
  action, curAction, users, form, setForm,
}: any) {
  if (!curAction.needPayload) return null

  const labelClass = "label"

  return (
    <div className="space-y-3 pt-3 border-t border-slate-100">
      {action === "assign" && (
        <>
          <div>
            <label className={labelClass}>派单责任人 *</label>
            <select
              className="select"
              value={form.assigned_to_id}
              onChange={(e) => setForm({ ...form, assigned_to_id: e.target.value })}
            >
              <option value="">请选择</option>
              {users
                .filter((u: User) =>
                  u.role === "meter_supervisor" || u.role === "business_manager"
                )
                .map((u: User) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name}（{ROLE_LABEL[u.role]}）
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>抢修班组</label>
            <input
              className="input"
              value={form.repair_team}
              onChange={(e) => setForm({ ...form, repair_team: e.target.value })}
              placeholder="如：第一抢修组"
            />
          </div>
          <div>
            <label className={labelClass}>派单备注</label>
            <textarea
              className="textarea"
              value={form.dispatch_note}
              onChange={(e) => setForm({ ...form, dispatch_note: e.target.value })}
            />
          </div>
        </>
      )}

      {action === "update_priority" && (
        <div>
          <label className={labelClass}>优先级</label>
          <div className="grid grid-cols-4 gap-1.5">
            {(["low", "medium", "high", "urgent"] as Priority[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setForm({ ...form, priority: p })}
                className={cls(
                  "px-2 py-1.5 rounded-md text-xs border transition-colors",
                  form.priority === p
                    ? "bg-slate-800 text-white border-slate-800"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                )}
              >
                {PRIORITY_LABEL[p]}
              </button>
            ))}
          </div>
        </div>
      )}

      {action === "archive" && (
        <div>
          <label className={labelClass}>复核备注</label>
          <textarea
            className="textarea"
            value={form.review_note}
            onChange={(e) => setForm({ ...form, review_note: e.target.value })}
          />
        </div>
      )}

      {action === "return" && (
        <>
          <div>
            <label className={labelClass}>退回原因 *</label>
            <textarea
              className="textarea"
              value={form.return_reason}
              onChange={(e) => setForm({ ...form, return_reason: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass}>异常类型</label>
            <select
              className="select"
              value={form.abnormal_reason}
              onChange={(e) => setForm({ ...form, abnormal_reason: e.target.value })}
            >
              <option value="">不设置</option>
              <option value="缺材料">缺材料/证据不足</option>
              <option value="逾期">已逾期</option>
              <option value="流程不合规">流程不合规</option>
              <option value="费用异常">费用异常</option>
              <option value="其他">其他</option>
            </select>
          </div>
        </>
      )}
    </div>
  )
}

function BatchResultPanel({ result }: { result: BatchResult }) {
  const failed = result.results.filter((r) => !r.success)
  const succeeded = result.results.filter((r) => r.success)

  const byType: Record<string, BatchResultItem[]> = {}
  for (const f of failed) {
    const t = f.error_type || "other"
    if (!byType[t]) byType[t] = []
    byType[t].push(f)
  }

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h3 className="font-semibold">📋 批量处理结果</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            总计 {result.total} · 成功 {result.success_count} · 失败 {result.failed_count}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="badge bg-emerald-50 text-emerald-700 border-emerald-200">
            ✅ {succeeded.length}
          </span>
          <span className="badge bg-red-50 text-red-700 border-red-200">
            ❌ {failed.length}
          </span>
        </div>
      </div>
      <div className="card-body space-y-4">
        {Object.keys(byType).length > 0 && (
          <div>
            <div className="text-sm font-medium text-slate-700 mb-2">按错误类型分组</div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {Object.keys(byType).map((type) => (
                <div
                  key={type}
                  className={cls(
                    "p-3 rounded-lg border text-xs",
                    type === "missing_materials" && "bg-orange-50 border-orange-200 text-orange-800",
                    type === "overdue" && "bg-red-50 border-red-200 text-red-800",
                    type === "returned" && "bg-amber-50 border-amber-200 text-amber-800",
                    type === "conflict" && "bg-purple-50 border-purple-200 text-purple-800",
                    type === "other" && "bg-slate-50 border-slate-200 text-slate-700"
                  )}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-semibold">
                      ⚠️ {ERROR_TYPE_LABEL[type as keyof typeof ERROR_TYPE_LABEL] || "其他"}
                    </span>
                    <span>{byType[type].length} 条</span>
                  </div>
                  <div className="space-y-1 max-h-28 overflow-y-auto">
                    {byType[type].slice(0, 5).map((r) => (
                      <div
                        key={r.order_id}
                        className="flex items-start gap-2 opacity-90"
                      >
                        <Link
                          to={"/orders/$id"}
                          params={{ id: String(r.order_id) }}
                          className="font-mono hover:underline"
                        >
                          #{r.order_id}
                        </Link>
                        <span className="line-clamp-2 flex-1">
                          {r.error}
                        </span>
                      </div>
                    ))}
                    {byType[type].length > 5 && (
                      <div className="opacity-70">...还有 {byType[type].length - 5} 条</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div>
          <div className="text-sm font-medium text-slate-700 mb-2">
            详细结果（{result.results.length} 条）
          </div>
          <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-200">
            <table className="table">
              <thead className="sticky top-0 z-10">
                <tr>
                  <th>结果</th>
                  <th>工单ID</th>
                  <th>错误类型</th>
                  <th>详情</th>
                </tr>
              </thead>
              <tbody>
                {result.results.map((r) => (
                  <tr key={r.order_id}>
                    <td>
                      <span className={cls(
                        "badge text-[10px]",
                        r.success
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-red-50 text-red-700 border-red-200"
                      )}>
                        {r.success ? "✅ 成功" : "❌ 失败"}
                      </span>
                    </td>
                    <td>
                      <Link
                        to={"/orders/$id"}
                        params={{ id: String(r.order_id) }}
                        className="font-mono text-xs text-water-600 hover:underline"
                      >
                        #{r.order_id}
                      </Link>
                    </td>
                    <td className="text-xs">
                      {r.error_type
                        ? ERROR_TYPE_LABEL[r.error_type as keyof typeof ERROR_TYPE_LABEL]
                        : "-"}
                    </td>
                    <td className="text-xs text-slate-500 max-w-[260px] line-clamp-1">
                      {r.error || "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}

function FailSample({
  title, type, desc,
}: { title: string; type: keyof typeof ERROR_TYPE_LABEL; desc: string }) {
  const colorMap: Record<string, string> = {
    missing_materials: "bg-orange-50 border-orange-200 text-orange-800",
    overdue: "bg-red-50 border-red-200 text-red-800",
    returned: "bg-amber-50 border-amber-200 text-amber-800",
    conflict: "bg-purple-50 border-purple-200 text-purple-800",
    other: "bg-slate-50 border-slate-200 text-slate-700",
  }
  return (
    <div className={cls("p-2.5 rounded-md border leading-relaxed", colorMap[type])}>
      <div className="flex items-center justify-between mb-0.5">
        <span className="font-semibold">⚠️ {title}</span>
        <span className="text-[10px] opacity-80">[{ERROR_TYPE_LABEL[type]}]</span>
      </div>
      <div className="opacity-90">{desc}</div>
    </div>
  )
}

function RowErrorTag({ result }: { result: BatchResultItem }) {
  const colorMap: Record<string, string> = {
    missing_materials: "bg-orange-100 text-orange-700",
    overdue: "bg-red-100 text-red-700",
    returned: "bg-amber-100 text-amber-700",
    conflict: "bg-purple-100 text-purple-700",
    other: "bg-slate-100 text-slate-700",
  }
  return (
    <div className={cls(
      "inline-flex mt-1 px-1.5 py-0.5 rounded text-[10px] font-medium",
      colorMap[result.error_type || "other"]
    )} title={result.error}>
      {ERROR_TYPE_LABEL[(result.error_type || "other") as keyof typeof ERROR_TYPE_LABEL]}
    </div>
  )
}
