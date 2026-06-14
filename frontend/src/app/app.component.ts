import { Component, OnInit, Inject, PLATFORM_ID, Injector, ApplicationRef } from '@angular/core';
import { Router, NavigationEnd, NavigationStart } from '@angular/router';
import { filter } from 'rxjs/operators';
import { DOCUMENT } from '@angular/common';
import { AuthService } from './services/auth.service';
import { NzMessageService } from 'ng-zorro-antd/message';

@Component({
  selector: 'app-root',
  template: `<router-outlet></router-outlet>`,
  styles: [
    `
      :host {
        display: block;
        min-height: 100vh;
        background: #f0f2f5;
      }
    `
  ]
})
export class AppComponent implements OnInit {
  title = '发布管理系统';

  constructor(
    private router: Router,
    private authService: AuthService,
    private message: NzMessageService,
    private injector: Injector,
    private appRef: ApplicationRef,
    @Inject(DOCUMENT) private document: Document,
    @Inject(PLATFORM_ID) private platformId: any
  ) {}

  ngOnInit(): void {
    this.setupRouterHooks();
    this.setupGlobalConfig();
    this.autoLoginCheck();
    console.log(`[App] 系统启动完成 - ${this.title}`);
  }

  private setupRouterHooks(): void {
    this.router.events.pipe(filter(e => e instanceof NavigationStart)).subscribe((e: any) => {
      const token = this.authService.getToken();
      const goingToLogin = e.url === '/login' || e.url.startsWith('/login');
      if (!token && !goingToLogin) {
        // AuthGuard will handle redirect
      }
    });

    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe((e: any) => {
      try {
        if (this.document) {
          const body = this.document.body;
          if (body && body.classList) {
            body.classList.remove('modal-open');
          }
          window.scrollTo?.(0, 0);
        }
      } catch {
      }
    });
  }

  private setupGlobalConfig(): void {
    try {
      const defaultErrorHandler = (msg: string) => {
        if (msg && msg.includes('token') && msg.includes('expire')) {
          this.authService.logout();
        }
      };
      (window as any).__appVersion = '1.0.0';
      (window as any).__defaultErrorHandler = defaultErrorHandler;
    } catch {
    }
  }

  private autoLoginCheck(): void {
    const token = this.authService.getToken();
    const user = this.authService.getCurrentUser();
    if (token && user) {
      console.log(`[Auth] 已登录用户: ${user.name} (${user.role})`);
    } else {
      console.log('[Auth] 当前未登录，将重定向至登录页');
    }
  }
}
