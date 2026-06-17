import { createSignal, createEffect, For } from "solid-js";
import { A } from "@solidjs/router";
import type { Bill, UserRole } from "~/lib/types";
import { api } from "~/lib/api";
import { StatusBadge } from "./StatusBadge";
import { useAuth } from "~/lib/auth";

interface BillListProps {
  showFilters?: boolean;
}

export function BillList(props: BillListProps) {
  const [bills, setBills] = createSignal<Bill[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [search, setSearch] = createSignal("");
  const [statusFilter, setStatusFilter] = createSignal("");
  const { authState } = useAuth();

  const role = () => authState().user?.role as UserRole;

  const fetchBills = async () => {
    setLoading(true);
    try {
      const params: { status?: string; role?: string; search?: string } = {};
      if (statusFilter()) params.status = statusFilter();
      if (role()) params.role = role();
      if (search()) params.search = search();

      const data = await api.bills.list(params);
      setBills(data.bills);
    } catch (error) {
      console.error("Failed to fetch bills:", error);
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    fetchBills();
  });

  const getRoleQueueLabel = () => {
    switch (role()) {
      case "registrant":
        return "待登记队列";
      case "supervisor":
        return "待审核队列";
      case "reviewer":
        return "待复核队列";
      case "case_assistant":
        return "待登记队列";
      case "lawyer":
        return "待核验队列";
      case "director":
        return "全部账单";
      default:
        return "账单列表";
    }
  };

  return (
    <div class="card">
      <h2 class="page-title" style="font-size: 20px; margin-bottom: 16px;">
        {getRoleQueueLabel()}
      </h2>

      {props.showFilters !== false && (
        <div class="filter-bar">
          <div class="form-group">
            <label class="form-label">搜索</label>
            <input
              type="text"
              class="form-input"
              placeholder="账单编号、客户名称、案件编号..."
              value={search()}
              onInput={(e) => setSearch(e.currentTarget.value)}
            />
          </div>
          <div class="form-group">
            <label class="form-label">状态筛选</label>
            <select
              class="form-select"
              value={statusFilter()}
              onChange={(e) => setStatusFilter(e.currentTarget.value)}
            >
              <option value="">全部状态</option>
              <option value="pending">待接单</option>
              <option value="accepted">已接单</option>
              <option value="verified">验收通过</option>
            </select>
          </div>
          <button class="btn btn-primary" onClick={fetchBills}>
            查询
          </button>
        </div>
      )}

      {loading() ? (
        <div class="loading">加载中...</div>
      ) : bills().length === 0 ? (
        <div class="empty-state">
          <div class="empty-icon">📋</div>
          <div>暂无账单数据</div>
        </div>
      ) : (
        <div class="preview-table">
          <table class="table">
            <thead>
              <tr>
                <th>账单编号</th>
                <th>客户名称</th>
                <th>案件编号</th>
                <th>金额</th>
                <th>承办律师</th>
                <th>状态</th>
                <th>更新时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <For each={bills()}>
                {(bill) => (
                  <tr>
                    <td>{bill.bill_no}</td>
                    <td>{bill.client_name}</td>
                    <td>{bill.case_no}</td>
                    <td>¥{bill.amount.toLocaleString()}</td>
                    <td>{bill.lawyer_name}</td>
                    <td>
                      <StatusBadge status={bill.status} statusName={bill.status_name} />
                    </td>
                    <td>{new Date(bill.updated_at).toLocaleString("zh-CN")}</td>
                    <td>
                      <A href={`/bills/${bill.id}`} class="btn btn-primary" style="padding: 4px 12px; font-size: 12px;">
                        详情
                      </A>
                    </td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
