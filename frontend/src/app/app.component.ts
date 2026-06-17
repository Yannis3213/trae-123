import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterOutlet, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from './services/auth.service';
import { RoleLabels } from './models';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <ng-container *ngIf="authService.currentUser$ | async as user; else login">
      <div class="header">
        <div class="header-content">
          <h1>养老护理院-月底集中处理探视申请系统</h1>
          <div class="user-info">
            <span>
              {{ user.name }} 
              <span style="opacity: 0.8;">({{ RoleLabels[user.role] }})</span>
            </span>
            <button class="btn btn-default" (click)="logout()">退出登录</button>
          </div>
        </div>
      </div>

      <div class="container">
        <div class="nav-tabs">
          <a 
            routerLink="/applications" 
            routerLinkActive="active"
            class="nav-tab"
          >
            探视申请列表
          </a>
          <a 
            routerLink="/monthly-queue" 
            routerLinkActive="active"
            class="nav-tab"
          >
            月底处理队列
          </a>
        </div>

        <router-outlet></router-outlet>
      </div>
    </ng-container>

    <ng-template #login>
      <router-outlet></router-outlet>
    </ng-template>
  `
})
export class AppComponent {
  RoleLabels = RoleLabels;

  constructor(
    public authService: AuthService,
    private router: Router
  ) {}

  logout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
