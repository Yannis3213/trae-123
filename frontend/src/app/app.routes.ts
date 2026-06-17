import { Routes } from '@angular/router';
import { LoginComponent } from './components/login/login.component';
import { ApplicationListComponent } from './components/application-list/application-list.component';
import { ApplicationDetailComponent } from './components/application-detail/application-detail.component';
import { MonthlyQueueComponent } from './components/monthly-queue/monthly-queue.component';
import { AuthGuard } from './guards/auth.guard';

export const routes: Routes = [
  { path: 'login', component: LoginComponent },
  { 
    path: 'applications', 
    component: ApplicationListComponent, 
    canActivate: [AuthGuard] 
  },
  { 
    path: 'applications/:id', 
    component: ApplicationDetailComponent, 
    canActivate: [AuthGuard] 
  },
  { 
    path: 'monthly-queue', 
    component: MonthlyQueueComponent, 
    canActivate: [AuthGuard] 
  },
  { path: '', redirectTo: '/applications', pathMatch: 'full' },
  { path: '**', redirectTo: '/applications' }
];
