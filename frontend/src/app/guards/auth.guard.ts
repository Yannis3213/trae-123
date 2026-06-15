import { Injectable } from '@angular/core';
import { CanActivate, Router, ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { AuthState } from '../services/auth.state';

@Injectable({ providedIn: 'root' })
export class AuthGuard implements CanActivate {
  constructor(private auth: AuthState, private router: Router) {}

  canActivate(route: ActivatedRouteSnapshot, state: RouterStateSnapshot) {
    const user = this.auth.get();
    if (!user) {
      this.router.navigate(['/login'], { queryParams: { redirect: state.url } });
      return false;
    }
    const roles = route.data['roles'] as string[];
    if (roles && roles.length && !this.auth.isRole(roles)) {
      this.router.navigate(['/dashboard']);
      return false;
    }
    return true;
  }
}
