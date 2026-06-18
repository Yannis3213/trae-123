import { Component, OnInit } from "@angular/core";
import { ApiService } from "../../services/api.service";
import { AuthService } from "../../services/auth.service";
import { Router } from "@angular/router";

@Component({
  selector: "app-verification",
  templateUrl: "./verification.component.html",
})
export class VerificationComponent implements OnInit {
  orders: any[] = [];
  filterStatus = "";
  detailOrder: any = null;
  reviewNote = "";
  error = "";
  success = "";

  constructor(private api: ApiService, public auth: AuthService, private router: Router) {}

  ngOnInit(): void {
    this.loadOrders();
  }

  loadOrders(): void {
    this.api.listOrders({ status: this.filterStatus || undefined }).subscribe((orders) => {
      this.orders = orders;
    });
  }

  openDetail(order: any): void {
    this.api.getOrder(order.id).subscribe((detail) => {
      this.detailOrder = detail;
      this.reviewNote = "";
      this.error = "";
      this.success = "";
    });
  }

  closeDetail(): void {
    this.detailOrder = null;
  }

  approveOrder(order: any): void {
    this.error = "";
    this.success = "";
    this.api.updateOrder(order.id, {
      status: "review_passed",
      operator_id: this.auth.userId,
      log_action: "过程核验-审核通过",
      detail: this.reviewNote || "检测主管核验通过",
    }).subscribe({
      next: (updated) => {
        this.success = `${order.order_no} 已审核通过`;
        this.detailOrder = updated;
        this.loadOrders();
      },
      error: (err) => {
        this.error = err.error?.error || "操作失败";
      },
    });
  }

  returnOrder(order: any): void {
    this.error = "";
    this.success = "";
    this.api.updateOrder(order.id, {
      status: "pending_review",
      operator_id: this.auth.userId,
      log_action: "过程核验-退回补正",
      detail: this.reviewNote || "需补充材料后重新审核",
      correction_note: this.reviewNote,
    }).subscribe({
      next: (updated) => {
        this.success = `${order.order_no} 已退回补正`;
        this.detailOrder = updated;
        this.loadOrders();
      },
      error: (err) => {
        this.error = err.error?.error || "操作失败";
      },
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
}
