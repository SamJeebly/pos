import { Component, Input } from '@angular/core';
import { AbstractControl } from '@angular/forms';

import { getControlErrorMessage } from '../../../core/validators/custom-validators';

@Component({
  selector: 'app-field-error',
  template: `
    <div class="odms-field-error" *ngIf="showError">
      <i class="bi bi-exclamation-circle-fill"></i>
      <span>{{ message }}</span>
    </div>
  `,
})
export class FieldErrorComponent {
  @Input() control: AbstractControl | null | undefined;
  @Input() label = 'This field';
  @Input() customError = '';

  get showError(): boolean {
    if (this.customError) {
      return true;
    }
    return !!this.control && this.control.invalid && (this.control.touched || this.control.dirty);
  }

  get message(): string {
    if (this.customError) {
      return this.customError;
    }
    return getControlErrorMessage(this.control, this.label);
  }
}
