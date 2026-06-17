import { Routes } from '@angular/router';
import { LoginComponent } from './pages/login/login.component';
import { LayoutComponent } from './pages/layout/layout.component';
import { FormListComponent } from './pages/form-list/form-list.component';
import { FormDetailComponent } from './pages/form-detail/form-detail.component';
import { BatchResultComponent } from './pages/batch-result/batch-result.component';
import { AuthGuard } from './guards/auth.guard';

export const routes: Routes = [
  { path: 'login', component: LoginComponent },
  {
    path: '',
    component: LayoutComponent,
    canActivate: [AuthGuard],
    children: [
      { path: '', redirectTo: 'forms', pathMatch: 'full' },
      { path: 'forms', component: FormListComponent },
      { path: 'forms/:id', component: FormDetailComponent },
      { path: 'batch/:batchId', component: BatchResultComponent },
    ],
  },
  { path: '**', redirectTo: 'login' },
];
