import { Routes } from '@angular/router';
import { AuthGuard } from './guards/auth.guard';
import { LayoutComponent } from './components/layout/layout.component';
import { LoginComponent } from './pages/login/login.component';
import { RequisitionListComponent } from './pages/requisition-list/requisition-list.component';
import { RequisitionDetailComponent } from './pages/requisition-detail/requisition-detail.component';

export const routes: Routes = [
  { path: 'login', component: LoginComponent },
  {
    path: '',
    component: LayoutComponent,
    canActivate: [AuthGuard],
    children: [
      { path: '', redirectTo: 'requisitions', pathMatch: 'full' },
      { path: 'requisitions', component: RequisitionListComponent },
      { path: 'requisitions/:id', component: RequisitionDetailComponent }
    ]
  },
  { path: '**', redirectTo: '/requisitions' }
];
