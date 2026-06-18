import { HttpInterceptorFn, HttpRequest, HttpHandlerFn, HttpEvent } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, Observable, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';

export const authInterceptor: HttpInterceptorFn = (
  req: HttpRequest<any>,
  next: HttpHandlerFn
): Observable<HttpEvent<any>> => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const toast = inject(ToastService);
  const token = auth.token();
  let cloned = req;
  if (token && req.url.startsWith('/api/')) {
    cloned = req.clone({
      setHeaders: { Authorization: `Bearer ${token}` }
    });
  }
  return next(cloned).pipe(
    catchError(err => {
      const status = err.status;
      const body = err.error || {};
      const msg = body.error || body.message || `请求失败 (${status})`;
      if (status === 401) {
        toast.error('登录已失效，请重新登录');
        auth.logout();
      } else if (status === 403) {
        toast.error(msg || '权限不足');
      } else if (status >= 400) {
        toast.error(msg);
      }
      return throwError(() => err);
    })
  );
};
