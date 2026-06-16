import { DashboardStatistics } from "../utils/types.ts";
import { formatCurrency } from "../utils/api.ts";

interface StatCardProps {
  title: string;
  value: number | string;
  color: string;
  subtitle?: string;
}

function StatCard({ title, value, color, subtitle }: StatCardProps) {
  return (
    <div class={`rounded-lg shadow-sm p-6 ${color}`}>
      <p class="text-sm font-medium opacity-80">{title}</p>
      <p class="text-3xl font-bold mt-2">{value}</p>
      {subtitle && <p class="text-sm mt-1 opacity-70">{subtitle}</p>}
    </div>
  );
}

interface DashboardCardsProps {
  stats: DashboardStatistics;
  userRole: string;
}

export default function DashboardCards({ stats, userRole }: DashboardCardsProps) {
  const cards = [
    {
      title: "全部补货计划单",
      value: stats.total_orders.toString(),
      color: "bg-white border",
    },
    {
      title: "今日新增",
      value: stats.today_import_count.toString(),
      color: "bg-blue-50 border border-blue-200",
    },
  ];

  if (userRole === "clerk") {
    cards.push(
      { title: "待提交", value: stats.draft_count.toString(), color: "bg-gray-50 border border-gray-200" },
      { title: "已退回待补正", value: stats.returned_count.toString(), color: "bg-orange-50 border border-orange-200" },
      { title: "审核中", value: stats.submitted_count.toString(), color: "bg-yellow-50 border border-yellow-200" },
      { title: "已完成归档", value: stats.archived_count.toString(), color: "bg-green-50 border border-green-200" }
    );
  } else if (userRole === "supervisor") {
    cards.push(
      { title: "待办理", value: stats.submitted_count.toString(), color: "bg-blue-50 border border-blue-200" },
      { title: "已退回", value: stats.returned_count.toString(), color: "bg-orange-50 border border-orange-200" },
      { title: "已审核通过", value: stats.approved_count.toString(), color: "bg-green-50 border border-green-200" },
      { title: "已归档", value: stats.archived_count.toString(), color: "bg-gray-50 border border-gray-200" }
    );
  } else if (userRole === "reviewer") {
    cards.push(
      { title: "待复核", value: stats.pending_review_count.toString(), color: "bg-purple-50 border border-purple-200" },
      { title: "已复核", value: stats.reviewed_count?.toString() || "0", color: "bg-blue-50 border border-blue-200" },
      { title: "已归档", value: stats.archived_count.toString(), color: "bg-green-50 border border-green-200" },
      { title: "审核通过待复核", value: stats.approved_count.toString(), color: "bg-yellow-50 border border-yellow-200" }
    );
  }

  return (
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((card, index) => (
        <StatCard key={index} {...card} />
      ))}
    </div>
  );
}
