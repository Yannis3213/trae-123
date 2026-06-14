import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { AuthService, DEMO_ACCOUNTS } from '../../services/auth.service';
import { RoleDisplayNames } from '../../models/release-application.model';

@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.css']
})
export class LoginComponent implements OnInit {
  loginForm!: FormGroup;
  loading = false;
  roleDisplayNames = RoleDisplayNames;
  demoAccounts = DEMO_ACCOUNTS;

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.loginForm = this.fb.group({
      username: ['', [Validators.required]],
      password: ['', [Validators.required, Validators.minLength(6)]]
    });
  }

  get username() { return this.loginForm.get('username'); }
  get password() { return this.loginForm.get('password'); }

  async submit(): Promise<void> {
    if (this.loginForm.invalid) {
      Object.values(this.loginForm.controls).forEach(c => c.markAsDirty());
      Object.values(this.loginForm.controls).forEach(c => c.updateValueAndValidity());
      return;
    }
    this.loading = true;
    try {
      await this.authService.login(this.username?.value, this.password?.value);
      const returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/dashboard';
      this.router.navigateByUrl(returnUrl);
    } catch {
    } finally {
      this.loading = false;
    }
  }

  quickLogin(username: string, password: string): void {
    this.loginForm.patchValue({ username, password });
    this.submit();
  }
}
