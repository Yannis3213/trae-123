import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-forbidden',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div class="forbidden-page">
      <div class="forbidden-card">
        <div class="forbidden-icon">🚫</div>
        <h2>权限不足</h2>
        <p>您当前的角色无权访问该页面，请联系管理员或切换其他账号。</p>
        <a routerLink="/" class="back-btn">返回首页</a>
      </div>
    </div>
  `,
  styles: [`
    .forbidden-page { min-height: 60vh; display: flex; align-items: center; justify-content: center; }
    .forbidden-card { text-align: center; padding: 40px; }
    .forbidden-icon { font-size: 64px; margin-bottom: 16px; }
    h2 { margin: 0 0 12px; color: #111827; }
    p { color: #6b7280; margin: 0 0 24px; }
    .back-btn {
      display: inline-block;
      padding: 10px 24px;
      background: #1e40af;
      color: #fff;
      text-decoration: none;
      border-radius: 6px;
    }
  `],
})
export class ForbiddenComponent {}
