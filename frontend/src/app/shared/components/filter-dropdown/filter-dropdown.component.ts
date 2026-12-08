import { Component, ElementRef, EventEmitter, HostListener, Input, Output } from '@angular/core';

@Component({
  selector: 'app-filter-dropdown',
  template: `
    <div class="position-relative d-inline-block">
      <button
        type="button"
        class="odms-filter-trigger"
        [class.has-active]="activeCount > 0 || open"
        (click)="toggle($event)"
      >
        <i class="bi bi-sliders2"></i>
        <span>Filters</span>
        <span *ngIf="activeCount > 0" class="odms-filter-count">{{ activeCount }}</span>
        <i class="bi bi-chevron-down" style="font-size: 0.7rem;"></i>
      </button>

      <div *ngIf="open" class="odms-filter-popover" (click)="$event.stopPropagation()">
        <div class="d-flex align-items-center justify-content-between px-3 py-2 border-bottom">
          <span class="fw-semibold" style="font-size: 0.8rem;">
            <i class="bi bi-funnel me-1 text-primary"></i>Filter Records
          </span>
          <button
            *ngIf="activeCount > 0"
            type="button"
            class="btn btn-link btn-sm p-0 text-decoration-none"
            style="font-size: 0.75rem;"
            (click)="onReset()"
          >
            Reset all
          </button>
        </div>
        <div class="p-3 d-flex flex-column gap-3">
          <ng-content></ng-content>
        </div>
        <div class="px-3 py-2 border-top bg-light d-flex justify-content-end gap-2 rounded-bottom">
          <button type="button" class="btn btn-sm btn-primary px-3" (click)="open = false">
            Done
          </button>
        </div>
      </div>
    </div>
  `,
})
export class FilterDropdownComponent {
  @Input() activeCount = 0;
  @Output() resetFilters = new EventEmitter<void>();
  open = false;

  constructor(private elRef: ElementRef) {}

  toggle(event: Event): void {
    event.stopPropagation();
    this.open = !this.open;
  }

  onReset(): void {
    this.resetFilters.emit();
    this.open = false;
  }

  @HostListener('document:click', ['$event'])
  onDocClick(event: Event): void {
    if (this.open && !this.elRef.nativeElement.contains(event.target)) {
      this.open = false;
    }
  }
}
