import { Injectable } from "@angular/core";

@Injectable({ providedIn: "root" })
export class AuthService {
  private _user: any = null;

  get user(): any {
    if (!this._user) {
      const saved = localStorage.getItem("rectify_user");
      if (saved) {
        this._user = JSON.parse(saved);
      }
    }
    return this._user;
  }

  setUser(user: any): void {
    this._user = user;
    localStorage.setItem("rectify_user", JSON.stringify(user));
  }

  logout(): void {
    this._user = null;
    localStorage.removeItem("rectify_user");
  }

  get isLoggedIn(): boolean {
    return !!this.user;
  }

  get role(): string {
    return this.user?.role || "";
  }

  get roleLabel(): string {
    return this.user?.role_label || "";
  }

  get displayName(): string {
    return this.user?.display_name || "";
  }

  get userId(): number {
    return this.user?.id || 0;
  }

  canEditOrder(): boolean {
    return this.role === "sampler";
  }

  canVerifyProcess(): boolean {
    return this.role === "supervisor";
  }

  canArchive(): boolean {
    return this.role === "pm";
  }
}
