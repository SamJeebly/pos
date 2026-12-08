import { Component } from '@angular/core';
import { ToastService } from '../../../core/services/toast.service';

@Component({
  selector: 'app-toast-container',
  template: `
    <div class="toast-container position-fixed top-0 end-0 p-3" style="z-index: 1090;">
      <div
        *ngFor="let toast of toastService.toasts$ | async"
        class="toast show border-0 shadow-lg mb-2"
        role="alert"
        aria-live="assertive"
      >
        <div
          class="toast-header border-0 text-white"
          [ngClass]="{
            'bg-success': toast.type === 'success',
            'bg-danger': toast.type === 'danger',
            'bg-warning text-dark': toast.type === 'warning',
            'bg-primary': toast.type === 'info'
          }"
        >
          <i
            class="bi me-2"
            [ngClass]="{
              'bi-check-circle-fill': toast.type === 'success',
              'bi-exclamation-triangle-fill': toast.type === 'danger' || toast.type === 'warning',
              'bi-info-circle-fill': toast.type === 'info'
            }"
          ></i>
          <strong class="me-auto">{{ toast.title }}</strong>
          <button
            type="button"
            class="btn-close"
            [class.btn-close-white]="toast.type !== 'warning'"
            aria-label="Close"
            (click)="toastService.dismiss(toast.id)"
          ></button>
        </div>
        <div class="toast-body bg-white rounded-bottom small">{{ toast.message }}</div>
      </div>
    </div>
  `,
})
export class ToastContainerComponent {
  constructor(public toastService: ToastService) {}
}
