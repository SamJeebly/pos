import { Component, EventEmitter, Input, Output } from '@angular/core';
import { Outlet } from '../../../core/models/odms.models';

@Component({
  selector: 'app-outlet-selector',
  template: `
    <div class="border rounded-3 p-2 bg-white" style="max-height: 210px; overflow-y: auto;">
      <div *ngIf="outlets.length === 0" class="text-muted small text-center py-3">
        No outlets available in your scope.
      </div>
      <div class="form-check py-1 px-2 ms-3 border-bottom border-light" *ngFor="let outlet of outlets">
        <input
          class="form-check-input"
          type="checkbox"
          [id]="idPrefix + '-outlet-' + outlet.id"
          [checked]="isSelected(outlet.id)"
          [disabled]="disabled"
          (change)="toggle(outlet.id)"
        />
        <label class="form-check-label small d-flex align-items-center justify-content-between w-100" [for]="idPrefix + '-outlet-' + outlet.id">
          <span>
            <span class="fw-medium">{{ outlet.name }}</span>
            <span class="text-muted ms-1" *ngIf="outlet.city">({{ outlet.city }})</span>
          </span>
          <span class="badge text-bg-light border text-secondary" *ngIf="outlet.code">{{ outlet.code }}</span>
        </label>
      </div>
    </div>
  `,
})
export class OutletSelectorComponent {
  @Input() outlets: Outlet[] = [];
  @Input() selectedIds: number[] = [];
  @Input() disabled = false;
  @Input() idPrefix = 'sel';
  @Output() selectedIdsChange = new EventEmitter<number[]>();

  isSelected(id: number): boolean {
    return this.selectedIds.includes(id);
  }

  toggle(id: number): void {
    if (this.disabled) {
      return;
    }
    const next = this.isSelected(id)
      ? this.selectedIds.filter((item) => item !== id)
      : [...this.selectedIds, id];
    this.selectedIdsChange.emit(next);
  }
}
