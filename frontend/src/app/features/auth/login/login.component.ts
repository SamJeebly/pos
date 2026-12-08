import { Component } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';

import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { extractApiError } from '../../../core/interceptors/auth.interceptor';
import { strictEmailValidator } from '../../../core/validators/custom-validators';

interface DemoAccount {
  label: string;
  role: string;
  email: string;
  password: string;
  pillClass: string;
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
      pillClass: 'odms-pill-dark',
      icon: 'bi-shield-check',
    },
    {
      label: 'Company Admin',
      role: 'Jeebly Express',
      email: 'admin@jeebly-demo.local',
      password: 'Admin@123',
      pillClass: 'odms-pill-primary',
      icon: 'bi-building-gear',
    },
    {
      label: 'Outlet Manager',
      role: 'Dubai Marina Hub',
      email: 'manager@jeebly-demo.local',
      password: 'Manager@123',
      pillClass: 'odms-pill-info',
      icon: 'bi-shop',
    },
    {
      label: 'Tenant B Admin',
      role: 'FreshMart Retail',
      email: 'admin@freshmart-demo.local',
      password: 'Admin@123',
      pillClass: 'odms-pill-success',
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
      email: ['', [Validators.required, strictEmailValidator(), Validators.maxLength(150)]],
      password: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(64)]],
    });
  }

  fillDemo(account: DemoAccount): void {
    this.errorMessage = '';
    this.form.patchValue({ email: account.email, password: account.password });
    this.form.markAsDirty();
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading = true;
    this.errorMessage = '';
    const email = this.form.value.email.trim();
    const password = this.form.value.password;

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
