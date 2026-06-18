import { Component, signal, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#1e3c72 0%,#2a5298 100%);">
      <div class="card" style="width:420px;padding:32px;">
        <h2 style="text-align:center;margin-bottom:8px;color:#303133;">
          🏭 制造工厂 · 月底集中处理系统
        </h2>
        <p style="text-align:center;color:#909399;margin-bottom:24px;font-size:13px;">
          来料检验 / 不良判定 / 来料检验单登记
        </p>

        <div class="form-row">
          <label class="required">账号</label>
          <input type="text" [(ngModel)]="form.username" placeholder="请输入用户名" autocomplete="username" />
        </div>
        <div class="form-row">
          <label class="required">密码</label>
          <input type="password" [(ngModel)]="form.password" placeholder="请输入密码"
                 (keyup.enter)="submit()" autocomplete="current-password" />
        </div>

        <button class="btn-primary" style="width:100%;padding:10px;font-size:14px;margin-top:12px;"
                [disabled]="loading()" (click)="submit()">
          {{ loading() ? '登录中...' : '登 录' }}
        </button>

        <div style="margin-top:24px;padding:12px 14px;background:#f8fbff;border-radius:6px;border:1px solid #e6f1ff;">
          <div style="font-size:12px;color:#909399;margin-bottom:8px;">
            💡 演示账号（密码均为 <code style="background:#eef;padding:0 4px;">123456</code>）：
          </div>
          <div style="display:flex;flex-direction:column;gap:4px;font-size:12px;">
            <div><span class="tag tag-blue" style="width:84px;text-align:center;">生产计划员</span> planner01 — 创建 / 补正单据</div>
            <div><span class="tag tag-orange" style="width:84px;text-align:center;">车间主任</span> director01 — 处理检验 / 判定</div>
            <div><span class="tag tag-green" style="width:84px;text-align:center;">厂务经理</span> manager01 — 复核同步</div>
          </div>
        </div>
      </div>
    </div>
  `
})
export class LoginComponent {
  private auth = inject(AuthService);
  private toast = inject(ToastService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  form = { username: '', password: '' };
  loading = signal(false);

  submit() {
    if (!this.form.username || !this.form.password) {
      this.toast.warning('请输入账号和密码');
      return;
    }
    this.loading.set(true);
    this.auth.login(this.form.username, this.form.password).subscribe({
      next: res => {
        this.loading.set(false);
        if (res.code === 0) {
          this.toast.success(`欢迎回来，${res.data.user.name}`);
          const redirect = this.route.snapshot.queryParams['redirect'] || '/orders';
          this.router.navigateByUrl(redirect);
        } else {
          this.toast.error(res.message || '登录失败');
        }
      },
      error: () => this.loading.set(false)
    });
  }
}
