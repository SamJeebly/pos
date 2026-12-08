import { Component } from '@angular/core';
import { ConfirmService } from '../../../core/services/confirm.service';

@Component({
  selector: 'app-confirm-modal',
  template: `
    <div
      *ngIf="confirmService.state$ | async as cfg"
      class="modal fade show d-block"
      tabindex="-1"
      style="background: rgba(15, 23, 42, 0.58); z-index: 1085;"
    >
      <div class="modal-dialog modal-dialog-centered" style="max-width: 430px;">
        <div class="modal-content border-0 shadow-lg rounded-4 overflow-hidden">
          <div class="modal-body p-4 text-center">
            <div
              class="d-inline-flex align-items-center justify-content-center rounded-circle mb-3"
              style="width: 58px; height: 58px;"
              [ngClass]="{
                'bg-danger bg-opacity-10 text-danger': cfg.variant === 'danger',
                'bg-primary bg-opacity-10 text-primary': cfg.variant === 'primary',
                'bg-success bg-opacity-10 text-success': cfg.variant === 'success',
                'bg-warning bg-opacity-10 text-warning': cfg.variant === 'warning'
              }"
            >
              <i class="bi fs-3" [ngClass]="cfg.icon || 'bi-question-circle-fill'"></i>
            </div>
            <h5 class="fw-bold mb-2">{{ cfg.title }}</h5>
            <p class="text-muted small mb-0">{{ cfg.message }}</p>
          </div>
          <div class="modal-footer border-0 bg-light px-4 py-3 d-flex justify-content-center gap-2">
            <button type="button" class="btn btn-light border px-4" (click)="confirmService.resolve(false)">
              <i class="bi bi-x-lg me-1"></i>{{ cfg.cancelText }}
            </button>
            <button
              type="button"
              class="btn px-4"
              [ngClass]="'btn-' + (cfg.variant || 'primary')"
              (click)="confirmService.resolve(true)"
            >
              <i class="bi bi-check2 me-1"></i>{{ cfg.confirmText }}
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class ConfirmModalComponent {
  constructor(public confirmService: ConfirmService) {}
}
