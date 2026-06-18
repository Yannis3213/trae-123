import { Component, OnInit } from "@angular/core";
import { ApiService } from "../../services/api.service";
import { AuthService } from "../../services/auth.service";
import { Router } from "@angular/router";

@Component({
  selector: "app-ledger",
  templateUrl: "./ledger.component.html",
})
export class LedgerComponent implements OnInit {
  orders: any[] = [];
  filteredOrders: any[] = [];
  filterCustomer = "";
  filterStatus = "";
  filterOrderNo = "";
  filterImportSource = "";
  stats: any = null;

  constructor(private api: ApiService, public auth: AuthService, private router: Router) {}

  ngOnInit(): void {
    this.loadOrders();
    this.loadStats();
  }

  loadOrders(): void {
    this.api.listOrders().subscribe((orders) => {
      this.orders = orders;
      this.applyFilter();
    });
  }

  loadStats(): void {
    this.api.getStatistics().subscribe((stats) => {
      this.stats = stats;
    });
  }

  applyFilter(): void {
    this.filteredOrders = this.orders.filter((o) => {
      if (this.filterStatus && o.status !== this.filterStatus) return false;
      if (this.filterCustomer && !o.customer_name.includes(this.filterCustomer)) return false;
      if (this.filterOrderNo && !o.order_no.includes(this.filterOrderNo)) return false;
      if (this.filterImportSource && o.import_source !== this.filterImportSource) return false;
      return true;
    });
  }

  goToDetail(id: number): void {
    this.router.navigate(["/order", id]);
  }

  statusLabel(status: string): string {
    const map: Record<string, string> = { pending_review: "待审核", review_passed: "审核通过", synced: "已同步" };
    return map[status] || status;
  }

  statusClass(status: string): string {
    const map: Record<string, string> = { pending_review: "status-pending", review_passed: "status-passed", synced: "status-synced" };
    return map[status] || "";
  }

  exceptionTag(reason: string): string {
    if (!reason) return "";
    if (reason.includes("逾期")) return "exception-overdue";
    if (reason.includes("缺")) return "exception-missing";
    if (reason.includes("退回") || reason.includes("补正")) return "exception-correction";
    if (reason.includes("冲突")) return "exception-conflict";
    return "exception-other";
  }

  sourceLabel(src: string): string {
    return src === "import" ? "批量导入" : "线上录入";
  }
}
