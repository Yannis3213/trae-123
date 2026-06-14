import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from './services/auth.service';
import {
  User,
  ROLE_LABELS,
  STATUS_LABELS,
  PRIORITY_LABELS,
  UserRole,
  TaskStatus,
  TaskPriority,
} from './interfaces/task.interface';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css'],
})
export class AppComponent {
  title = '保险代理公司-批量导入后校验续保任务系统';

  readonly roleLabels = ROLE_LABELS;
  readonly statusLabels = STATUS_LABELS;
  readonly priorityLabels = PRIORITY_LABELS;

  constructor(
    public authService: AuthService,
    private router: Router
  ) {}

  get currentUser(): User | null {
    return this.authService.getUser();
  }

  getRoleLabel(role: UserRole): string {
    return this.roleLabels[role] || role;
  }

  getStatusLabel(status: TaskStatus): string {
    return this.statusLabels[status] || status;
  }

  getPriorityLabel(priority: TaskPriority): string {
    return this.priorityLabels[priority] || priority;
  }

  logout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
