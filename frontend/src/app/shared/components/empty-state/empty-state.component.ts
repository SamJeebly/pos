import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-empty-state',
  template: `
    <div class="text-center py-5 px-3">
      <div class="d-inline-flex align-items-center justify-content-center rounded-circle bg-primary bg-opacity-10 text-primary mb-3" style="width: 56px; height: 56px;">
        <i class="bi fs-4" [ngClass]="icon"></i>
      </div>
      <h6 class="fw-semibold mb-1">{{ title }}</h6>
      <p class="text-muted small mb-0">{{ subtitle }}</p>
    </div>
  `,
})
export class EmptyStateComponent {
  @Input() icon = 'bi-inbox';
  @Input() title = 'No records found';
  @Input() subtitle = 'Try adjusting your search filters or create a new record.';
}
