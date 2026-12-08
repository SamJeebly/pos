import { Component, EventEmitter, Input, Output } from '@angular/core';
import { PaginationMeta } from '../../../core/models/odms.models';

@Component({
  selector: 'app-pagination',
  template: `
    <div
      *ngIf="pagination && pagination.total > 0"
      class="d-flex flex-wrap align-items-center justify-content-between gap-3 pt-3 mt-1 border-top"
    >
      <div class="d-flex flex-wrap align-items-center gap-3 small text-muted">
        <div>
          Showing <span class="fw-semibold text-dark">{{ startItem }}</span>&ndash;<span class="fw-semibold text-dark">{{ endItem }}</span>
          of <span class="fw-semibold text-dark">{{ pagination.total }}</span> entries
        </div>
        <div class="d-flex align-items-center gap-2">
          <label class="mb-0 text-muted" for="odmsPerPage">Rows:</label>
          <select
            id="odmsPerPage"
            class="form-select form-select-sm"
            style="width: auto;"
            [ngModel]="pagination.per_page"
            (ngModelChange)="onPerPageSelect($event)"
          >
            <option *ngFor="let opt of pageSizeOptions" [ngValue]="opt">{{ opt }}</option>
          </select>
        </div>
      </div>

      <nav aria-label="Table pagination">
        <ul class="pagination pagination-sm mb-0 gap-1">
          <li class="page-item" [class.disabled]="pagination.page <= 1">
            <button
              class="page-link rounded-2"
              type="button"
              title="First page"
              (click)="goTo(1)"
              [disabled]="pagination.page <= 1"
            >
              <i class="bi bi-chevron-double-left"></i>
            </button>
          </li>
          <li class="page-item" [class.disabled]="!pagination.has_prev">
            <button
              class="page-link rounded-2"
              type="button"
              title="Previous page"
              (click)="goTo(pagination.page - 1)"
              [disabled]="!pagination.has_prev"
            >
              <i class="bi bi-chevron-left"></i>
            </button>
          </li>
          <li
            class="page-item"
            *ngFor="let p of pages"
            [class.active]="p === pagination.page"
          >
            <button class="page-link rounded-2 fw-medium" type="button" (click)="goTo(p)">{{ p }}</button>
          </li>
          <li class="page-item" [class.disabled]="!pagination.has_next">
            <button
              class="page-link rounded-2"
              type="button"
              title="Next page"
              (click)="goTo(pagination.page + 1)"
              [disabled]="!pagination.has_next"
            >
              <i class="bi bi-chevron-right"></i>
            </button>
          </li>
          <li class="page-item" [class.disabled]="pagination.page >= pagination.total_pages">
            <button
              class="page-link rounded-2"
              type="button"
              title="Last page"
              (click)="goTo(pagination.total_pages)"
              [disabled]="pagination.page >= pagination.total_pages"
            >
              <i class="bi bi-chevron-double-right"></i>
            </button>
          </li>
        </ul>
      </nav>
    </div>
  `,
})
export class PaginationComponent {
  @Input() pagination: PaginationMeta | null = null;
  @Input() pageSizeOptions: number[] = [5, 10, 20, 50];
  @Output() pageChange = new EventEmitter<number>();
  @Output() perPageChange = new EventEmitter<number>();

  get startItem(): number {
    if (!this.pagination || this.pagination.total === 0) return 0;
    return (this.pagination.page - 1) * this.pagination.per_page + 1;
  }

  get endItem(): number {
    if (!this.pagination) return 0;
    return Math.min(this.pagination.page * this.pagination.per_page, this.pagination.total);
  }

  get pages(): number[] {
    if (!this.pagination) {
      return [];
    }
    const total = this.pagination.total_pages;
    const current = this.pagination.page;
    const start = Math.max(1, current - 2);
    const end = Math.min(total, current + 2);
    const list: number[] = [];
    for (let i = start; i <= end; i++) {
      list.push(i);
    }
    return list;
  }

  goTo(page: number): void {
    if (!this.pagination || page < 1 || page > this.pagination.total_pages || page === this.pagination.page) {
      return;
    }
    this.pageChange.emit(page);
  }

  onPerPageSelect(size: number): void {
    this.perPageChange.emit(Number(size));
  }
}
