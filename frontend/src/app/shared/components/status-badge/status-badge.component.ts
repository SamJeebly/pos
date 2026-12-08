import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-status-badge',
  template: `
    <span class="odms-pill" [ngClass]="isActive ? 'odms-pill-success' : 'odms-pill-neutral'">
      <i class="bi" [ngClass]="isActive ? 'bi-circle-fill' : 'bi-circle'" style="font-size: 0.45rem;"></i>
      {{ isActive ? activeLabel : inactiveLabel }}
    </span>
  `,
})
export class StatusBadgeComponent {
  @Input() isActive = true;
  @Input() activeLabel = 'Active';
  @Input() inactiveLabel = 'Inactive';
}
