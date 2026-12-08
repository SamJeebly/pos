import { Component } from '@angular/core';
import { AbstractControl, FormBuilder, FormGroup, ValidationErrors, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';

import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { extractApiError } from '../../../core/interceptors/auth.interceptor';

function passwordMatchValidator(group: AbstractControl): ValidationErrors | null {
  const pwd = group.get('password')?.value;
  const confirm = group.get('confirm_password')?.value;
  if (pwd && confirm && pwd !== confirm) {
    return { passwordMismatch: true };
  }
  return null;
}

@Component({
  selector: 'app-register',
  templateUrl: './register.component.html',
})
export class RegisterComponent {
  form: FormGroup;
  loading = false;
  errorMessage = '';
  showPassword = false;
  showConfirmPassword = false;

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router,
    private toast: ToastService
  ) {
    this.form = this.fb.group(
      {
        company_name: ['', [Validators.required, Validators.maxLength(150)]],
        company_code: ['', [Validators.maxLength(50)]],
        name: ['', [Validators.required, Validators.maxLength(150)]],
        email: ['', [Validators.required, Validators.email]],
        phone: [''],
        password: ['', [Validators.required, Validators.minLength(6)]],
        confirm_password: ['', [Validators.required]],
      },
      { validators: [passwordMatchValidator] }
    );
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.loading = true;
    this.errorMessage = '';
    const v = this.form.value;

    this.authService
      .register({
        company_name: v.company_name,
        company_code: v.company_code || undefined,
        name: v.name,
        email: v.email,
        phone: v.phone || undefined,
        password: v.password,
      })
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (user) => {
          this.toast.success(`Workspace "${user.company_name}" created! Welcome, ${user.name}.`, 'Registered');
          this.router.navigate(['/dashboard']);
        },
        error: (err) => {
          this.errorMessage = extractApiError(err, 'Registration failed. Please check your details.');
        },
      });
  }
}
