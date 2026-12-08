import { Component } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';

import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { extractApiError } from '../../../core/interceptors/auth.interceptor';
import {
  codeValidator,
  matchFieldsValidator,
  noWhitespaceValidator,
  phoneNumberValidator,
  strictEmailValidator,
} from '../../../core/validators/custom-validators';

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
        company_name: ['', [Validators.required, noWhitespaceValidator(), Validators.minLength(2), Validators.maxLength(150)]],
        company_code: ['', [codeValidator(2, 30)]],
        name: ['', [Validators.required, noWhitespaceValidator(), Validators.minLength(2), Validators.maxLength(150)]],
        email: ['', [Validators.required, strictEmailValidator(), Validators.maxLength(150)]],
        phone: ['', [phoneNumberValidator()]],
        password: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(64)]],
        confirm_password: ['', [Validators.required, Validators.maxLength(64)]],
      },
      { validators: [matchFieldsValidator('password', 'confirm_password')] }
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
        company_name: v.company_name.trim(),
        company_code: v.company_code?.trim() || undefined,
        name: v.name.trim(),
        email: v.email.trim(),
        phone: v.phone?.trim() || undefined,
        password: v.password,
      })
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (user) => {
          this.toast.success(`Workspace "${user.company_name}" created!`, 'Registered');
          this.router.navigate(['/dashboard']);
        },
        error: (err) => {
          this.errorMessage = extractApiError(err, 'Registration failed. Please check your details.');
        },
      });
  }
}
