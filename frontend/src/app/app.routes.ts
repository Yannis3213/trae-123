import { Routes } from '@angular/router';
import { LoginComponent } from './pages/login/login.component';
import { DashboardComponent } from './pages/dashboard/dashboard.component';
import { RegistrationListComponent } from './pages/registration/registration-list.component';
import { VerificationListComponent } from './pages/verification/verification-list.component';
import { ArchiveListComponent } from './pages/archive/archive-list.component';
import { VisitDetailComponent } from './pages/detail/visit-detail.component';
import { LedgerComponent } from './pages/ledger/ledger.component';
import { AuthGuard } from './services/auth.guard';
import { Role } from './models/types';
import { ForbiddenComponent } from './pages/forbidden/forbidden.component';

export const routes: Routes = [
  { path: 'login', component: LoginComponent },
  { path: 'forbidden', component: ForbiddenComponent },
  {
    path: '',
    component: DashboardComponent,
    canActivate: [AuthGuard],
    children: [
      {
        path: 'registration',
        component: RegistrationListComponent,
        canActivate: [AuthGuard],
        data: { roles: ['dispatcher' as Role, 'station_chief' as Role] },
      },
      {
        path: 'verification',
        component: VerificationListComponent,
        canActivate: [AuthGuard],
        data: { roles: ['police_officer' as Role, 'station_chief' as Role] },
      },
      {
        path: 'archive',
        component: ArchiveListComponent,
        canActivate: [AuthGuard],
        data: { roles: ['station_chief' as Role] },
      },
      {
        path: 'detail/:id',
        component: VisitDetailComponent,
        canActivate: [AuthGuard],
      },
      {
        path: 'ledger',
        component: LedgerComponent,
        canActivate: [AuthGuard],
        data: { roles: ['station_chief' as Role] },
      },
      { path: '', redirectTo: 'registration', pathMatch: 'full' },
    ],
  },
  { path: '**', redirectTo: '' },
];
