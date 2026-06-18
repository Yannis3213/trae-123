import { createFileRoute, Link } from "@tanstack/react-router"
import { useEffect, useState } from "react"
import { useRequireAuth } from "../hooks/useRequireAuth"
import { getDashboardStats } from "../api"
import type { DashboardStats, Role } from "../types"
import { ROLE_LABEL } from "../types"
import { useAuth } from "../store/auth"
import { cls } from "../utils/cls"

export const Route = createFileRoute("/")({
  component: DashboardPage,
})

function DashboardPage() {
  const { user } = useRequireAuth()
  const { user: authUser } = useAuth()
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    getDashboardStats()
      .then((s) => alive && setStats(s))
      .catch(() => alive && setStats(null))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [authUser])

  if (!user) {
    return (
      <div className="flex items-center justify-center h-64 text-slate-500">
        加载中...
      </div>
    )
  }

  const roleGuide = getRoleGuide(user.role)

  return (
    <div className="space-y-6">
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="font-semibold text-slate-800">工作台</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {roleGuide.title} · 按职责拆分队列，节点超时落实到责任人
            </p>
          </div>
          <div className="text-xs text-slate-500">
            当前登录：<span className="font-medium text-slate-700">{user.full_name}</span>
            <span className="badge ml-2 bg-water-50 text-water-700 border-water-200">
              {ROLE_LABEL[user.role]}
            </span>
          </div>
        </div>
        <div className="card-body">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {roleGuide.sections.map((s) => (
              <div
                key={s.title}
                className="p-4 rounded-lg bg-gradient-to-br from-slate-50 to-white border border-slate-200"
              >
                <div className="font-semibold text-slate-800 mb-1 flex items-center gap-2">
                  <span>{s.icon}</span>
                  <span>{s.title}</span>
                </div>
                <p className="text-xs text-slate-500 mb-3">{s.desc}</p>
                <div className="flex flex-wrap gap-2">
                  {s.actions.map((a) => (
                    <Link
                      key={a.to}
                      to={a.to}
                      search={a.search as any}
                      className={cls(
                        "px-3 py-1.5 rounded-md text-xs font-medium transition-colors",
                        a.primary
                          ? "bg-water-600 text-white hover:bg-water-700"
                          : "bg-white border border-slate-300 text-slate-700 hover:bg-slate-50"
                      )}
                    >
                      {a.label}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard label="草稿" value={stats?.draft_count} color="slate" to="/orders" search={{ status: ["draft"] }} />
        <StatCard label="待复核" value={stats?.pending_review_count} color="purple" to="/orders" search={{ status: ["pending_review"] }} />
        <StatCard label="已归档" value={stats?.archived_count} color="emerald" to="/orders" search={{ status: ["archived"] }} />
        <StatCard label="我的队列" value={stats?.my_queue_count} color="water" to="/orders" search={{ role_queue: "my" }} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="card">
          <div className="card-header">
            <h3 className="font-semibold">到期预警</h3>
            <span className="text-xs text-slate-500">区分正常 / 临期 / 逾期</span>
          </div>
          <div className="card-body space-y-4">
            <WarningBar
              label="正常（>24小时）"
              value={Math.max((stats?.total_count || 0) - (stats?.approaching_count || 0) - (stats?.overdue_count || 0), 0)}
              total={stats?.total_count || 0}
              className="bg-emerald-500"
            />
            <WarningBar
              label="临期（≤24小时）"
              value={stats?.approaching_count || 0}
              total={stats?.total_count || 0}
              className="bg-amber-500"
            />
            <WarningBar
              label="逾期（已超时）"
              value={stats?.overdue_count || 0}
              total={stats?.total_count || 0}
              className="bg-red-500"
            />
            <div className="text-xs text-slate-500 pt-2 border-t border-slate-100">
              超时责任：责任人 = assigned_to_id，临期与逾期会在列表中高亮显示
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="font-semibold">按状态分布</h3>
            <span className="text-xs text-slate-500">共 {stats?.total_count || 0} 条</span>
          </div>
          <div className="card-body">
            <StatusGrid stats={stats} />
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="font-semibold">失败样例说明</h3>
          <span className="text-xs text-slate-500">批量处理 / 详情页均会展示</span>
        </div>
        <div className="card-body">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            <FailCaseCard type="缺材料" desc="草稿缺少必填信息：用户姓名、电话、地址、报修描述等，提交或批量归档时触发" color="orange" />
            <FailCaseCard type="逾期" desc="截止时间已过仍未完成，列表红色高亮，责任人落到 assigned_to" color="red" />
            <FailCaseCard type="退回" desc="营业经理复核不通过，附退回原因，退回窗口/抄表主管补正" color="amber" />
            <FailCaseCard type="并发冲突" desc="同时修改同一工单时，X-Expected-Version 版本校验，提示刷新后重试" color="purple" />
          </div>
        </div>
      </div>
    </div>
  )
}

function getRoleGuide(role: Role) {
  if (role === "window_staff") {
    return {
      title: "窗口人员 - 入口数据维护",
      sections: [
        {
          icon: "📝",
          title: "报漏报修录入",
          desc: "接收电话/微信/现场报漏，录入用户、漏水位置、描述，并现场上传证据",
          actions: [
            { label: "新建工单", to: "/orders/create", primary: true },
            { label: "草稿列表", to: "/orders", search: { status: ["draft"] } },
          ],
        },
        {
          icon: "📞",
          title: "用户回访办理",
          desc: "抢修完成后电话回访用户，记录满意度、回访结果和备注",
          actions: [
            { label: "待回访队列", to: "/orders", search: { role_queue: "window" } },
            { label: "退回工单", to: "/orders", search: { status: ["returned"] }, primary: true },
          ],
        },
      ],
    }
  }
  if (role === "meter_supervisor") {
    return {
      title: "抄表主管 - 过程核对与派单",
      sections: [
        {
          icon: "🚚",
          title: "抢修派单",
          desc: "对待派单工单分配责任人、抢修班组、派单备注，过程修改抢修信息",
          actions: [
            { label: "待派单", to: "/orders", search: { status: ["pending_dispatch"] }, primary: true },
            { label: "已派单/抢修中", to: "/orders", search: { status: ["dispatched", "repairing"] } },
          ],
        },
        {
          icon: "🔍",
          title: "过程核对",
          desc: "核对抢修材料、结果、费用，补充现场证据，异常原因登记",
          actions: [
            { label: "我的派单", to: "/orders", search: { role_queue: "meter" } },
            { label: "批量派单", to: "/batch", primary: true },
          ],
        },
      ],
    }
  }
  return {
    title: "营业经理 - 结果确认与归档",
    sections: [
      {
        icon: "✅",
        title: "复核归档",
        desc: "对待复核工单进行最终复核：证据齐全、流程合规、费用合理",
        actions: [
          { label: "待复核队列", to: "/orders", search: { status: ["pending_review"] }, primary: true },
          { label: "批量归档", to: "/batch" },
        ],
      },
      {
        icon: "↩️",
        title: "退回与异常",
        desc: "材料不全、证据不足、流程不合规可退回并附原因",
        actions: [
          { label: "批量退回", to: "/batch", primary: true },
          { label: "已归档", to: "/orders", search: { status: ["archived"] } },
          { label: "退回工单", to: "/orders", search: { status: ["returned"] } },
        ],
      },
    ],
  }
}

function StatCard({
  label, value, color, to, search,
}: {
  label: string
  value?: number
  color: "slate" | "purple" | "emerald" | "water"
  to: string
  search: Record<string, any>
}) {
  const colorMap = {
    slate: "from-slate-500 to-slate-600",
    purple: "from-purple-500 to-purple-600",
    emerald: "from-emerald-500 to-emerald-600",
    water: "from-water-500 to-water-600",
  }
  return (
    <Link
      to={to}
      search={search as any}
      className="block"
    >
      <div className={cls(
        "rounded-xl p-5 text-white bg-gradient-to-br shadow-sm hover:shadow-md transition-shadow",
        colorMap[color]
      )}>
        <div className="text-sm opacity-90">{label}</div>
        <div className="text-3xl font-bold mt-1.5">{value ?? 0}</div>
      </div>
    </Link>
  )
}

function WarningBar({
  label, value, total, className,
}: { label: string; value: number; total: number; className: string }) {
  const pct = total > 0 ? Math.min(100, (value / total) * 100) : 0
  return (
    <div>
      <div className="flex justify-between text-xs mb-1.5">
        <span className="text-slate-600">{label}</span>
        <span className="font-medium text-slate-800">{value}</span>
      </div>
      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
        <div
          className={cls("h-full rounded-full transition-all", className)}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}

function StatusGrid({ stats }: { stats: DashboardStats | null }) {
  const items: { key: string; label: string; value: number }[] = [
    { key: "draft", label: "草稿", value: stats?.by_status?.draft || 0 },
    { key: "pending_dispatch", label: "待派单", value: stats?.by_status?.pending_dispatch || 0 },
    { key: "dispatched", label: "已派单", value: stats?.by_status?.dispatched || 0 },
    { key: "repairing", label: "抢修中", value: stats?.by_status?.repairing || 0 },
    { key: "repair_completed", label: "抢修完成", value: stats?.by_status?.repair_completed || 0 },
    { key: "visit_completed", label: "回访完成", value: stats?.by_status?.visit_completed || 0 },
    { key: "pending_review", label: "待复核", value: stats?.by_status?.pending_review || 0 },
    { key: "returned", label: "已退回", value: stats?.by_status?.returned || 0 },
    { key: "archived", label: "已归档", value: stats?.by_status?.archived || 0 },
  ]
  return (
    <div className="grid grid-cols-3 gap-2">
      {items.map((i) => (
        <div key={i.key} className="p-3 rounded-lg bg-slate-50 border border-slate-100">
          <div className="text-xs text-slate-500">{i.label}</div>
          <div className="text-lg font-semibold text-slate-800 mt-0.5">{i.value}</div>
        </div>
      ))}
    </div>
  )
}

function FailCaseCard({
  type, desc, color,
}: { type: string; desc: string; color: "orange" | "red" | "amber" | "purple" }) {
  const colorMap = {
    orange: "bg-orange-50 border-orange-200 text-orange-700",
    red: "bg-red-50 border-red-200 text-red-700",
    amber: "bg-amber-50 border-amber-200 text-amber-700",
    purple: "bg-purple-50 border-purple-200 text-purple-700",
  }
  return (
    <div className={cls("p-3 rounded-lg border", colorMap[color])}>
      <div className="font-semibold mb-1.5 flex items-center gap-1.5">
        <span>⚠️</span>
        <span>{type}</span>
      </div>
      <p className="text-xs opacity-80 leading-relaxed">{desc}</p>
    </div>
  )
}
