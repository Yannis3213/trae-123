import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { GET, getCurrentUser } from "~/lib/api";

type WorkOrder = {
  id: number;
  order_no: string;
  apartment_no: string;
  facility_type: string;
  facility_name: string;
  description: string;
  priority: string;
  priority_label: string;
  status: string;
  status_label: string;
  deadline: string | null;
  created_at: string;
  current_queue: string;
  queue_label: string;
  queue_owner: string | null;
  source_type: string;
  source_label: string;
  has_diff: boolean;
  reporter_id: number | null;
  reporter_name: string | null;
  coordinator_id: number | null;
  coordinator_name: string | null;
  manager_id: number | null;
  manager_name: string | null;
  responsible_id: number | null;
  responsible_name: string | null;
  responsible_role: string | null;
  report_incomplete: boolean;
  acceptance_incomplete: boolean;
  revisit_incomplete: boolean;
};

type User = {
  id: number;
  username: string;
  role: string;
  name: string;
  role_label: string;
};

const QUEUE_TABS: Record<string, { key: string; label: string; role: string }[]> = {
  rental_specialist: [
    { key: "rental", label: "租务队列", role: "rental_specialist" },
  ],
  maintenance_coordinator: [
    { key: "coordination", label: "协调队列", role: "maintenance_coordinator" },
  ],
  store_manager: [
    { key: "management", label: "经理队列", role: "store_manager" },
  ],
};

const ALL_QUEUE_TABS = [
  { key: "rental", label: "租务队列", role: "rental_specialist" },
  { key: "coordination", label: "协调队列", role: "maintenance_coordinator" },
  { key: "management", label: "经理队列", role: "store_manager" },
];

export const Route = createFileRoute("/work-orders")({
  component: WorkOrdersPage,
});

function WorkOrdersPage() {
  const search = Route.useSearch() as Record<string, string | undefined>;
  const navigate = useNavigate({ from: "/work-orders" });
  const user = getCurrentUser();
  const [orders, setOrders] = useState<WorkOrder[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<string>(search.current_queue || "");

  const [statusFilter, setStatusFilter] = useState<string>(search.status || "");
  const [priorityFilter, setPriorityFilter] = useState<string>(search.priority || "");
  const [responsibleFilter, setResponsibleFilter] = useState<string>(search.responsible_id || "");
  const [deadlineFrom, setDeadlineFrom] = useState<string>(search.deadline_from || "");
  const [deadlineTo, setDeadlineTo] = useState<string>(search.deadline_to || "");
  const [keyword, setKeyword] = useState<string>(search.keyword || "");

  const availableTabs = user ? (QUEUE_TABS[user.role] || ALL_QUEUE_TABS) : ALL_QUEUE_TABS;

  useEffect(() => {
    if (!activeTab && user) {
      const defaultTab = QUEUE_TABS[user.role]?.[0]?.key || "";
      setActiveTab(defaultTab);
    }
  }, [user]);

  useEffect(() => {
    loadOrders();
    loadUsers();
  }, [search.status, search.priority, search.current_queue, search.responsible_id, search.deadline_from, search.deadline_to, search.keyword]);

  const loadUsers = async () => {
    try {
      const data = await GET<User[]>("/api/auth/users");
      setUsers(data);
    } catch (err: any) {
      console.error(err);
    }
  };

  const loadOrders = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.status) params.append("status", search.status);
      if (search.priority) params.append("priority", search.priority);
      if (search.current_queue) params.append("current_queue", search.current_queue);
      if (search.responsible_id) params.append("responsible_id", search.responsible_id);
      if (search.deadline_from) params.append("deadline_from", search.deadline_from);
      if (search.deadline_to) params.append("deadline_to", search.deadline_to);
      if (search.keyword) params.append("keyword", search.keyword);
      const qs = params.toString();
      const data = await GET<WorkOrder[]>(`/api/work-orders/${qs ? "?" + qs : ""}`);
      setOrders(data);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const applyFilters = () => {
    navigate({
      to: "/work-orders",
      search: {
        status: statusFilter || undefined,
        priority: priorityFilter || undefined,
        current_queue: activeTab || undefined,
        responsible_id: responsibleFilter || undefined,
        deadline_from: deadlineFrom || undefined,
        deadline_to: deadlineTo || undefined,
        keyword: keyword || undefined,
      },
      replace: true,
    } as any);
  };

  const resetFilters = () => {
    setStatusFilter("");
    setPriorityFilter("");
    setResponsibleFilter("");
    setDeadlineFrom("");
    setDeadlineTo("");
    setKeyword("");
    if (user) {
      const defaultTab = QUEUE_TABS[user.role]?.[0]?.key || "";
      setActiveTab(defaultTab);
    }
    navigate({
      to: "/work-orders",
      search: { current_queue: activeTab || undefined },
      replace: true,
    } as any);
  };

  const switchTab = (tabKey: string) => {
    setActiveTab(tabKey);
    navigate({
      to: "/work-orders",
      search: {
        ...search,
        current_queue: tabKey || undefined,
      },
      replace: true,
    } as any);
  };

  const priorityBadge = (p: string) => {
    const colors: Record<string, string> = {
      urgent: "bg-red-100 text-red-700 border-red-200",
      high: "bg-orange-100 text-orange-700 border-orange-200",
      medium: "bg-yellow-100 text-yellow-700 border-yellow-200",
      low: "bg-green-100 text-green-700 border-green-200",
    };
    return colors[p] || "bg-gray-100 text-gray-700 border-gray-200";
  };

  const statusBadge = (s: string) => {
    const colors: Record<string, string> = {
      pending_dispatch: "bg-yellow-100 text-yellow-800 border-yellow-200",
      in_progress: "bg-blue-100 text-blue-800 border-blue-200",
      closed: "bg-green-100 text-green-800 border-green-200",
    };
    return colors[s] || "bg-gray-100 text-gray-800 border-gray-200";
  };

  const fmtDate = (s: string | null) => {
    if (!s) return "-";
    return new Date(s).toLocaleString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  };

  const getResponsibleOptions = () => {
    if (!activeTab) return users;
    if (activeTab === "rental") return users.filter(u => u.role === "rental_specialist");
    if (activeTab === "coordination") return users.filter(u => u.role === "maintenance_coordinator");
    if (activeTab === "management") return users.filter(u => u.role === "store_manager");
    return users;
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">维修工单</h1>
          <p className="text-gray-500 mt-1">
            {user?.role_label || ""} · 列表支持责任人、优先级、截止时间、状态筛选
          </p>
        </div>
        <Link
          to="/batch-import"
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition font-medium"
        >
          批量导入
        </Link>
      </div>

      <div className="bg-white rounded-lg shadow border border-gray-200">
        <div className="border-b border-gray-200">
          <nav className="flex space-x-1 px-4" aria-label="Tabs">
            {availableTabs.map((tab) => (
              <button
                key={tab.key}
                onClick={() => switchTab(tab.key)}
                className={`px-4 py-3 text-sm font-medium border-b-2 transition ${
                  (activeTab === tab.key || (!activeTab && availableTabs.length === 1))
                    ? "border-blue-500 text-blue-600"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="p-4 border-b border-gray-200 bg-gray-50">
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3">
            <div>
              <label className="block text-xs text-gray-500 mb-1">关键字</label>
              <input
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="工单号/房间/设施"
                className="w-full px-3 py-2 border border-gray-300 rounded text-sm outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">状态</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded text-sm outline-none focus:border-blue-500"
              >
                <option value="">全部</option>
                <option value="pending_dispatch">待派发</option>
                <option value="in_progress">处理中</option>
                <option value="closed">已关闭</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">优先级</label>
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded text-sm outline-none focus:border-blue-500"
              >
                <option value="">全部</option>
                <option value="urgent">紧急</option>
                <option value="high">高</option>
                <option value="medium">中</option>
                <option value="low">低</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">责任人</label>
              <select
                value={responsibleFilter}
                onChange={(e) => setResponsibleFilter(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded text-sm outline-none focus:border-blue-500"
              >
                <option value="">全部</option>
                {getResponsibleOptions().map(u => (
                  <option key={u.id} value={u.id}>{u.name} ({u.role_label})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">截止时间（起）</label>
              <input
                type="date"
                value={deadlineFrom}
                onChange={(e) => setDeadlineFrom(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded text-sm outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">截止时间（止）</label>
              <input
                type="date"
                value={deadlineTo}
                onChange={(e) => setDeadlineTo(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded text-sm outline-none focus:border-blue-500"
              />
            </div>
          </div>
          <div className="flex justify-end space-x-2 mt-3">
            <button
              onClick={resetFilters}
              className="px-4 py-2 border border-gray-300 text-gray-700 rounded text-sm hover:bg-gray-50 transition"
            >
              重置
            </button>
            <button
              onClick={applyFilters}
              className="px-4 py-2 bg-blue-600 text-white rounded text-sm hover:bg-blue-700 transition"
            >
              查询
            </button>
          </div>
        </div>

        <div className="overflow-hidden">
          {loading ? (
            <div className="py-16 text-center text-gray-500">加载中...</div>
          ) : orders.length === 0 ? (
            <div className="py-16 text-center text-gray-500">暂无维修工单</div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-4 py-3 text-left font-medium text-gray-700">工单号</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-700">房间</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-700">设施</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-700">责任人</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-700">优先级</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-700">状态</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-700">截止时间</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-700">异常标记</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-700">操作</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="px-4 py-3 font-mono text-xs">{o.order_no}</td>
                    <td className="px-4 py-3">{o.apartment_no}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{o.facility_name}</div>
                      <div className="text-xs text-gray-500">{o.facility_type}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-sm">{o.responsible_name || "-"}</div>
                      <div className="text-xs text-gray-500">{o.responsible_role || ""}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded text-xs border ${priorityBadge(o.priority)}`}>
                        {o.priority_label}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded text-xs border ${statusBadge(o.status)}`}>
                        {o.status_label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-600">{fmtDate(o.deadline)}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {o.acceptance_incomplete && (
                          <span className="px-1.5 py-0.5 rounded text-xs bg-orange-100 text-orange-700 border border-orange-200">
                            接单不齐
                          </span>
                        )}
                        {o.revisit_incomplete && (
                          <span className="px-1.5 py-0.5 rounded text-xs bg-red-100 text-red-700 border border-red-200">
                            回访不齐
                          </span>
                        )}
                        {o.has_diff && (
                          <span className="px-1.5 py-0.5 rounded text-xs bg-purple-100 text-purple-700 border border-purple-200">
                            有差异
                          </span>
                        )}
                        {o.report_incomplete && (
                          <span className="px-1.5 py-0.5 rounded text-xs bg-yellow-100 text-yellow-700 border border-yellow-200">
                            报修不齐
                          </span>
                        )}
                        {!o.acceptance_incomplete && !o.revisit_incomplete && !o.has_diff && !o.report_incomplete && (
                          <span className="text-xs text-gray-400">正常</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Link to={"/work-orders/$id" as any} params={{ id: String(o.id) } as any} className="text-blue-600 hover:underline text-sm">
                        详情
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
