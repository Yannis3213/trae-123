import { Routes } from '@angular/router';
import { AuthGuard } from './core/auth.guard';
import { Role } from './core/models';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./pages/login/login.component').then(m => m.LoginComponent)
  },
  {
    path: '',
    canActivate: [AuthGuard],
    children: [
      {
        path: '',
        redirectTo: 'dashboard',
        pathMatch: 'full'
      },
      {
        path: 'dashboard',
        loadComponent: () => import('./pages/dashboard/dashboard.component').then(m => m.DashboardComponent)
      },
      {
        path: 'work-orders',
        children: [
          {
            path: '',
            loadComponent: () => import('./pages/work-order-list/work-order-list.component').then(m => m.WorkOrderListComponent)
          },
          {
            path: 'new',
            loadComponent: () => import('./pages/work-order-form/work-order-form.component').then(m => m.WorkOrderFormComponent),
            canActivate: [AuthGuard],
            data: { roles: [Role.SERVICE_ADVISOR] }
          },
          {
            path: ':id',
            loadComponent: () => import('./pages/work-order-detail/work-order-detail.component').then(m => m.WorkOrderDetailComponent)
          }
        ]
      },
      {
        path: 'appeals',
        loadComponent: () => import('./pages/appeal-list/appeal-list.component').then(m => m.AppealListComponent)
      }
    ]
  }
];
