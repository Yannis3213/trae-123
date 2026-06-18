import { createFileRoute, useRouter } from "@tanstack/react-router"
import { useState } from "react"
import { useRequireAuth } from "../../hooks/useRequireAuth"
import { createOrder } from "../../api"
import type { Priority } from "../../types"
import { PRIORITY_LABEL } from "../../types"
import { fmtDate } from "../../utils/date"

export const Route = createFileRoute("/orders/create")({
  component: CreateOrderPage,
})

function CreateOrderPage() {
  const { user } = useRequireAuth()
  const router = useRouter()
  const [form, setForm] = useState({
    priority: "medium" as Priority,
    deadline_offset: 48,
    report_source: "电话报修",
    user_name: "",
    user_phone: "",
    user_address: "",
    leak_type: "水管漏水",
    leak_location: "",
    report_desc: "",
    abnormal_reason: "",
  })
  const [err, setErr] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  if (!user) return null

  const update = <K extends keyof typeof form>(key: K, val: (typeof form)[K]) => {
    setForm((prev) => ({ ...prev, [key]: val }))
  }

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErr(null)
    if (!form.user_name || !form.user_phone || !form.user_address || !form.report_desc) {
      setErr("请填写：用户姓名、电话、地址、报修描述（必填项）")
      return
    }
    setSaving(true)
    try {
      const now = new Date()
      const deadline = new Date(now.getTime() + form.deadline_offset * 3600 * 1000)
      const created = await createOrder({
        priority: form.priority,
        deadline: deadline.toISOString(),
        abnormal_reason: form.abnormal_reason || undefined,
        report: {
          report_source: form.report_source,
          user_name: form.user_name,
          user_phone: form.user_phone,
          user_address: form.user_address,
          leak_type: form.leak_type,
          leak_location: form.leak_location || undefined,
          report_desc: form.report_desc,
          report_time: now.toISOString(),
        },
      })
      router.navigate({ to: "/orders/$id", params: { id: String(created.id) } })
    } catch (e: any) {
      setErr(e.message || "创建失败")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-slate-800">新建抢修工单</h2>
        <div className="text-xs text-slate-500">
          由 <b className="text-slate-700">{user.full_name}</b> 录入 · 创建时间 {fmtDate(new Date().toISOString())}
        </div>
      </div>

      <form onSubmit={onSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 card section-editable">
          <div className="card-header">
            <div>
              <h3 className="font-semibold">📞 报漏报修（可编辑）</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                窗口人员维护入口数据，提交派单后进入抄表主管队列
              </p>
            </div>
            <span className="badge bg-water-50 text-water-700 border-water-200">
              阶段：报漏
            </span>
          </div>
          <div className="card-body grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="来源渠道">
              <select className="select" value={form.report_source}
                onChange={(e) => update("report_source", e.target.value)}>
                {["电话报修", "微信公众号", "APP报修", "现场报修", "热线96116", "物业转报"].map(x => (
                  <option key={x} value={x}>{x}</option>
                ))}
              </select>
            </Field>
            <Field label="漏水类型" required>
              <select className="select" value={form.leak_type}
                onChange={(e) => update("leak_type", e.target.value)}>
                {["水管漏水", "水表漏水", "水龙头漏水", "水表故障", "水表自转",
                  "主管道爆裂", "消防栓漏水", "暖气管漏水", "屋顶渗水",
                  "下水管道返水", "淋浴头漏水", "厕所漏水", "其他"].map(x => (
                  <option key={x} value={x}>{x}</option>
                ))}
              </select>
            </Field>
            <Field label="用户姓名" required>
              <input className="input" value={form.user_name}
                onChange={(e) => update("user_name", e.target.value)}
                placeholder="请输入用户姓名" />
            </Field>
            <Field label="联系电话" required>
              <input className="input" value={form.user_phone}
                onChange={(e) => update("user_phone", e.target.value)}
                placeholder="请输入手机号" />
            </Field>
            <Field label="用户地址" required full>
              <input className="input" value={form.user_address}
                onChange={(e) => update("user_address", e.target.value)}
                placeholder="详细地址（区/街道/小区/楼栋/单元/门牌号）" />
            </Field>
            <Field label="漏水位置" full>
              <input className="input" value={form.leak_location}
                onChange={(e) => update("leak_location", e.target.value)}
                placeholder="如：厨房水槽下方、地下车库B2层消防主管道" />
            </Field>
            <Field label="报修描述" required full>
              <textarea className="textarea" value={form.report_desc}
                onChange={(e) => update("report_desc", e.target.value)}
                placeholder="请详细描述漏水现象、严重程度、是否已采取临时措施等" />
            </Field>
          </div>
        </div>

        <div className="space-y-4">
          <div className="card section-editable">
            <div className="card-header">
              <h3 className="font-semibold">⚙️ 工单参数</h3>
            </div>
            <div className="card-body space-y-4">
              <Field label="优先级">
                <div className="grid grid-cols-4 gap-1.5">
                  {(Object.keys(PRIORITY_LABEL) as Priority[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => update("priority", p)}
                      className={`px-2 py-1.5 rounded-md text-xs border transition-colors
                        ${form.priority === p
                          ? "bg-slate-800 text-white border-slate-800"
                          : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"}`}
                    >
                      {PRIORITY_LABEL[p]}
                    </button>
                  ))}
                </div>
              </Field>
              <Field label="截止时间（小时后）">
                <input type="number" className="input" min={1}
                  value={form.deadline_offset}
                  onChange={(e) => update("deadline_offset", Number(e.target.value))} />
                <div className="text-[11px] text-slate-400 mt-1">
                  预计截止：{fmtDate(new Date(Date.now() + form.deadline_offset * 3600000).toISOString())}
                </div>
              </Field>
              <Field label="异常原因（选填）">
                <textarea className="textarea" value={form.abnormal_reason}
                  onChange={(e) => update("abnormal_reason", e.target.value)}
                  placeholder="高优先级说明、需要注意的事项等" />
              </Field>
            </div>
          </div>

          {err && (
            <div className="rounded-md bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-600">
              ⚠️ {err}
            </div>
          )}

          <div className="flex flex-col gap-2">
            <button type="submit" disabled={saving} className="btn-primary py-2.5">
              {saving ? "保存中..." : "💾 保存为草稿"}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => router.navigate({ to: "/orders" })}
              className="btn-secondary"
            >
              返回列表
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}

function Field({
  label, children, required, full,
}: {
  label: string
  children: React.ReactNode
  required?: boolean
  full?: boolean
}) {
  return (
    <div className={full ? "md:col-span-2" : ""}>
      <label className="label">
        {label}
        {required && <span className="text-red-500 ml-0.5">*</span>}
      </label>
      {children}
    </div>
  )
}
