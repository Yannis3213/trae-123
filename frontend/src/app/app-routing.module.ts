import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { AuthGuard, RoleGuard } from './guards/auth.guard';

import { LoginComponent } from './components/login/login.component';
import { LayoutComponent } from './components/layout/layout.component';
import { OrderListComponent } from './components/order-list/order-list.component';
import { OrderDetailComponent } from './components/order-detail/order-detail.component';
import { OrderCreateComponent } from './components/order-create/order-create.component';
import { ImportComponent } from './components/import/import.component';
import { ImportBatchesComponent } from './components/import/batches.component';
import { AuditLogsComponent } from './components/audit/logs.component';
import { ExceptionLogsComponent } from './components/audit/exceptions.component';

const routes: Routes = [
  { path: 'login', component: LoginComponent },
  {
    path: '',
    component: LayoutComponent,
    canActivate: [AuthGuard],
    children: [
      { path: '', redirectTo: 'orders', pathMatch: 'full' },
      {
        path: 'orders/registration',
        component: OrderListComponent,
        data: { moduleType: 'registration' }
      },
      {
        path: 'orders/verification',
        component: OrderListComponent,
        data: { moduleType: 'verification' }
      },
      {
        path: 'orders/review',
        component: OrderListComponent,
        data: { moduleType: 'review' }
      },
      {
        path: 'orders/my',
        component: OrderListComponent,
        data: { moduleType: 'my' }
      },
      { path: 'orders', component: OrderListComponent, data: { moduleType: 'all' } },
      { path: 'orders/create', component: OrderCreateComponent },
      { path: 'orders/:id', component: OrderDetailComponent },
      { path: 'orders/:id/edit', component: OrderDetailComponent },
      { 
        path: 'import', 
        component: ImportComponent,
        canActivate: [RoleGuard],
        data: { roles: ['registrar'] }
      },
      { path: 'import/batches', component: ImportBatchesComponent },
      { path: 'audit/logs', component: AuditLogsComponent },
      { path: 'audit/exceptions', component: ExceptionLogsComponent },
      { path: 'forbidden', loadComponent: () => import('./components/forbidden/forbidden.component').then(m => m.ForbiddenComponent) }
    ]
  },
  { path: '**', redirectTo: 'orders' }
];

@NgModule({
  imports: [RouterModule.forRoot(routes, { useHash: true })],
  exports: [RouterModule]
})
export class AppRoutingModule {}
