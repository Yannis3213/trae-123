import { NgModule } from "@angular/core";
import { BrowserModule } from "@angular/platform-browser";
import { RouterModule, Routes } from "@angular/router";
import { FormsModule, ReactiveFormsModule } from "@angular/forms";
import { HttpClientModule } from "@angular/common/http";
import { AppComponent } from "./app.component";
import { LoginComponent } from "./pages/login/login.component";
import { RegistrationComponent } from "./pages/registration/registration.component";
import { VerificationComponent } from "./pages/verification/verification.component";
import { ArchiveComponent } from "./pages/archive/archive.component";
import { LedgerComponent } from "./pages/ledger/ledger.component";
import { OrderDetailComponent } from "./pages/order-detail/order-detail.component";
import { BatchImportComponent } from "./pages/batch-import/batch-import.component";

const routes: Routes = [
  { path: "", redirectTo: "/login", pathMatch: "full" },
  { path: "login", component: LoginComponent },
  { path: "registration", component: RegistrationComponent },
  { path: "verification", component: VerificationComponent },
  { path: "archive", component: ArchiveComponent },
  { path: "ledger", component: LedgerComponent },
  { path: "order/:id", component: OrderDetailComponent },
  { path: "batch-import", component: BatchImportComponent },
];

@NgModule({
  declarations: [
    AppComponent,
    LoginComponent,
    RegistrationComponent,
    VerificationComponent,
    ArchiveComponent,
    LedgerComponent,
    OrderDetailComponent,
    BatchImportComponent,
  ],
  imports: [
    BrowserModule,
    HttpClientModule,
    FormsModule,
    ReactiveFormsModule,
    RouterModule.forRoot(routes),
  ],
  providers: [],
  bootstrap: [AppComponent],
})
export class AppModule {}
