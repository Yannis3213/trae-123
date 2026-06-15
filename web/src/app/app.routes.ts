import { Routes } from '@angular/router';
import { LoginComponent } from './components/login/login.component';
import { LayoutComponent } from './components/layout/layout.component';
import { RegistrationComponent } from './components/registration/registration.component';
import { VerificationComponent } from './components/verification/verification.component';
import { ArchiveComponent } from './components/archive/archive.component';
import { DueWarningsComponent } from './components/due-warnings/due-warnings.component';

export const routes: Routes = [
  { path: '', redirectTo: 'login', pathMatch: 'full' },
  { path: 'login', component: LoginComponent },
  {
    path: '',
    component: LayoutComponent,
    children: [
      { path: 'registration', component: RegistrationComponent },
      { path: 'verification', component: VerificationComponent },
      { path: 'archive', component: ArchiveComponent },
      { path: 'due-warnings', component: DueWarningsComponent },
    ]
  }
];
