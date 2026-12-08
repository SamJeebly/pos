import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-status-badge',
  template: `
    <span
      class="badge rounded-pill fw-medium px-2 py-1"
      [ngClass]="isActive ? 'text-bg-success bg-opacity-10 text-success border border-success-subtle' : 'text-bg-secondary bg-opacity-10 text-secondary border border-secondary-subtle'"
    >
      <i class="bi me-1" [ngClass]="isActive ? 'bi-check-circle-fill' : 'bi-dash-circle-fill'"></i>
      {{ isActive ? activeLabel : inactiveLabel }}
    </span>
  `,
})
export class StatusBadgeComponent {
  @Input() isActive = true;
  @Input() activeLabel = 'Active';
  @Input() inactiveLabel = 'Inactive';
}
