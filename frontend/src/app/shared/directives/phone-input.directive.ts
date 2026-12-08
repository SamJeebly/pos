import { Directive, HostListener, Optional } from '@angular/core';
import { NgControl } from '@angular/forms';

/**
 * Restricts phone inputs to valid phone characters (digits, +, -, spaces, parentheses),
 * preventing users from typing or pasting emails or letters into phone number fields.
 */
@Directive({
  selector: 'input[appPhoneInput]',
})
export class PhoneInputDirective {
  constructor(@Optional() private ngControl: NgControl) {}

  @HostListener('input', ['$event'])
  onInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const cleaned = input.value.replace(/[^0-9+\-\s()]/g, '').slice(0, 20);
    if (cleaned !== input.value) {
      input.value = cleaned;
      this.ngControl?.control?.setValue(cleaned, { emitEvent: true });
    }
  }
}
