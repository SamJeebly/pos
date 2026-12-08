import { FormControl, FormGroup } from '@angular/forms';
import {
  minArrayLengthValidator,
  notSelfManagerValidator,
  riderOutletConditionalValidator,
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
});
