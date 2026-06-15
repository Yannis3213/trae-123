import { Routes } from '@angular/router';
import { AuthGuard } from './guards/auth.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  { path: 'login', loadComponent: () => import('./pages/login/login.component').then(m => m.LoginComponent) },
  { path: 'dashboard', loadComponent: () => import('./pages/dashboard/dashboard.component').then(m => m.DashboardComponent), canActivate: [AuthGuard] },
  { path: 'requests', loadComponent: () => import('./pages/requests/requests.component').then(m => m.RequestsComponent), canActivate: [AuthGuard] },
  { path: 'requests/:id', loadComponent: () => import('./pages/request-detail/request-detail.component').then(m => m.RequestDetailComponent), canActivate: [AuthGuard] },
  { path: 'supplies', loadComponent: () => import('./pages/office-supplies/office-supplies.component').then(m => m.OfficeSuppliesComponent), canActivate: [AuthGuard] },
  { path: 'warning', loadComponent: () => import('./pages/warning/warning.component').then(m => m.WarningComponent), canActivate: [AuthGuard] },
  { path: '**', redirectTo: 'dashboard' }
];
