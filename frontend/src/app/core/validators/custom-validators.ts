import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

const STRICT_EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const PHONE_CHARS_REGEX = /^[+]?[\d\s\-()]+$/;
const CODE_REGEX = /^[A-Za-z0-9_-]+$/;
const VEHICLE_NUMBER_REGEX = /^[A-Za-z0-9\s-]+$/;

/**
 * Rejects whitespace-only strings on required or non-empty text controls.
 */
export function noWhitespaceValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const val = control.value;
    if (typeof val === 'string' && val.length > 0 && val.trim().length === 0) {
      return { whitespace: true };
    }
    return null;
  };
}

/**
 * Strict email validation requiring valid local-part, domain, and TLD (e.g. user@company.com).
 * Empty values pass so it can be combined optionally with Validators.required.
 */
export function strictEmailValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const raw = control.value;
    if (raw === null || raw === undefined || String(raw).trim() === '') {
      return null;
    }
    const email = String(raw).trim();
    if (!STRICT_EMAIL_REGEX.test(email) || email.includes('..')) {
      return { strictEmail: true };
    }
    return null;
  };
}

/**
 * Strict phone number validator: allows digits, +, -, spaces, parentheses only,
 * and requires between 7 and 15 numeric digits. Blocks emails and alphabetic text.
 */
export function phoneNumberValidator(minDigits = 7, maxDigits = 15): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const raw = control.value;
    if (raw === null || raw === undefined || String(raw).trim() === '') {
      return null;
    }
    const value = String(raw).trim();
    if (!PHONE_CHARS_REGEX.test(value)) {
      return { invalidPhoneChars: true };
    }
    const digits = value.replace(/\D/g, '');
    if (digits.length < minDigits || digits.length > maxDigits) {
      return { invalidPhoneLength: { min: minDigits, max: maxDigits, actual: digits.length } };
    }
    return null;
  };
}

/**
 * Validates alphanumeric codes (letters, digits, underscore, hyphen).
 */
export function codeValidator(minLen = 2, maxLen = 30): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const raw = control.value;
    if (raw === null || raw === undefined || String(raw).trim() === '') {
      return null;
    }
    const value = String(raw).trim();
    if (value.length < minLen) {
      return { minlength: { requiredLength: minLen, actualLength: value.length } };
    }
    if (value.length > maxLen) {
      return { maxlength: { requiredLength: maxLen, actualLength: value.length } };
    }
    if (!CODE_REGEX.test(value)) {
      return { invalidCode: true };
    }
    return null;
  };
}

/**
 * Validates vehicle registration number (letters, digits, hyphens, spaces).
 */
export function vehicleNumberValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const raw = control.value;
    if (raw === null || raw === undefined || String(raw).trim() === '') {
      return null;
    }
    const value = String(raw).trim();
    if (value.length < 3) {
      return { minlength: { requiredLength: 3, actualLength: value.length } };
    }
    if (value.length > 25) {
      return { maxlength: { requiredLength: 25, actualLength: value.length } };
    }
    if (!VEHICLE_NUMBER_REGEX.test(value)) {
      return { invalidVehicleNumber: true };
    }
    return null;
  };
}

/**
 * Cross-field validator ensuring two password controls match.
 */
export function matchFieldsValidator(sourceKey: string, confirmKey: string): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    const source = group.get(sourceKey)?.value;
    const confirm = group.get(confirmKey)?.value;
    if (source && confirm && source !== confirm) {
      return { passwordMismatch: true };
    }
    return null;
  };
}

/**
 * Cross-field validator ensuring a new password differs from current password.
 */
export function differentFieldsValidator(firstKey: string, secondKey: string): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    const first = group.get(firstKey)?.value;
    const second = group.get(secondKey)?.value;
    if (first && second && first === second) {
      return { samePassword: true };
    }
    return null;
  };
}

/**
 * Custom validator: ensures at least `min` items are selected in an array-valued control.
 */
export function minArrayLengthValidator(min: number): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const val = control.value;
    if (!Array.isArray(val) || val.length < min) {
      return { minArrayLength: { required: min, actual: Array.isArray(val) ? val.length : 0 } };
    }
    return null;
  };
}

/**
 * Custom cross-field validator for Riders:
 * When category === 'OUTLET_LINKED', outlet_ids must contain at least 1 outlet.
 */
export function riderOutletConditionalValidator(): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    const category = group.get('category')?.value;
    const outletIds = group.get('outlet_ids')?.value;
    if (category === 'OUTLET_LINKED') {
      if (!Array.isArray(outletIds) || outletIds.length === 0) {
        return { outletRequiredForLinkedRider: true };
      }
    }
    return null;
  };
}

/**
 * Custom validator: prevents assigning the edited user as their own reporting manager.
 */
export function notSelfManagerValidator(editingUserId: () => number | null): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const currentId = editingUserId();
    if (!currentId || !control.value) {
      return null;
    }
    if (Number(control.value) === Number(currentId)) {
      return { selfManagerForbidden: true };
    }
    return null;
  };
}

/**
 * Standardized human-readable error message resolver for any Reactive FormControl.
 */
export function getControlErrorMessage(
  control: AbstractControl | null | undefined,
  label = 'This field'
): string {
  if (!control || !control.errors) {
    return '';
  }
  const err = control.errors;
  if (err['required']) {
    return `${label} is required.`;
  }
  if (err['whitespace']) {
    return `${label} cannot be blank spaces.`;
  }
  if (err['strictEmail'] || err['email']) {
    return 'Enter a valid email address (e.g. name@company.com).';
  }
  if (err['invalidPhoneChars']) {
    return 'Phone can only contain digits, +, -, spaces, or parentheses.';
  }
  if (err['invalidPhoneLength']) {
    return `Phone must contain ${err['invalidPhoneLength'].min}–${err['invalidPhoneLength'].max} digits.`;
  }
  if (err['invalidCode']) {
    return `${label} can only contain letters, numbers, hyphens, or underscores.`;
  }
  if (err['invalidVehicleNumber']) {
    return 'Enter a valid vehicle number (letters, numbers, hyphens).';
  }
  if (err['minlength']) {
    return `${label} must be at least ${err['minlength'].requiredLength} characters.`;
  }
  if (err['maxlength']) {
    return `${label} cannot exceed ${err['maxlength'].requiredLength} characters.`;
  }
  if (err['selfManagerForbidden']) {
    return 'A user cannot be assigned as their own reporting manager.';
  }
  if (err['minArrayLength']) {
    return `Select at least ${err['minArrayLength'].required} option(s).`;
  }
  return `Invalid ${label.toLowerCase()}.`;
}
