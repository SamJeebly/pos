import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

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
 * When category === 'OPEN', outlets are not required.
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
