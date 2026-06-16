import { render, h } from "preact";
import DashboardContent from "./islands/DashboardContent.tsx";
import OrderListPage from "./islands/OrderListPage.tsx";
import OrderDetailPage from "./islands/OrderDetailPage.tsx";
import OrderCorrectPage from "./islands/OrderCorrectPage.tsx";
import BatchImportList from "./islands/BatchImportList.tsx";
import BatchImportDetailPage from "./islands/BatchImportDetailPage.tsx";

declare global {
  interface Window {
    __USER__: any;
    __STATS__: any;
    __USER_ROLE__: string;
    __SHOW_IMPORT__: boolean;
    __STATUS_FILTER__: string[] | null;
    __ORDER_ID__: number;
    __BATCH_ID__: number;
  }
}

function mountClientComponents() {
  const dashboardMount = document.getElementById("dashboard-root");
  if (dashboardMount) {
    const user = window.__USER__;
    const stats = window.__STATS__;
    if (user) {
      render(h(DashboardContent, { initialStats: stats, user }), dashboardMount);
      return;
    }
  }

  const orderListMount = document.getElementById("order-list-mount");
  if (orderListMount) {
    const userRole = window.__USER_ROLE__ || "";
    const showImport = window.__SHOW_IMPORT__ || false;
    const statusFilter = window.__STATUS_FILTER__ || undefined;
    render(h(OrderListPage, { userRole, showImport, statusFilter }), orderListMount);
    return;
  }

  const orderDetailMount = document.getElementById("order-detail-mount");
  if (orderDetailMount) {
    const user = window.__USER__;
    const orderId = window.__ORDER_ID__;
    if (user && orderId) {
      render(h(OrderDetailPage, { orderId, user }), orderDetailMount);
      return;
    }
  }

  const batchImportsMount = document.getElementById("batch-imports-mount");
  if (batchImportsMount) {
    render(h(BatchImportList, {}), batchImportsMount);
    return;
  }

  const batchImportDetailMount = document.getElementById("batch-import-detail-mount");
  if (batchImportDetailMount) {
    const batchId = window.__BATCH_ID__;
    if (batchId) {
      render(h(BatchImportDetailPage, { batchId }), batchImportDetailMount);
      return;
    }
  }

  const orderCorrectMount = document.getElementById("order-correct-mount");
  if (orderCorrectMount) {
    const user = window.__USER__;
    const orderId = window.__ORDER_ID__;
    if (user && orderId) {
      render(h(OrderCorrectPage, { orderId, user }), orderCorrectMount);
      return;
    }
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", mountClientComponents);
} else {
  mountClientComponents();
}
