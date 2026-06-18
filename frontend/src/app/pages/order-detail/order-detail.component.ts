import { Component, OnInit } from "@angular/core";
import { ActivatedRoute } from "@angular/router";
import { ApiService } from "../../services/api.service";
import { AuthService } from "../../services/auth.service";

@Component({
  selector: "app-order-detail",
  templateUrl: "./order-detail.component.html",
})
export class OrderDetailComponent implements OnInit {
  order: any = null;
  editMode = false;
  editModel: any = {};
  error = "";
  success = "";
  users: any[] = [];
  samplers: any[] = [];
  supervisors: any[] = [];
  pms: any[] = [];

  constructor(private route: ActivatedRoute, private api: ApiService, public auth: AuthService) {}

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get("id"));
    this.loadOrder(id);
    this.loadUsers();
  }

  loadOrder(id: number): void {
    this.api.getOrder(id).subscribe((order) => {
      this.order = order;
      this.editModel = { ...order };
    });
  }

  loadUsers(): void {
    this.api.getUsers().subscribe((users) => {
      this.users = users;
      this.samplers = users.filter((u) => u.role === "sampler");
      this.supervisors = users.filter((u) => u.role === "supervisor");
      this.pms = users.filter((u) => u.role === "pm");
    });
  }

  toggleEdit(): void {
    this.editMode = !this.editMode;
    if (this.editMode) {
      this.editModel = { ...this.order };
    }
  }

  saveEdit(): void {
    this.error = "";
    this.success = "";
    this.api.updateOrder(this.order.id, {
      ...this.editModel,
      operator_id: this.auth.userId,
      log_action: "编辑整改复测单详情",
    }).subscribe({
      next: (updated) => {
        this.order = updated;
        this.editMode = false;
        this.success = "保存成功";
      },
      error: (err) => {
        this.error = err.error?.error || "保存失败";
      },
    });
  }

  resolveDiscrepancy(id: number): void {
    this.api.resolveDiscrepancy(id).subscribe(() => {
      this.loadOrder(this.order.id);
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

  sourceLabel(src: string): string {
    return src === "import" ? "批量导入" : "线上录入";
  }
}
