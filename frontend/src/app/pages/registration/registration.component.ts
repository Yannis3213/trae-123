import { Component, OnInit } from "@angular/core";
import { ApiService } from "../../services/api.service";
import { AuthService } from "../../services/auth.service";
import { Router } from "@angular/router";

@Component({
  selector: "app-registration",
  templateUrl: "./registration.component.html",
})
export class RegistrationComponent implements OnInit {
  orders: any[] = [];
  filteredOrders: any[] = [];
  filterStatus = "";
  filterCustomer = "";
  showForm = false;
  formModel: any = {};
  users: any[] = [];
  samplers: any[] = [];
  supervisors: any[] = [];
  pms: any[] = [];
  editingId: number | null = null;
  error = "";
  success = "";

  constructor(private api: ApiService, public auth: AuthService, private router: Router) {}

  ngOnInit(): void {
    this.loadUsers();
    this.loadOrders();
  }

  loadUsers(): void {
    this.api.getUsers().subscribe((users) => {
      this.users = users;
      this.samplers = users.filter((u) => u.role === "sampler");
      this.supervisors = users.filter((u) => u.role === "supervisor");
      this.pms = users.filter((u) => u.role === "pm");
    });
  }

  loadOrders(): void {
    this.api.listOrders().subscribe((orders) => {
      this.orders = orders;
      this.applyFilter();
    });
  }

  applyFilter(): void {
    this.filteredOrders = this.orders.filter((o) => {
      if (this.filterStatus && o.status !== this.filterStatus) return false;
      if (this.filterCustomer && !o.customer_name.includes(this.filterCustomer)) return false;
      return true;
    });
  }

  openCreateForm(): void {
    this.showForm = true;
    this.editingId = null;
    this.formModel = {
      order_no: "",
      customer_name: "",
      test_item: "",
      original_result: "",
      rectification_requirement: "",
      retest_date: "",
      retest_result: "",
      status: "pending_review",
      sampler_id: this.auth.userId,
      evidence: "",
      exception_reason: "",
      import_source: "online",
      batch_no: "",
      correction_note: "",
    };
    this.error = "";
    this.success = "";
  }

  openEditForm(order: any): void {
    this.showForm = true;
    this.editingId = order.id;
    this.formModel = { ...order };
    this.error = "";
    this.success = "";
  }

  saveOrder(): void {
    this.error = "";
    this.success = "";
    if (!this.formModel.order_no || !this.formModel.customer_name || !this.formModel.test_item) {
      this.error = "单号、客户名称、检测项目为必填";
      return;
    }
    if (this.editingId) {
      this.formModel.operator_id = this.auth.userId;
      this.formModel.log_action = "编辑整改复测单";
      this.api.updateOrder(this.editingId, this.formModel).subscribe({
        next: () => {
          this.success = "整改复测单已更新";
          this.showForm = false;
          this.loadOrders();
        },
        error: (err) => {
          this.error = err.error?.error || "更新失败";
        },
      });
    } else {
      this.api.createOrder(this.formModel).subscribe({
        next: () => {
          this.success = "整改复测单已创建";
          this.showForm = false;
          this.loadOrders();
        },
        error: (err) => {
          this.error = err.error?.error || "创建失败";
        },
      });
    }
  }

  cancelForm(): void {
    this.showForm = false;
    this.editingId = null;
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
