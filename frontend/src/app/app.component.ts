import { Component, OnInit } from "@angular/core";
import { Router } from "@angular/router";
import { AuthService } from "./services/auth.service";

@Component({
  selector: "app-root",
  templateUrl: "./app.component.html",
})
export class AppComponent implements OnInit {
  constructor(public auth: AuthService, private router: Router) {}

  ngOnInit(): void {
    if (!this.auth.isLoggedIn) {
      this.router.navigate(["/login"]);
    }
  }

  logout(): void {
    this.auth.logout();
    this.router.navigate(["/login"]);
  }

  isActive(path: string): boolean {
    return this.router.url === path;
  }
}
