import { NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { RouterModule, Routes } from '@angular/router';
import { HTTP_INTERCEPTORS, HttpClientModule } from '@angular/common/http';
import { FormsModule } from '@angular/forms';

import { AppComponent } from './app.component';
import { LoginComponent } from './components/login/login.component';
import { LayoutComponent } from './components/layout/layout.component';
import { DeliveryListComponent } from './components/delivery-list/delivery-list.component';
import { DeliveryDetailComponent } from './components/delivery-detail/delivery-detail.component';
import { BatchImportComponent } from './components/batch-import/batch-import.component';
import { ImportRecordsComponent } from './components/import-records/import-records.component';

import { AuthGuard } from './guards/auth.guard';
import { AuthInterceptor } from './interceptors/auth.interceptor';

const routes: Routes = [
  { path: 'login', component: LoginComponent },
  {
    path: '',
    component: LayoutComponent,
    canActivate: [AuthGuard],
    children: [
      { path: '', component: DeliveryListComponent, pathMatch: 'full' },
      { path: 'delivery/:id', component: DeliveryDetailComponent },
      { path: 'import', component: BatchImportComponent },
      { path: 'import-records', component: ImportRecordsComponent },
      { path: 'import-records/:id', component: ImportRecordsComponent }
    ]
  },
  { path: '**', redirectTo: '' }
];

@NgModule({
  declarations: [
    AppComponent,
    LoginComponent,
    LayoutComponent,
    DeliveryListComponent,
    DeliveryDetailComponent,
    BatchImportComponent,
    ImportRecordsComponent
  ],
  imports: [
    BrowserModule,
    HttpClientModule,
    FormsModule,
    RouterModule.forRoot(routes, { useHash: false })
  ],
  providers: [
    {
      provide: HTTP_INTERCEPTORS,
      useClass: AuthInterceptor,
      multi: true
    }
  ],
  bootstrap: [AppComponent]
})
export class AppModule {}
