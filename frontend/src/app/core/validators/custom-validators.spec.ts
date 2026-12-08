import { FormControl, FormGroup } from '@angular/forms';
import {
  codeValidator,
  minArrayLengthValidator,
  noWhitespaceValidator,
  notSelfManagerValidator,
  phoneNumberValidator,
  riderOutletConditionalValidator,
  strictEmailValidator,
} from './custom-validators';

describe('Custom Validators', () => {
  it('enforces minimum selected array items', () => {
    const ctrl = new FormControl<string[]>([], [minArrayLengthValidator(1)]);
    expect(ctrl.invalid).toBeTrue();
    ctrl.setValue(['role.view']);
    expect(ctrl.valid).toBeTrue();
  });

  it('requires at least one outlet for OUTLET_LINKED riders but not OPEN riders', () => {
    const group = new FormGroup(
      {
        category: new FormControl('OPEN'),
        outlet_ids: new FormControl<number[]>([]),
      },
      { validators: [riderOutletConditionalValidator()] }
    );
    expect(group.valid).toBeTrue();

    group.get('category')?.setValue('OUTLET_LINKED');
    expect(group.invalid).toBeTrue();
    expect(group.errors?.['outletRequiredForLinkedRider']).toBeTrue();

    group.get('outlet_ids')?.setValue([1]);
    expect(group.valid).toBeTrue();
  });

  it('rejects self-manager assignment', () => {
    const ctrl = new FormControl<number | null>(5, [notSelfManagerValidator(() => 5)]);
    expect(ctrl.invalid).toBeTrue();
    expect(ctrl.errors?.['selfManagerForbidden']).toBeTrue();

    ctrl.setValue(2);
    expect(ctrl.valid).toBeTrue();
  });

  it('enforces strict email format', () => {
    const ctrl = new FormControl('', [strictEmailValidator()]);
    expect(ctrl.valid).toBeTrue();

    ctrl.setValue('not-an-email');
    expect(ctrl.invalid).toBeTrue();

    ctrl.setValue('user@nodomain');
    expect(ctrl.invalid).toBeTrue();

    ctrl.setValue('user@company.com');
    expect(ctrl.valid).toBeTrue();
  });

  it('rejects emails/letters and invalid digit counts in phone numbers', () => {
    const ctrl = new FormControl('', [phoneNumberValidator()]);
    expect(ctrl.valid).toBeTrue();

    ctrl.setValue('admin@test.com');
    expect(ctrl.invalid).toBeTrue();

    ctrl.setValue('12345');
    expect(ctrl.invalid).toBeTrue();

    ctrl.setValue('+971 50 123 4567');
    expect(ctrl.valid).toBeTrue();
  });

  it('rejects whitespace-only strings and validates codes', () => {
    const textCtrl = new FormControl('   ', [noWhitespaceValidator()]);
    expect(textCtrl.invalid).toBeTrue();

    const codeCtrl = new FormControl('bad code!', [codeValidator()]);
    expect(codeCtrl.invalid).toBeTrue();
    codeCtrl.setValue('DXB_01');
    expect(codeCtrl.valid).toBeTrue();
  });
});
