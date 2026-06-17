import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { api, Manuscript, getUser, ROLE_LABELS } from "../lib/api";

export const Route = createFileRoute("/")({
  component: DashboardPage,
});

function DashboardPage() {
  const navigate = useNavigate();
  const user = getUser();
  const [stats, setStats] = useState<any>({});
  const [pending, setPending] = useState<Manuscript[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    const [statsRes, listRes] = await Promise.all([
      api.dashboardStats(),
      api.listManuscripts({ only_my: true, page_size: 5 }),
    ]);
    if (statsRes.code === 0) setStats(statsRes.data?.stats || {});
    if (listRes.code === 0) setPending(listRes.data?.items || []);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const statCards = [
    {
      label: "待审核",
      value: stats["待审核"] || 0,
      color: "from-amber-400 to-orange-500",
      icon: "📋",
      status: "pending_review",
    },
    {
      label: "审核通过",
      value: stats["审核通过"] || 0,
      color: "from-sky-400 to-blue-500",
      icon: "✅",
      status: "review_passed",
    },
    {
      label: "已同步",
      value: stats["已同步"] || 0,
      color: "from-emerald-400 to-teal-500",
      icon: "📦",
      status: "synced",
    },
    {
      label: "补正中",
      value: stats["补正中"] || 0,
      color: "from-rose-400 to-pink-500",
      icon: "🔄",
      status: "returned_for_correction",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-xl font-bold text-gray-900">
              早上好，{user?.real_name} 👋
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              当前角色：
              <span className="font-medium text-gray-700 ml-1">
                {ROLE_LABELS[user?.role || "registrar"]}
              </span>
              <span className="mx-2 text-gray-300">|</span>
              所属部门：
              <span className="font-medium text-gray-700 ml-1">
                {user?.department}
              </span>
            </p>
          </div>
          <div className="text-right">
            <div className="text-xs text-gray-400">待我处理</div>
            <div className="text-3xl font-bold text-primary-600">
              {stats.my_pending || 0}
              <span className="text-base font-normal text-gray-400 ml-1">单</span>
            </div>
            {(stats.overdue_count || 0) > 0 && (
              <div className="mt-1 text-xs text-rose-600 font-medium">
                ⚠️ 含 {stats.overdue_count} 单逾期
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((s) => (
          <button
            key={s.label}
            onClick={() =>
              navigate({
                to: "/manuscripts",
                search: { status: s.status },
              })
            }
            className="group text-left bg-white rounded-xl p-5 border border-gray-200 hover:border-primary-300 hover:shadow-md transition-all"
          >
            <div className="flex items-start justify-between">
              <div
                className={`w-11 h-11 rounded-lg bg-gradient-to-br ${s.color} flex items-center justify-center text-white text-xl shadow-md`}
              >
                {s.icon}
              </div>
              <div className="text-3xl font-bold text-gray-800 group-hover:text-primary-600 transition-colors">
                {s.value}
              </div>
            </div>
            <div className="mt-4 text-sm text-gray-600 font-medium">{s.label}</div>
            <div className="mt-1 text-xs text-gray-400">点击查看详情 →</div>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl shadow-sm border border-gray-200">
          <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
            <h3 className="font-semibold text-gray-900 flex items-center gap-2">
              <span>📌</span>
              待我处理的稿件
            </h3>
            <button
              onClick={() => navigate({ to: "/manuscripts", search: { only_my: "true" } })}
              className="text-sm text-primary-600 hover:text-primary-700"
            >
              查看全部 →
            </button>
          </div>
          <div className="divide-y divide-gray-50">
            {loading ? (
              <div className="p-8 text-center text-gray-400">加载中...</div>
            ) : pending.length === 0 ? (
              <div className="p-12 text-center">
                <div className="text-4xl mb-3">🎉</div>
                <div className="text-gray-500 font-medium">暂无待处理稿件</div>
                <div className="text-xs text-gray-400 mt-1">
                  当前环节没有需要您处理的审核单
                </div>
              </div>
            ) : (
              pending.map((m) => (
                <div
                  key={m.id}
                  onClick={() => navigate({ to: `/manuscripts/$id`, params: { id: String(m.id) } })}
                  className="px-6 py-4 hover:bg-gray-50 cursor-pointer flex items-start gap-4"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-gray-400 font-mono">
                        {m.manuscript_no}
                      </span>
                      <span
                        className={`inline-block px-2 py-0.5 text-xs rounded-full border ${
                          m.is_overdue === 1
                            ? "bg-red-50 text-red-700 border-red-200"
                            : ""
                        }`}
                      >
                        {m.is_overdue === 1 ? "⚠️ 逾期" : ""}
                      </span>
                    </div>
                    <div className="mt-1 text-sm font-medium text-gray-900 truncate">
                      {m.title}
                    </div>
                    <div className="mt-1 text-xs text-gray-500 flex gap-3">
                      <span>作者：{m.author}</span>
                      <span>分类：{m.category}</span>
                      <span>当前环节：{m.handler_role_name}</span>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 inline-block px-2.5 py-1 text-xs font-medium rounded-md border ${
                      {
                        pending_review:
                          "bg-amber-50 text-amber-700 border-amber-200",
                        review_passed:
                          "bg-sky-50 text-sky-700 border-sky-200",
                        synced: "bg-emerald-50 text-emerald-700 border-emerald-200",
                        returned_for_correction:
                          "bg-rose-50 text-rose-700 border-rose-200",
                      }[m.status]
                    }`}
                  >
                    {m.status_name}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200">
          <div className="px-6 py-4 border-b border-gray-100">
            <h3 className="font-semibold text-gray-900 flex items-center gap-2">
              <span>🔁</span>
              审核责任链
            </h3>
          </div>
          <div className="p-6 space-y-4">
            {[
              {
                role: "registrar",
                name: "采编助理（登记员）",
                desc: "登记新审核单、补齐材料、补正后提交",
                color: "purple",
              },
              {
                role: "supervisor",
                name: "责任编辑（审核主管）",
                desc: "审核办理、推进或退回补正",
                color: "blue",
              },
              {
                role: "reviewer",
                name: "总编室（复核负责人）",
                desc: "复核归档、同步完成状态",
                color: "emerald",
              },
            ].map((step, i) => (
              <div key={step.role} className="relative">
                <div className="flex gap-3">
                  <div className="relative">
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-bold shadow-md bg-${step.color}-500`}
                      style={{
                        backgroundColor:
                          step.color === "purple"
                            ? "#8b5cf6"
                            : step.color === "blue"
                            ? "#3b82f6"
                            : "#10b981",
                      }}
                    >
                      {i + 1}
                    </div>
                    {i < 2 && (
                      <div
                        className="absolute top-10 left-1/2 w-0.5 -translate-x-1/2 bg-gray-200"
                        style={{ height: "calc(100% + 16px)" }}
                      />
                    )}
                  </div>
                  <div className="flex-1 pt-1">
                    <div
                      className={`text-sm font-semibold ${
                        user?.role === step.role ? "text-primary-700" : "text-gray-800"
                      }`}
                    >
                      {step.name}
                      {user?.role === step.role && (
                        <span className="ml-2 text-xs bg-primary-100 text-primary-700 px-1.5 py-0.5 rounded">
                          当前角色
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-gray-500 mt-0.5">{step.desc}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
