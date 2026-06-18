import { Routes } from '@angular/router';
import { AuthGuard } from './guards/auth.guard';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'orders'
  },
  {
    path: 'login',
    loadComponent: () => import('./components/login/login.component').then(m => m.LoginComponent)
  },
  {
    path: 'orders',
    canActivate: [AuthGuard],
    loadComponent: () => import('./components/list/list.component').then(m => m.ListComponent)
  },
  {
    path: 'orders/:id',
    canActivate: [AuthGuard],
    loadComponent: () => import('./components/detail/detail.component').then(m => m.DetailComponent)
  },
  {
    path: 'batch',
    canActivate: [AuthGuard],
    data: { roles: ['director', 'manager'] },
    loadComponent: () => import('./components/batch/batch.component').then(m => m.BatchComponent)
  },
  { path: '**', redirectTo: 'orders' }
];
