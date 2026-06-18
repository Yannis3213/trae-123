import { Component } from '@angular/core';
import { RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';
import { CommonModule } from '@angular/common';
import { AuthService } from './services/auth.service';
import { ToastService } from './services/toast.service';
import { ROLE_LABEL } from './models';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <ng-container *ngIf="auth.isLoggedIn(); else loginTpl">
      <div class="header-bar">
        <div class="logo">
          🏭 制造工厂
          <span class="logo-sub">月底集中处理来料检验单系统</span>
        </div>
        <div class="user-info">
          <span class="text-muted">{{ auth.user()?.department || '' }}</span>
          <span><strong>{{ auth.user()?.name }}</strong></span>
          <span class="tag user-role-tag tag-blue">{{ ROLE_LABEL[auth.role()] }}</span>
          <button class="btn-default btn-sm" (click)="auth.logout()">退出登录</button>
        </div>
      </div>
      <div class="main-container">
        <router-outlet></router-outlet>
      </div>
    </ng-container>

    <ng-template #loginTpl>
      <router-outlet></router-outlet>
    </ng-template>

    <div *ngFor="let m of toast.messages()"
         class="toast"
         [ngStyle]="{
           background: m.type === 'error' ? '#f56c6c' :
                      m.type === 'success' ? '#67c23a' :
                      m.type === 'warning' ? '#e6a23c' : '#409eff'
         }">
      {{ m.text }}
    </div>
  `
})
export class AppComponent {
  ROLE_LABEL = ROLE_LABEL;
  constructor(public auth: AuthService, public toast: ToastService) {}
}
