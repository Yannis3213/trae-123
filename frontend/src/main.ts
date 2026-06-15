import { bootstrapApplication } from '@angular/platform-browser';
import { AppComponent } from './app/app.component';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { importProvidersFrom, APP_INITIALIZER } from '@angular/core';
import { CommonModule } from '@angular/common';
import { routes } from './app/app.routes';
import { ApiService } from './app/services/api.service';
import { AuthState } from './app/services/auth.state';

bootstrapApplication(AppComponent, {
  providers: [
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(),
    ApiService,
    AuthState,
    importProvidersFrom(CommonModule),
    {
      provide: APP_INITIALIZER,
      multi: true,
      deps: [AuthState, ApiService],
      useFactory: (auth: AuthState, api: ApiService) => async () => {
        const pending = localStorage.getItem('pending_role');
        if (pending) {
          localStorage.removeItem('pending_role');
          try {
            const res: any = await new Promise(res => api.loginRole(pending).subscribe(res));
            if (res.success) auth.set(res.data);
          } catch (e) { /* ignore */ }
        }
      }
    }
  ]
}).catch(err => console.error(err));
