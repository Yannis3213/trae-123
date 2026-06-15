import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from './services/auth.service';

@Component({
  selector: 'app-root',
  template: `
    <div class="app-container">
      <router-outlet></router-outlet>
    </div>
  `,
  styles: [`
    .app-container {
      min-height: 100vh;
      background-color: #f0f2f5;
    }
    :host {
      display: block;
    }
  `]
})
export class AppComponent {
  title = '体育场馆-批量导入后校验器材借用单系统';

  constructor(
    public authService: AuthService,
    private router: Router
  ) {}
}
