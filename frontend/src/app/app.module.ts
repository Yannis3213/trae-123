import { NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { HttpClientModule } from '@angular/common/http';
import { RouterModule, Routes } from '@angular/router';
import { NgZorroAntdModule, NZ_I18N, zh_CN } from 'ng-zorro-antd';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { registerLocaleData } from '@angular/common';
import zh from '@angular/common/locales/zh';

import { AppComponent } from './app.component';
import { MainLayoutComponent } from './layout/main-layout.component';
import { LoginComponent } from './pages/login/login.component';
import { DashboardComponent } from './pages/dashboard/dashboard.component';

import { BatchImportComponent } from './pages/batch/batch-import.component';
import { BatchProcessComponent } from './pages/batch/batch-process.component';
import { AuditListComponent } from './pages/audit/audit-list.component';
import { ExportPageComponent } from './pages/export/export-page.component';

import { ApplicationListComponent } from './pages/application/application-list.component';
import { ApplicationDetailComponent } from './pages/application/application-detail.component';
import { ApplicationCreateComponent } from './pages/application/application-create.component';

import { AuthGuard } from './guards/auth.guard';
import { RoleGuard } from './guards/role.guard';
import { Role } from './models/release-application.model';

registerLocaleData(zh);

const routes: Routes = [
  { path: '', redirectTo: '/dashboard', pathMatch: 'full' },
  { path: 'login', component: LoginComponent },
  {
    path: '',
    component: MainLayoutComponent,
    canActivate: [AuthGuard],
    children: [
      { path: 'dashboard', component: DashboardComponent, pathMatch: 'full' },
      { path: 'applications', component: ApplicationListComponent, pathMatch: 'full' },
      {
        path: 'applications/new',
        component: ApplicationCreateComponent,
        canActivate: [RoleGuard],
        data: { roles: [Role.REGISTRAR, Role.ADMIN] }
      },
      { path: 'applications/:id', component: ApplicationDetailComponent },
      {
        path: 'applications/:id/edit',
        component: ApplicationCreateComponent,
        canActivate: [RoleGuard],
        data: { roles: [Role.REGISTRAR, Role.ADMIN] }
      },
      {
        path: 'applications/:id/correction',
        component: ApplicationCreateComponent,
        canActivate: [RoleGuard],
        data: { roles: [Role.REGISTRAR, Role.PM_ASSISTANT, Role.ADMIN] }
      },
      {
        path: 'batch/import',
        component: BatchImportComponent,
        canActivate: [RoleGuard],
        data: { roles: [Role.REGISTRAR, Role.ADMIN] }
      },
      {
        path: 'batch/process',
        component: BatchProcessComponent,
        canActivate: [RoleGuard],
        data: { roles: [Role.REGISTRAR, Role.AUDITOR, Role.REVIEWER, Role.ADMIN] }
      },
      { path: 'audit', component: AuditListComponent },
      { path: 'export', component: ExportPageComponent }
    ]
  },
  { path: '**', redirectTo: '/dashboard' }
];

@NgModule({
  declarations: [
    AppComponent,
    MainLayoutComponent,
    LoginComponent,
    DashboardComponent,
    BatchImportComponent,
    BatchProcessComponent,
    AuditListComponent,
    ExportPageComponent,
    ApplicationListComponent,
    ApplicationDetailComponent,
    ApplicationCreateComponent
  ],
  imports: [
    BrowserModule,
    BrowserAnimationsModule,
    FormsModule,
    ReactiveFormsModule,
    HttpClientModule,
    RouterModule.forRoot(routes, { useHash: false }),
    NgZorroAntdModule
  ],
  providers: [
    { provide: NZ_I18N, useValue: zh_CN },
    AuthGuard,
    RoleGuard
  ],
  bootstrap: [AppComponent]
})
export class AppModule {}
