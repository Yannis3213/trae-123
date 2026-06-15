import { Component } from '@angular/core';
import { Router } from '@angular/router';

@Component({
  selector: 'app-forbidden',
  template: `
    <div class="forbidden-container">
      <div class="forbidden-box">
        <div class="forbidden-code">403</div>
        <h2>无权访问</h2>
        <p>您没有权限访问该页面，请联系管理员</p>
        <button class="btn btn-primary" (click)="goBack()">返回上一页</button>
        <button class="btn" (click)="goHome()">返回首页</button>
      </div>
    </div>
  `,
  styles: [`
    .forbidden-container {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #f0f2f5;
    }
    .forbidden-box {
      text-align: center;
      background: #fff;
      padding: 48px;
      border-radius: 8px;
      box-shadow: 0 4px 12px rgba(0,0,0,0.08);
    }
    .forbidden-code {
      font-size: 72px;
      font-weight: bold;
      color: #ff4d4f;
      margin-bottom: 16px;
    }
    h2 {
      margin: 0 0 8px 0;
      font-size: 24px;
      color: #1a1a1a;
    }
    p {
      margin: 0 0 24px 0;
      color: #666;
      font-size: 14px;
    }
    .btn {
      padding: 8px 20px;
      border-radius: 4px;
      cursor: pointer;
      font-size: 14px;
      border: 1px solid #d9d9d9;
      background: #fff;
      margin: 0 6px;
    }
    .btn-primary {
      background: #1890ff;
      border-color: #1890ff;
      color: #fff;
    }
  `],
  standalone: true
})
export class ForbiddenComponent {
  constructor(private router: Router) {}

  goBack() {
    history.back();
  }

  goHome() {
    this.router.navigate(['/']);
  }
}
