import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router"
import { useEffect, useMemo, useState } from "react"
import { useRequireAuth } from "../../hooks/useRequireAuth"
import {
  listOrders,
  listUsers,
  type QueryParams,
} from "../../api"
import type {
  RepairOrderListItem,
  OrderStatus,
  Priority,
  WarningLevel,
  User,
  Role,
} from "../../types"
import {
  STATUS_LABEL,
  PRIORITY_LABEL,
  WARNING_LABEL,
  ROLE_LABEL,
} from "../../types"
import { StatusBadge, PriorityBadge, WarningBadge } from "../../components/Badges"
import { fmtDate, countdownText } from "../../utils/date"
import { cls } from "../../utils/cls"

type OrdersSearch = {
  page?: number
  page_size?: number
  keyword?: string
  status?: OrderStatus[]
  priority?: Priority[]
  warning_level?: WarningLevel[]
  role_queue?: "window" | "meter" | "manager" | "my"
  assigned_to_id?: number
  created_by_id?: number
  deadline_from?: string
  deadline_to?: string
}

export const Route = createFileRoute("/orders/")({
  component: OrdersPage,
  validateSearch: (s: Record<string, any>): OrdersSearch => ({
    page: s.page ? Number(s.page) : 1,
    page_size: s.page_size ? Number(s.page_size) : 20,
    keyword: s.keyword || "",
    status: Array.isArray(s.status) ? s.status : undefined,
    priority: Array.isArray(s.priority) ? s.priority : undefined,
    warning_level: Array.isArray(s.warning_level) ? s.warning_level : undefined,
    role_queue: s.role_queue,
    assigned_to_id: s.assigned_to_id ? Number(s.assigned_to_id) : undefined,
    created_by_id: s.created_by_id ? Number(s.created_by_id) : undefined,
    deadline_from: s.deadline_from,
    deadline_to: s.deadline_to,
  }),
})

const QUEUE_TABS: { key: OrdersSearch["role_queue"]; label: string; roles: Role[]; desc: string }[] = [
  { key: "window", label: "窗口人员队列", roles: ["window_staff", "business_manager"], desc: "录入&回访" },
  { key: "meter", label: "抄表主管队列", roles: ["meter_supervisor", "business_manager"], desc: "派单&抢修" },
  { key: "manager", label: "营业经理队列", roles: ["business_manager"], desc: "复核&归档" },
  { key: "my", label: "我的工单", roles: ["window_staff", "meter_supervisor", "business_manager"], desc: "创建/指派给我" },
]

const STATUS_FILTERS: { key: OrderStatus | "ALL"; label: string; group: string }[] = [
  { key: "draft", label: "草稿", group: "入口" },
  { key: "pending_dispatch", label: "待派单", group: "入口" },
  { key: "dispatched", label: "已派单", group: "过程" },
  { key: "repairing", label: "抢修中", group: "过程" },
  { key: "repair_completed", label: "抢修完成", group: "过程" },
  { key: "visit_completed", label: "回访完成", group: "过程" },
  { key: "pending_review", label: "待复核", group: "结果" },
  { key: "returned", label: "已退回", group: "结果" },
  { key: "archived", label: "已归档", group: "结果" },
]

const PRIORITY_FILTERS: Priority[] = ["low", "medium", "high", "urgent"]

function OrdersPage() {
  const { user } = useRequireAuth()
  const search = useSearch({ from: "/orders/" })
  const nav = useNavigate({ from: "/orders/" })
  const [items, setItems] = useState<RepairOrderListItem[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [users, setUsers] = useState<User[]>([])
  const [selected, setSelected] = useState<Set<number>>(new Set())

  const tabs = useMemo(
    () => QUEUE_TABS.filter((q) => user && q.roles.includes(user.role)),
    [user]
  )

  useEffect(() => {
    let alive = true
    listUsers().then((us) => alive && setUsers(us))
    return () => { alive = false }
  }, [])

  useEffect(() => {
    let alive = true
    setLoading(true)
    const params: QueryParams = {
      page: search.page || 1,
      page_size: search.page_size || 20,
      keyword: search.keyword || undefined,
      status: search.status,
      priority: search.priority,
      warning_level: search.warning_level,
      role_queue: search.role_queue,
      assigned_to_id: search.assigned_to_id,
      created_by_id: search.created_by_id,
      date_from: search.deadline_from,
      date_to: search.deadline_to,
      deadline_from: search.deadline_from,
      deadline_to: search.deadline_to,
    }
    listOrders(params)
      .then((r) => {
        if (!alive) return
        setItems(r.items)
        setTotal(r.total)
      })
      .catch(() => alive && (setItems([]), setTotal(0)))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [search])

  const updateSearch = (patch: Partial<OrdersSearch>) => {
    nav({
      search: (prev) => ({
        ...(prev as OrdersSearch),
        ...patch,
        page: patch.page ?? 1,
      } as any),
      replace: true,
    })
    setSelected(new Set())
  }

  const toggleStatus = (s: OrderStatus) => {
    const current = search.status || []
    const has = current.includes(s)
    updateSearch({
      status: has ? current.filter((x) => x !== s) : [...current, s],
    })
  }

  const togglePriority = (p: Priority) => {
    const current = search.priority || []
    const has = current.includes(p)
    updateSearch({
      priority: has ? current.filter((x) => x !== p) : [...current, p],
    })
  }

  const toggleWarningLevel = (w: WarningLevel) => {
    const current = search.warning_level || []
    const has = current.includes(w)
    updateSearch({
      warning_level: has ? current.filter((x) => x !== w) : [...current, w],
    })
  }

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

  const totalPages = Math.max(1, Math.ceil(total / (search.page_size || 20)))

  if (!user) return null

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-slate-800">抢修工单列表</h2>
        <div className="flex items-center gap-2">
          <Link to="/orders/create" className="btn-primary">
            ➕ 新建工单
          </Link>
          {selected.size > 0 && (
            <Link
              to="/batch"
              search={{ ids: Array.from(selected) } as any}
              className="btn-secondary"
            >
              📦 批量处理 ({selected.size})
            </Link>
          )}
        </div>
      </div>

      {tabs.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <QueueTab
            active={!search.role_queue}
            label="全部工单"
            onClick={() => updateSearch({ role_queue: undefined })}
            desc="不按职责过滤"
          />
          {tabs.map((t) => (
            <QueueTab
              key={t.key!}
              active={search.role_queue === t.key}
              label={t.label}
              onClick={() => updateSearch({ role_queue: t.key })}
              desc={t.desc}
            />
          ))}
        </div>
      )}

      <div className="card">
        <div className="card-body space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="md:col-span-2">
              <label className="label">关键字（工单编号 / 用户姓名 / 电话 / 地址 / 漏水类型）</label>
              <input
                className="input"
                value={search.keyword || ""}
                placeholder="输入关键字搜索..."
                onChange={(e) => updateSearch({ keyword: e.target.value })}
              />
            </div>
            <div>
              <label className="label">责任人</label>
              <select
                className="select"
                value={search.assigned_to_id ?? ""}
                onChange={(e) =>
                  updateSearch({
                    assigned_to_id: e.target.value
                      ? Number(e.target.value)
                      : undefined,
                  })
                }
              >
                <option value="">全部</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name}（{ROLE_LABEL[u.role]}）
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">创建人</label>
              <select
                className="select"
                value={search.created_by_id ?? ""}
                onChange={(e) =>
                  updateSearch({
                    created_by_id: e.target.value
                      ? Number(e.target.value)
                      : undefined,
                  })
                }
              >
                <option value="">全部</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <FilterGroup label="📌 状态筛选（保留草稿 / 待复核 / 已归档 关键筛选）">
            {["入口", "过程", "结果"].map((g) => (
              <div key={g} className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-slate-400 w-14 shrink-0">{g}</span>
                {STATUS_FILTERS.filter((s) => s.group === g).map((s) => (
                  <Chip
                    key={s.key}
                    active={search.status?.includes(s.key as any) || (s.key === "ALL" && !search.status?.length)}
                    onClick={() => s.key !== "ALL" && toggleStatus(s.key as OrderStatus)}
                    label={s.label}
                    isKey={s.key === "draft" || s.key === "pending_review" || s.key === "archived"}
                  />
                ))}
              </div>
            ))}
            <button
              className="text-xs text-water-600 hover:underline ml-auto"
              onClick={() => updateSearch({ status: undefined })}
            >
              清除状态
            </button>
          </FilterGroup>

          <FilterGroup label="🔥 优先级筛选">
            {PRIORITY_FILTERS.map((p) => (
              <Chip
                key={p}
                active={search.priority?.includes(p)}
                onClick={() => togglePriority(p)}
                label={PRIORITY_LABEL[p]}
              />
            ))}
            <button
              className="text-xs text-water-600 hover:underline ml-auto"
              onClick={() => updateSearch({ priority: undefined })}
            >
              清除优先级
            </button>
          </FilterGroup>

          <FilterGroup label="⏰ 到期预警筛选">
            {(["normal", "approaching", "overdue"] as WarningLevel[]).map((w) => (
              <Chip
                key={w}
                active={search.warning_level?.includes(w)}
                onClick={() => toggleWarningLevel(w)}
                label={WARNING_LABEL[w]}
                isKey={w === "overdue"}
              />
            ))}
            <button
              className="text-xs text-water-600 hover:underline ml-auto"
              onClick={() => updateSearch({ warning_level: undefined })}
            >
              清除预警
            </button>
          </FilterGroup>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="label">截止时间起</label>
              <input
                type="datetime-local"
                className="input"
                value={search.deadline_from || ""}
                onChange={(e) => updateSearch({ deadline_from: e.target.value || undefined })}
              />
            </div>
            <div>
              <label className="label">截止时间止</label>
              <input
                type="datetime-local"
                className="input"
                value={search.deadline_to || ""}
                onChange={(e) => updateSearch({ deadline_to: e.target.value || undefined })}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="px-5 py-2.5 border-b border-slate-200 flex items-center justify-between bg-slate-50/50 text-xs">
          <div className="flex items-center gap-4">
            <span className="text-slate-500">
              共 <b className="text-slate-800">{total}</b> 条
              {loading && <span className="ml-2 text-water-600">加载中...</span>}
            </span>
            {selected.size > 0 && (
              <span className="text-water-700">
                已选 {selected.size} 条
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            <select
              className="select h-8 py-1 text-xs w-auto"
              value={search.page_size || 20}
              onChange={(e) => updateSearch({ page_size: Number(e.target.value) })}
            >
              <option value={10}>10 条/页</option>
              <option value={20}>20 条/页</option>
              <option value={50}>50 条/页</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th className="w-10">
                  <input
                    type="checkbox"
                    className="rounded border-slate-300 text-water-600"
                    checked={
                      items.length > 0 && selected.size === items.length
                    }
                    onChange={toggleSelectAll}
                  />
                </th>
                <th>工单编号</th>
                <th>状态</th>
                <th>优先级</th>
                <th>到期预警</th>
                <th>用户</th>
                <th>漏水类型 / 地址</th>
                <th>责任人</th>
                <th>截止时间</th>
                <th>创建时间</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 && !loading && (
                <tr>
                  <td colSpan={10} className="text-center py-10 text-slate-400">
                    暂无工单数据
                  </td>
                </tr>
              )}
              {items.map((o) => {
                const checked = selected.has(o.id)
                return (
                  <tr
                    key={o.id}
                    className={cls(
                      o.is_overdue && "bg-red-50/40 hover:!bg-red-50/60",
                      o.warning_level === "approaching" &&
                        !o.is_overdue &&
                        "bg-amber-50/30 hover:!bg-amber-50/50"
                    )}
                  >
                    <td onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        className="rounded border-slate-300 text-water-600"
                        checked={checked}
                        onChange={() => toggleSelect(o.id)}
                      />
                    </td>
                    <td className="link-row font-mono text-xs" onClick={() => nav({ to: "/orders/$id", params: { id: String(o.id) } })}>
                      {o.order_no}
                    </td>
                    <td>
                      <Link to={"/orders/$id"} params={{ id: String(o.id) }}>
                        <StatusBadge status={o.status} />
                      </Link>
                    </td>
                    <td>
                      <PriorityBadge priority={o.priority} />
                    </td>
                    <td>
                      <div className="flex flex-col">
                        <WarningBadge
                          level={o.warning_level}
                          isOverdue={o.is_overdue}
                        />
                        {o.deadline && (
                          <span className="text-[11px] text-slate-400 mt-0.5">
                            {countdownText(o.deadline)}
                          </span>
                        )}
                      </div>
                    </td>
                    <td>
                      <div className="font-medium">{o.user_name}</div>
                      <div className="text-xs text-slate-500">{o.user_phone}</div>
                    </td>
                    <td>
                      <div>{o.leak_type || "-"}</div>
                      <div className="text-xs text-slate-500 line-clamp-1 max-w-[220px]">
                        {o.user_address}
                      </div>
                    </td>
                    <td>
                      <div className="text-xs">
                        <div>
                          <span className="text-slate-400">派:</span>{" "}
                          {o.assigned_to_name || "-"}
                        </div>
                        <div className="text-slate-400 mt-0.5">
                          <span>录:</span>{" "}
                          {o.created_by_name || "-"}
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap">
                      <div className={cls(
                        "font-medium",
                        o.is_overdue && "text-red-600",
                        o.warning_level === "approaching" && !o.is_overdue && "text-amber-600",
                      )}>
                        {fmtDate(o.deadline)}
                      </div>
                    </td>
                    <td className="whitespace-nowrap text-slate-500 text-xs">
                      {fmtDate(o.created_at)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-between text-sm">
            <div className="text-slate-500 text-xs">
              第 {(search.page || 1)} / {totalPages} 页
            </div>
            <div className="flex items-center gap-1">
              <PageBtn
                disabled={(search.page || 1) <= 1}
                onClick={() => updateSearch({ page: Math.max(1, (search.page || 1) - 1) })}
              >
                上一页
              </PageBtn>
              {Array.from({ length: Math.min(5, totalPages) }).map((_, idx) => {
                let page = idx + 1
                if (totalPages > 5) {
                  const cur = search.page || 1
                  const start = Math.max(1, Math.min(cur - 2, totalPages - 4))
                  page = start + idx
                }
                const active = page === (search.page || 1)
                return (
                  <PageBtn
                    key={page}
                    active={active}
                    onClick={() => updateSearch({ page })}
                  >
                    {page}
                  </PageBtn>
                )
              })}
              <PageBtn
                disabled={(search.page || 1) >= totalPages}
                onClick={() => updateSearch({ page: Math.min(totalPages, (search.page || 1) + 1) })}
              >
                下一页
              </PageBtn>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function QueueTab({
  active, label, onClick, desc,
}: { active: boolean; label: string; onClick: () => void; desc: string }) {
  return (
    <button
      onClick={onClick}
      className={cls(
        "px-4 py-2.5 rounded-lg border text-left transition-colors",
        active
          ? "bg-water-600 text-white border-water-600 shadow-sm"
          : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
      )}
    >
      <div className="font-medium text-sm">{label}</div>
      <div className={cls("text-[11px] mt-0.5", active ? "text-water-100" : "text-slate-400")}>
        {desc}
      </div>
    </button>
  )
}

function FilterGroup({
  label, children,
}: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start gap-3 py-2 px-3 rounded-lg bg-slate-50/60 border border-slate-100">
      <span className="text-sm font-medium text-slate-600 py-1 shrink-0 w-64">
        {label}
      </span>
      <div className="flex-1 flex flex-col gap-1.5 min-w-0">
        {children}
      </div>
    </div>
  )
}

function Chip({
  active, onClick, label, isKey,
}: { active: boolean; onClick: () => void; label: string; isKey?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={cls(
        "px-2.5 py-1 rounded-md text-xs font-medium border transition-colors",
        active
          ? isKey
            ? "bg-water-600 text-white border-water-600 shadow-sm"
            : "bg-slate-800 text-white border-slate-800"
          : "bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50"
      )}
    >
      {label}
    </button>
  )
}

function PageBtn({
  children, active, disabled, onClick,
}: {
  children: React.ReactNode
  active?: boolean
  disabled?: boolean
  onClick?: () => void
}) {
  return (
    <button
      disabled={disabled}
      onClick={onClick}
      className={cls(
        "min-w-[32px] px-2.5 py-1 text-xs rounded-md border transition-colors",
        active
          ? "bg-water-600 text-white border-water-600"
          : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50",
        disabled && "opacity-50 cursor-not-allowed"
      )}
    >
      {children}
    </button>
  )
}
