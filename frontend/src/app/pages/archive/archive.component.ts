import { Component, OnInit } from "@angular/core";
import { ApiService } from "../../services/api.service";
import { AuthService } from "../../services/auth.service";

@Component({
  selector: "app-archive",
  templateUrl: "./archive.component.html",
})
export class ArchiveComponent implements OnInit {
  orders: any[] = [];
  filterStatus = "";
  detailOrder: any = null;
  archiveNote = "";
  error = "";
  success = "";

  constructor(private api: ApiService, public auth: AuthService) {}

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
      this.archiveNote = "";
      this.error = "";
      this.success = "";
    });
  }

  closeDetail(): void {
    this.detailOrder = null;
  }

  syncOrder(order: any): void {
    this.error = "";
    this.success = "";
    if (order.status !== "review_passed") {
      this.error = "仅审核通过的整改复测单可确认归档同步";
      return;
    }
    this.api.updateOrder(order.id, {
      status: "synced",
      operator_id: this.auth.userId,
      log_action: "复核归档-确认同步",
      detail: this.archiveNote || "项目负责人确认结果，归档同步完成",
    }).subscribe({
      next: (updated) => {
        this.success = `${order.order_no} 已同步归档`;
        this.detailOrder = updated;
        this.loadOrders();
      },
      error: (err) => {
        this.error = err.error?.error || "操作失败";
      },
    });
  }

  returnToReview(order: any): void {
    this.error = "";
    this.success = "";
    if (order.status === "synced") {
      this.error = "已同步的整改复测单不可回退";
      return;
    }
    this.api.updateOrder(order.id, {
      status: "pending_review",
      operator_id: this.auth.userId,
      log_action: "复核归档-退回重审",
      detail: this.archiveNote || "需重新审核",
      correction_note: this.archiveNote,
    }).subscribe({
      next: (updated) => {
        this.success = `${order.order_no} 已退回重审`;
        this.detailOrder = updated;
        this.loadOrders();
      },
      error: (err) => {
        this.error = err.error?.error || "操作失败";
      },
    });
  }

  resolveDiscrepancy(id: number): void {
    this.api.resolveDiscrepancy(id).subscribe(() => {
      if (this.detailOrder) {
        this.openDetail(this.detailOrder);
      }
    });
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
