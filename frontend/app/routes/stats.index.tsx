import { useState, useEffect } from "react";
import { Link } from "@remix-run/react";
import { api, formatDateOnly, showToast } from "~/utils/api";
import StatusBadge from "~/components/StatusBadge";
import type { StatsData, RecordStatus, TrendItem } from "~/utils/types";

export default function StatsPage() {
  const [stats, setStats] = useState<StatsData | null>(null);
  const [trend, setTrend] = useState<TrendItem[]>([]);
  const [byAnimalType, setByAnimalType] = useState<Array<{ animalType: string; count: number }>>([]);
  const [byVaccine, setByVaccine] = useState<Array<{ vaccineName: string; count: number }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAll();
  }, []);

  const fetchAll = async () => {
    setLoading(true);
    try {
      const [statsRes, trendRes, animalRes, vaccineRes] = await Promise.all([
        api.getStats(),
        api.getTrend(7),
        api.getByAnimalType(),
        api.getByVaccine(),
      ]);
      setStats(statsRes);
      setTrend(trendRes.trend || []);
      setByAnimalType(animalRes as any);
      setByVaccine(vaccineRes as any);
    } catch (e: any) {
      showToast(e.message || "加载统计数据失败", "error");
    } finally {
      setLoading(false);
    }
  };

  if (loading || !stats) {
    return (
      <div className="p-6 min-h-[50vh] flex items-center justify-center">
        <div className="inline-flex items-center gap-2 text-gray-500">
          <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
          </svg>
          加载统计数据...
        </div>
      </div>
    );
  }

  const topCards = [
    {
      label: "待办",
      value: stats.todoCount || 0,
      iconBg: "bg-blue-100 text-blue-600",
      cardBg: "bg-blue-50",
      icon: (
        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
        </svg>
      ),
    },
    {
      label: "超期",
      value: stats.overdueCount || 0,
      iconBg: "bg-amber-100 text-amber-600",
      cardBg: "bg-amber-50",
      icon: (
        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
    },
    {
      label: "异常",
      value: stats.abnormalCount || 0,
      iconBg: "bg-red-100 text-red-600",
      cardBg: "bg-red-50",
      icon: (
        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
      ),
    },
    {
      label: "今日截止",
      value: stats.todayDeadline || 0,
      iconBg: "bg-orange-100 text-orange-600",
      cardBg: "bg-orange-50",
      icon: (
        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      ),
    },
  ];

  const statusOrder: RecordStatus[] = [
    "pending_submit",
    "pending_verify",
    "vet_pass",
    "pending_confirm",
    "confirm_pass",
    "verify_reject",
    "confirm_reject",
    "abnormal",
  ];

  const statusCounts = stats.statusCounts || {};
  const totalCount = Object.values(statusCounts).reduce((a, b) => a + (b || 0), 0);
  const maxStatusCount = Math.max(...Object.values(statusCounts), 1);

  const maxTrendCreated = Math.max(...trend.map((t) => t.created), 1);
  const maxTrendCompleted = Math.max(...trend.map((t) => t.completed), 1);
  const maxTrend = Math.max(maxTrendCreated, maxTrendCompleted, 1);

  const maxByVaccine = Math.max(...byVaccine.map((v) => v.count), 1);
  const totalAnimals = byAnimalType.reduce((a, b) => a + (b.count || 0), 0);

  const statusColor = (status: RecordStatus): string => {
    const map: Record<RecordStatus, string> = {
      pending_submit: "#9CA3AF",
      pending_verify: "#3B82F6",
      vet_pass: "#6366F1",
      pending_confirm: "#F97316",
      confirm_pass: "#22C55E",
      verify_reject: "#EF4444",
      confirm_reject: "#EF4444",
      abnormal: "#DC2626",
    };
    return map[status];
  };

  const completedTotal = statusCounts["confirm_pass"] || 0;
  const completionRate = totalCount > 0 ? Math.round((completedTotal / totalCount) * 100) : 0;

  const animalColors = [
    "from-pink-400 to-rose-500",
    "from-amber-400 to-orange-500",
    "from-emerald-400 to-teal-500",
    "from-sky-400 to-blue-500",
    "from-violet-400 to-purple-500",
  ];

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-6">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-blue-600 mb-3">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          返回工作台
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-800 mb-1">统计看板</h1>
            <p className="text-sm text-gray-500">全量免疫记录数据统计与可视化分析</p>
          </div>
          <button onClick={fetchAll} className="btn btn-secondary">
            <svg className="w-4 h-4 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            刷新
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {topCards.map((card) => (
          <div key={card.label} className={`${card.cardBg} rounded-xl p-5 border border-white/50 shadow-sm`}>
            <div className={`w-11 h-11 rounded-lg ${card.iconBg} flex items-center justify-center mb-3`}>
              {card.icon}
            </div>
            <p className="text-3xl font-bold text-gray-800 mb-1">{card.value}</p>
            <p className="text-sm text-gray-500">{card.label}</p>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-6 mb-6">
        <div className="card p-6 lg:col-span-1">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-gray-800">整体完成率</h3>
          </div>
          <div className="flex items-center justify-center py-4">
            <div className="relative w-44 h-44">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="42" fill="none" stroke="#E5E7EB" strokeWidth="10" />
                <circle
                  cx="50"
                  cy="50"
                  r="42"
                  fill="none"
                  stroke="url(#gradient)"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={`${(completionRate / 100) * 264} 264`}
                />
                <defs>
                  <linearGradient id="gradient" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#3B82F6" />
                    <stop offset="100%" stopColor="#22C55E" />
                  </linearGradient>
                </defs>
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-4xl font-bold text-gray-800">{completionRate}%</span>
                <span className="text-xs text-gray-500 mt-1">已确认通过</span>
              </div>
            </div>
          </div>
          <div className="space-y-2 mt-4 pt-4 border-t border-gray-100">
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-gray-600">已完成</span>
                <span className="text-gray-800 font-medium">{completedTotal} ({completionRate}%)</span>
              </div>
              <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden">
                <div className="h-full bg-green-500 rounded-full" style={{ width: `${completionRate}%` }}></div>
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-gray-600">进行中</span>
                <span className="text-gray-800 font-medium">
                  {(statusCounts["pending_submit"] || 0) + (statusCounts["pending_verify"] || 0) + (statusCounts["vet_pass"] || 0) + (statusCounts["pending_confirm"] || 0)}
                </span>
              </div>
              <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-500 rounded-full"
                  style={{
                    width: `${totalCount > 0 ? Math.round((((statusCounts["pending_submit"] || 0) + (statusCounts["pending_verify"] || 0) + (statusCounts["vet_pass"] || 0) + (statusCounts["pending_confirm"] || 0)) / totalCount) * 100) : 0}%`,
                  }}
                ></div>
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-gray-600">异常/退回</span>
                <span className="text-gray-800 font-medium">
                  {(statusCounts["verify_reject"] || 0) + (statusCounts["confirm_reject"] || 0) + (statusCounts["abnormal"] || 0)}
                </span>
              </div>
              <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-red-500 rounded-full"
                  style={{
                    width: `${totalCount > 0 ? Math.round((((statusCounts["verify_reject"] || 0) + (statusCounts["confirm_reject"] || 0) + (statusCounts["abnormal"] || 0)) / totalCount) * 100) : 0}%`,
                  }}
                ></div>
              </div>
            </div>
          </div>
        </div>

        <div className="card p-6 lg:col-span-2">
          <h3 className="font-semibold text-gray-800 mb-4">近7日趋势</h3>
          <div className="h-64 flex items-end gap-3 px-2">
            {trend.length === 0 ? (
              <div className="w-full flex items-center justify-center text-gray-400 text-sm">暂无趋势数据</div>
            ) : (
              trend.map((item, idx) => {
                const createdH = maxTrend > 0 ? (item.created / maxTrend) * 85 : 0;
                const completedH = maxTrend > 0 ? (item.completed / maxTrend) * 85 : 0;
                return (
                  <div key={idx} className="flex-1 flex flex-col items-center gap-2">
                    <div className="w-full flex items-end justify-center gap-1 h-48">
                      <div
                        className="w-2/5 bg-gradient-to-t from-blue-500 to-blue-400 rounded-t transition-all"
                        style={{ height: `${Math.max(createdH, 2)}%` }}
                        title={`新建: ${item.created}`}
                      ></div>
                      <div
                        className="w-2/5 bg-gradient-to-t from-green-500 to-green-400 rounded-t transition-all"
                        style={{ height: `${Math.max(completedH, 2)}%` }}
                        title={`完成: ${item.completed}`}
                      ></div>
                    </div>
                    <div className="flex items-center justify-center gap-2 text-xs mb-1">
                      <span className="inline-flex items-center gap-1 text-gray-600">
                        <span className="w-2 h-2 rounded bg-blue-500"></span>
                        {item.created}
                      </span>
                      <span className="inline-flex items-center gap-1 text-gray-600">
                        <span className="w-2 h-2 rounded bg-green-500"></span>
                        {item.completed}
                      </span>
                    </div>
                    <span className="text-xs text-gray-500 whitespace-nowrap">{formatDateOnly(item.date).slice(5)}</span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6 mb-6">
        <div className="card p-6">
          <h3 className="font-semibold text-gray-800 mb-4">按畜禽类型统计</h3>
          {byAnimalType.length === 0 ? (
            <div className="py-8 text-center text-gray-400 text-sm">暂无数据</div>
          ) : (
            <div className="grid grid-cols-2 gap-4">
              {byAnimalType.map((item, idx) => {
                const pct = totalAnimals > 0 ? Math.round((item.count / totalAnimals) * 100) : 0;
                return (
                  <div
                    key={item.animalType}
                    className={`rounded-xl p-4 bg-gradient-to-br ${animalColors[idx % animalColors.length]} text-white shadow-md`}
                  >
                    <p className="text-3xl font-bold mb-1">{item.count}</p>
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium opacity-95">{item.animalType}</p>
                      <span className="text-xs bg-white/25 px-2 py-0.5 rounded-full font-medium">{pct}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="card p-6">
          <h3 className="font-semibold text-gray-800 mb-4">按疫苗类型分布</h3>
          {byVaccine.length === 0 ? (
            <div className="py-8 text-center text-gray-400 text-sm">暂无数据</div>
          ) : (
            <div className="space-y-4">
              {byVaccine.map((item) => {
                const pct = totalCount > 0 ? Math.round((item.count / totalCount) * 100) : 0;
                return (
                  <div key={item.vaccineName}>
                    <div className="flex items-center justify-between text-sm mb-1.5">
                      <span className="text-gray-700 font-medium">{item.vaccineName}</span>
                      <span className="text-gray-500 font-mono">
                        {item.count} <span className="text-gray-400 ml-1">({pct}%)</span>
                      </span>
                    </div>
                    <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-blue-400 to-indigo-500 rounded-full transition-all"
                        style={{ width: `${(item.count / maxByVaccine) * 100}%` }}
                      ></div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="card p-6">
        <h3 className="font-semibold text-gray-800 mb-4">状态分布明细</h3>
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-3">
          {statusOrder.map((status) => {
            const count = statusCounts[status] || 0;
            const pct = totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;
            return (
              <div
                key={status}
                className="p-4 bg-gray-50 rounded-xl border border-gray-100 hover:bg-gray-100 transition-colors cursor-default"
              >
                <div className="flex items-start justify-between mb-3">
                  <StatusBadge status={status} />
                  <span className="text-xs text-gray-400 font-mono">{pct}%</span>
                </div>
                <p className="text-2xl font-bold text-gray-800 mb-2">{count}</p>
                <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${(count / maxStatusCount) * 100}%`,
                      backgroundColor: statusColor(status),
                    }}
                  ></div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
