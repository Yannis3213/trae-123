import { Injectable } from '@angular/core';
import {
  CanActivate,
  ActivatedRouteSnapshot,
  RouterStateSnapshot,
  Router,
  UrlTree
} from '@angular/router';
import { Observable } from 'rxjs';
import { NzMessageService } from 'ng-zorro-antd/message';
import { AuthService } from '../services/auth.service';
import { Role } from '../models/release-application.model';

@Injectable({
  providedIn: 'root'
})
export class RoleGuard implements CanActivate {
  constructor(
    private router: Router,
    private message: NzMessageService,
    private authService: AuthService
  ) {}

  canActivate(
    route: ActivatedRouteSnapshot,
    state: RouterStateSnapshot
  ): Observable<boolean | UrlTree> | Promise<boolean | UrlTree> | boolean | UrlTree {
    const requiredRoles: Role[] = route.data?.roles || [];
    if (requiredRoles.length === 0) {
      return true;
    }
    if (this.authService.hasRole(requiredRoles)) {
      return true;
    }
    this.message.warning('您没有访问该页面的权限');
    return this.router.createUrlTree(['/dashboard']);
  }
}
