import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { User, UserRole, demoAccounts, roleNames } from '../../models/user.model';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule],
  template: `
    <header class="header">
      <div class="header-left">
        <h2 class="page-title">{{ pageTitle }}</h2>
      </div>
      <div class="header-right">
        <div class="user-dropdown" (click)="toggleDropdown()">
          <div class="user-info">
            <div class="avatar">{{ currentUser?.name?.charAt(0) || 'U' }}</div>
            <div class="user-details">
              <span class="user-name">{{ currentUser?.name }}</span>
              <span class="user-role">{{ currentUser?.roleName }}</span>
            </div>
            <span class="dropdown-arrow" [class.open]="dropdownOpen">▼</span>
          </div>
          <div class="dropdown-menu" *ngIf="dropdownOpen">
            <div class="dropdown-section">
              <span class="section-title">快速切换角色</span>
              <a
                *ngFor="let account of demoAccounts"
                class="dropdown-item"
                [class.active]="account.role === currentUser?.role"
                (click)="switchRole(account.role)"
              >
                <span class="role-name">{{ account.name }}</span>
                <span class="role-tag">{{ roleNames[account.role] }}</span>
              </a>
            </div>
            <div class="dropdown-divider"></div>
            <a class="dropdown-item logout" (click)="logout()">
              <span>🚪</span>
              <span>退出登录</span>
            </a>
          </div>
        </div>
      </div>
    </header>
  `,
  styles: [`
    .header {
      height: 64px;
      background: #fff;
      border-bottom: 1px solid #f0f0f0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 24px;
      position: fixed;
      top: 0;
      left: 220px;
      right: 0;
      z-index: 99;
    }
    .page-title {
      font-size: 18px;
      font-weight: 600;
      color: #262626;
      margin: 0;
    }
    .user-dropdown {
      position: relative;
      cursor: pointer;
    }
    .user-info {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 12px;
      border-radius: 6px;
      transition: background 0.3s;
    }
    .user-info:hover {
      background: #f5f5f5;
    }
    .avatar {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      background: linear-gradient(135deg, #1890ff, #096dd9);
      color: #fff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 14px;
      font-weight: 600;
    }
    .user-details {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .user-name {
      font-size: 14px;
      font-weight: 500;
      color: #262626;
    }
    .user-role {
      font-size: 12px;
      color: #8c8c8c;
    }
    .dropdown-arrow {
      font-size: 10px;
      color: #bfbfbf;
      transition: transform 0.3s;
    }
    .dropdown-arrow.open {
      transform: rotate(180deg);
    }
    .dropdown-menu {
      position: absolute;
      top: 100%;
      right: 0;
      margin-top: 8px;
      background: #fff;
      border-radius: 8px;
      box-shadow: 0 6px 16px rgba(0, 0, 0, 0.12);
      min-width: 220px;
      padding: 8px 0;
      z-index: 1000;
    }
    .dropdown-section {
      padding: 8px 0;
    }
    .section-title {
      display: block;
      padding: 4px 16px;
      font-size: 12px;
      color: #8c8c8c;
      margin-bottom: 4px;
    }
    .dropdown-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 10px 16px;
      font-size: 14px;
      color: #262626;
      transition: background 0.3s;
    }
    .dropdown-item:hover {
      background: #f5f5f5;
    }
    .dropdown-item.active {
      background: #e6f7ff;
      color: #1890ff;
    }
    .role-name {
      font-weight: 500;
    }
    .role-tag {
      font-size: 12px;
      padding: 2px 8px;
      background: #f0f0f0;
      border-radius: 4px;
      color: #595959;
    }
    .dropdown-divider {
      height: 1px;
      background: #f0f0f0;
      margin: 4px 0;
    }
    .dropdown-item.logout {
      color: #ff4d4f;
      gap: 8px;
      justify-content: flex-start;
    }
    .dropdown-item.logout:hover {
      background: #fff1f0;
    }
  `]
})
export class HeaderComponent implements OnInit {
  currentUser: User | null = null;
  dropdownOpen = false;
  demoAccounts = demoAccounts;
  roleNames = roleNames;
  pageTitle = '领用单管理';

  constructor(
    private authService: AuthService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.authService.currentUser$.subscribe(user => {
      this.currentUser = user;
    });
  }

  toggleDropdown(): void {
    this.dropdownOpen = !this.dropdownOpen;
  }

  switchRole(role: UserRole): void {
    this.dropdownOpen = false;
    this.authService.loginByRole(role).subscribe();
  }

  logout(): void {
    this.dropdownOpen = false;
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
