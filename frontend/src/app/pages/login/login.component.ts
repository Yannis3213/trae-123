import { Component } from "@angular/core";
import { Router } from "@angular/router";
import { ApiService } from "../../services/api.service";
import { AuthService } from "../../services/auth.service";

@Component({
  selector: "app-login",
  templateUrl: "./login.component.html",
})
export class LoginComponent {
  username = "";
  password = "";
  error = "";
  accounts = [
    { username: "sampler1", password: "123456", label: "采样员-张三" },
    { username: "sampler2", password: "123456", label: "采样员-李四" },
    { username: "supervisor1", password: "123456", label: "检测主管-王五" },
    { username: "supervisor2", password: "123456", label: "检测主管-赵六" },
    { username: "pm1", password: "123456", label: "项目负责人-陈七" },
    { username: "pm2", password: "123456", label: "项目负责人-孙八" },
  ];

  constructor(private api: ApiService, private auth: AuthService, private router: Router) {}

  onLogin(): void {
    this.error = "";
    this.api.login(this.username, this.password).subscribe({
      next: (user) => {
        this.auth.setUser(user);
        this.router.navigate(["/registration"]);
      },
      error: () => {
        this.error = "用户名或密码错误";
      },
    });
  }

  quickLogin(u: string, p: string): void {
    this.username = u;
    this.password = p;
    this.onLogin();
  }
}
