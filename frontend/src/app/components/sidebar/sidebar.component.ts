import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="sidebar">
      <div class="logo">
        <span class="logo-icon">🐄</span>
        <span class="logo-text">畜牧管理系统</span>
      </div>
      <nav class="nav-menu">
        <a routerLink="/requisitions" routerLinkActive="active" class="nav-item">
          <span class="nav-icon">📋</span>
          <span class="nav-text">领用单管理</span>
        </a>
      </nav>
    </div>
  `,
  styles: [`
    .sidebar {
      width: 220px;
      height: 100vh;
      background: linear-gradient(180deg, #001529 0%, #002140 100%);
      position: fixed;
      left: 0;
      top: 0;
      display: flex;
      flex-direction: column;
      z-index: 100;
    }
    .logo {
      height: 64px;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    }
    .logo-icon {
      font-size: 24px;
    }
    .logo-text {
      color: #fff;
      font-size: 16px;
      font-weight: 600;
    }
    .nav-menu {
      flex: 1;
      padding: 12px 0;
    }
    .nav-item {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 12px 24px;
      color: rgba(255, 255, 255, 0.65);
      text-decoration: none;
      transition: all 0.3s;
      cursor: pointer;
    }
    .nav-item:hover {
      color: #fff;
      background: rgba(255, 255, 255, 0.08);
    }
    .nav-item.active {
      color: #fff;
      background: #1890ff;
    }
    .nav-icon {
      font-size: 16px;
      width: 20px;
      text-align: center;
    }
    .nav-text {
      font-size: 14px;
    }
  `]
})
export class SidebarComponent {}
