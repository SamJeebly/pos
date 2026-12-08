import { Component } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';

import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { extractApiError } from '../../../core/interceptors/auth.interceptor';

interface DemoAccount {
  label: string;
  role: string;
  email: string;
  password: string;
  badgeClass: string;
  icon: string;
}

@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
})
export class LoginComponent {
  form: FormGroup;
  loading = false;
  errorMessage = '';
  showPassword = false;

  demoAccounts: DemoAccount[] = [
    {
      label: 'Super Admin',
      role: 'Global Access',
      email: 'superadmin@odms.local',
      password: 'Admin@123',
      badgeClass: 'text-bg-dark',
      icon: 'bi-shield-check',
    },
    {
      label: 'Company Admin',
      role: 'Jeebly Express',
      email: 'admin@jeebly-demo.local',
      password: 'Admin@123',
      badgeClass: 'text-bg-primary',
      icon: 'bi-building-gear',
    },
    {
      label: 'Outlet Manager',
      role: 'Dubai Marina Hub Only',
      email: 'manager@jeebly-demo.local',
      password: 'Manager@123',
      badgeClass: 'text-bg-info',
      icon: 'bi-shop',
    },
    {
      label: 'Tenant B Admin',
      role: 'FreshMart Retail',
      email: 'admin@freshmart-demo.local',
      password: 'Admin@123',
      badgeClass: 'text-bg-success',
      icon: 'bi-diagram-3',
    },
  ];

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router,
    private toast: ToastService
  ) {
    this.form = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(6)]],
    });
  }

  fillDemo(account: DemoAccount): void {
    this.errorMessage = '';
    this.form.patchValue({ email: account.email, password: account.password });
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading = true;
    this.errorMessage = '';
    const { email, password } = this.form.value;

    this.authService
      .login(email, password)
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (user) => {
          this.toast.success(`Welcome back, ${user.name}!`, 'Signed In');
          this.router.navigate([user.is_super_admin ? '/companies' : '/dashboard']);
        },
        error: (err) => {
          this.errorMessage = extractApiError(err, 'Invalid credentials.');
        },
      });
  }
}
