import { Component, EventEmitter, HostListener, Input, Output } from '@angular/core';

@Component({
  selector: 'app-drawer',
  template: `
    <ng-container *ngIf="open">
      <div class="odms-drawer-backdrop" (click)="close()"></div>
      <aside
        class="odms-drawer"
        [ngClass]="'odms-drawer-' + size"
        role="dialog"
        aria-modal="true"
        (click)="$event.stopPropagation()"
      >
        <div class="odms-drawer-header">
          <div class="d-flex align-items-center gap-2 min-w-0">
            <span
              *ngIf="icon"
              class="d-inline-flex align-items-center justify-content-center rounded-2 bg-primary bg-opacity-10 text-primary flex-shrink-0"
              style="width: 34px; height: 34px;"
            >
              <i class="bi" [ngClass]="icon"></i>
            </span>
            <div class="min-w-0">
              <div class="d-flex align-items-center gap-2">
                <h6 class="fw-bold mb-0 text-truncate">{{ title }}</h6>
                <span *ngIf="badgeText" class="odms-pill" [ngClass]="badgeClass">{{ badgeText }}</span>
              </div>
              <div *ngIf="subtitle" class="text-muted text-truncate" style="font-size: 0.75rem;">
                {{ subtitle }}
              </div>
            </div>
          </div>
          <button
            type="button"
            class="odms-icon-btn flex-shrink-0"
            (click)="close()"
            aria-label="Close drawer"
          >
            <i class="bi bi-x-lg"></i>
          </button>
        </div>

        <div class="odms-drawer-body">
          <ng-content></ng-content>
        </div>

        <div class="odms-drawer-footer" *ngIf="showFooter">
          <ng-content select="[drawer-footer]"></ng-content>
        </div>
      </aside>
    </ng-container>
  `,
})
export class DrawerComponent {
  @Input() open = false;
  @Input() title = '';
  @Input() subtitle = '';
  @Input() icon = '';
  @Input() size: 'sm' | 'md' | 'lg' = 'md';
  @Input() badgeText = '';
  @Input() badgeClass = 'odms-pill-primary';
  @Input() showFooter = true;
  @Output() closed = new EventEmitter<void>();

  @HostListener('document:keydown.escape')
  onEsc(): void {
    if (this.open) {
      this.close();
    }
  }

  close(): void {
    this.closed.emit();
  }
}
