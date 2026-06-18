import { Injectable, inject } from '@angular/core';
import { CanActivate, ActivatedRouteSnapshot, RouterStateSnapshot, UrlTree, Router } from '@angular/router';
import { Observable } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';

@Injectable({ providedIn: 'root' })
export class AuthGuard implements CanActivate {
  private auth = inject(AuthService);
  private router = inject(Router);
  private toast = inject(ToastService);

  canActivate(route: ActivatedRouteSnapshot, state: RouterStateSnapshot): boolean {
    if (!this.auth.isLoggedIn()) {
      this.toast.warning('请先登录');
      this.router.navigate(['/login'], { queryParams: { redirect: state.url } });
      return false;
    }
    const requiredRoles = route.data['roles'] as string[] | undefined;
    if (requiredRoles && requiredRoles.length > 0) {
      if (!this.auth.hasRole(...requiredRoles)) {
        this.toast.error('您没有访问该页面的权限');
        this.router.navigate(['/orders']);
        return false;
      }
    }
    return true;
  }
}
