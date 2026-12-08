import {
  AfterContentInit,
  Component,
  ContentChildren,
  Directive,
  EventEmitter,
  Input,
  Output,
  QueryList,
  TemplateRef,
} from '@angular/core';
import { FormControl } from '@angular/forms';

import { PaginationMeta } from '../../../core/models/odms.models';

export interface CommonTableColumn {
  key: string;
  label: string;
  sortable?: boolean;
  sortKey?: string;
  align?: 'left' | 'center' | 'right';
  width?: string;
  headerClass?: string;
  cellClass?: string;
}

export interface TableSortEvent {
  sortBy: string;
  sortDir: 'asc' | 'desc';
}

@Directive({
  selector: 'ng-template[appTableCell]',
})
export class TableCellDirective {
  @Input('appTableCell') columnKey = '';
  constructor(public template: TemplateRef<any>) {}
}

@Component({
  selector: 'app-common-table',
  template: `
    <div *ngIf="error" class="alert alert-danger small py-2 mb-3 d-flex align-items-center gap-2">
      <i class="bi bi-exclamation-triangle-fill"></i>
      <span>{{ error }}</span>
    </div>

    <div class="odms-surface">
      <!-- Unified Toolbar (Search + Filter Dropdown + Active Filter Chips) -->
      <div class="odms-toolbar" *ngIf="showToolbar">
        <div class="d-flex flex-wrap align-items-center gap-2 flex-grow-1">
          <div class="odms-search-wrap" *ngIf="searchControl">
            <i class="bi bi-search"></i>
            <input
              type="text"
              class="form-control odms-search-input"
              [formControl]="searchControl"
              [placeholder]="searchPlaceholder"
            />
            <button
              *ngIf="searchControl.value"
              type="button"
              class="odms-search-clear"
              (click)="clearSearch()"
              aria-label="Clear search"
            >
              <i class="bi bi-x-lg"></i>
            </button>
          </div>

          <ng-content select="[table-active-chips]"></ng-content>
        </div>

        <div class="d-flex align-items-center gap-2">
          <app-filter-dropdown
            *ngIf="hasFilters"
            [activeCount]="activeFilterCount"
            (resetFilters)="resetFilters.emit()"
          >
            <ng-content select="[table-filters]"></ng-content>
          </app-filter-dropdown>
          <ng-content select="[table-toolbar-actions]"></ng-content>
        </div>
      </div>

      <!-- Loading State -->
      <div *ngIf="loading" class="text-center py-5">
        <div class="spinner-border text-primary spinner-border-sm me-2"></div>
        <span class="small text-muted">{{ loadingText }}</span>
      </div>

      <!-- Empty State -->
      <app-empty-state
        *ngIf="!loading && data.length === 0"
        [icon]="emptyIcon"
        [title]="emptyTitle"
        [subtitle]="emptySubtitle"
      ></app-empty-state>

      <!-- Responsive Table -->
      <div class="table-responsive" *ngIf="!loading && data.length > 0">
        <table class="table odms-table align-middle">
          <thead>
            <tr>
              <th
                *ngFor="let col of columns"
                [style.width]="col.width || null"
                [ngClass]="[
                  col.sortable ? 'odms-sortable-th' : '',
                  col.align === 'right' ? 'text-end' : col.align === 'center' ? 'text-center' : '',
                  col.headerClass || ''
                ]"
                (click)="col.sortable && onSort(col)"
              >
                <span>{{ col.label }}</span>
                <i
                  *ngIf="col.sortable"
                  class="bi ms-1"
                  [ngClass]="getSortIcon(col)"
                ></i>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let row of data; let i = index; trackBy: trackRow">
              <td
                *ngFor="let col of columns"
                [ngClass]="[
                  col.align === 'right' ? 'text-end' : col.align === 'center' ? 'text-center' : '',
                  col.cellClass || ''
                ]"
              >
                <ng-container
                  *ngIf="cellTemplates[col.key] as tpl; else defaultCell"
                  [ngTemplateOutlet]="tpl"
                  [ngTemplateOutletContext]="{ $implicit: row, row: row, index: i }"
                ></ng-container>
                <ng-template #defaultCell>
                  <span>{{ row[col.key] !== null && row[col.key] !== undefined && row[col.key] !== '' ? row[col.key] : '—' }}</span>
                </ng-template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Unified Footer Pagination (Rows dropdown + First/Prev/Pages/Next/Last) -->
      <div
        *ngIf="showPagination && !loading && pagination && pagination.total > 0"
        class="d-flex flex-wrap align-items-center justify-content-between gap-2 px-3 py-2 border-top bg-light bg-opacity-50 rounded-bottom"
      >
        <div class="d-flex flex-wrap align-items-center gap-3 text-muted" style="font-size: 0.78rem;">
          <div>
            Showing <strong class="text-dark">{{ startItem }}</strong>&ndash;<strong class="text-dark">{{ endItem }}</strong>
            of <strong class="text-dark">{{ pagination.total }}</strong>
          </div>
          <div class="d-flex align-items-center gap-1">
            <span>Rows:</span>
            <select
              class="form-select form-select-sm py-0 ps-2 pe-4"
              style="width: auto; height: 28px; font-size: 0.78rem;"
              [ngModel]="pagination.per_page"
              (ngModelChange)="onPerPageSelect($event)"
              aria-label="Rows per page"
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
                (click)="goToPage(1)"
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
                (click)="goToPage(pagination.page - 1)"
                [disabled]="!pagination.has_prev"
              >
                <i class="bi bi-chevron-left"></i>
              </button>
            </li>
            <li class="page-item" *ngFor="let p of pages" [class.active]="p === pagination.page">
              <button class="page-link rounded-2 fw-medium" type="button" (click)="goToPage(p)">
                {{ p }}
              </button>
            </li>
            <li class="page-item" [class.disabled]="!pagination.has_next">
              <button
                class="page-link rounded-2"
                type="button"
                title="Next page"
                (click)="goToPage(pagination.page + 1)"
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
                (click)="goToPage(pagination.total_pages)"
                [disabled]="pagination.page >= pagination.total_pages"
              >
                <i class="bi bi-chevron-double-right"></i>
              </button>
            </li>
          </ul>
        </nav>
      </div>
    </div>
  `,
})
export class CommonTableComponent implements AfterContentInit {
  @Input() columns: CommonTableColumn[] = [];
  @Input() data: any[] = [];
  @Input() loading = false;
  @Input() loadingText = 'Loading records...';
  @Input() error = '';

  @Input() showToolbar = true;
  @Input() searchControl: FormControl | null = null;
  @Input() searchPlaceholder = 'Search...';
  @Input() hasFilters = false;
  @Input() activeFilterCount = 0;

  @Input() sortBy = '';
  @Input() sortDir: 'asc' | 'desc' = 'asc';

  @Input() showPagination = true;
  @Input() pagination: PaginationMeta | null = null;
  @Input() pageSizeOptions: number[] = [5, 10, 20, 50];

  @Input() emptyIcon = 'bi-inbox';
  @Input() emptyTitle = 'No records found';
  @Input() emptySubtitle = 'Try adjusting your search or filter criteria.';

  @Output() sortChange = new EventEmitter<TableSortEvent>();
  @Output() pageChange = new EventEmitter<number>();
  @Output() perPageChange = new EventEmitter<number>();
  @Output() resetFilters = new EventEmitter<void>();

  @ContentChildren(TableCellDirective) cellDirectives!: QueryList<TableCellDirective>;
  cellTemplates: Record<string, TemplateRef<any>> = {};

  ngAfterContentInit(): void {
    this.rebuildTemplates();
    this.cellDirectives.changes.subscribe(() => this.rebuildTemplates());
  }

  private rebuildTemplates(): void {
    const map: Record<string, TemplateRef<any>> = {};
    this.cellDirectives.forEach((dir) => {
      if (dir.columnKey) {
        map[dir.columnKey] = dir.template;
      }
    });
    this.cellTemplates = map;
  }

  trackRow(index: number, item: any): any {
    return item?.id ?? index;
  }

  clearSearch(): void {
    this.searchControl?.setValue('');
  }

  onSort(col: CommonTableColumn): void {
    const key = col.sortKey || col.key;
    const nextDir: 'asc' | 'desc' =
      this.sortBy === key ? (this.sortDir === 'asc' ? 'desc' : 'asc') : 'asc';
    this.sortChange.emit({ sortBy: key, sortDir: nextDir });
  }

  getSortIcon(col: CommonTableColumn): string {
    const key = col.sortKey || col.key;
    if (this.sortBy !== key) {
      return 'bi-arrow-down-up text-muted opacity-50';
    }
    return this.sortDir === 'asc' ? 'bi-sort-up text-primary' : 'bi-sort-down text-primary';
  }

  get startItem(): number {
    if (!this.pagination || this.pagination.total === 0) return 0;
    return (this.pagination.page - 1) * this.pagination.per_page + 1;
  }

  get endItem(): number {
    if (!this.pagination) return 0;
    return Math.min(this.pagination.page * this.pagination.per_page, this.pagination.total);
  }

  get pages(): number[] {
    if (!this.pagination) return [];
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

  goToPage(page: number): void {
    if (
      !this.pagination ||
      page < 1 ||
      page > this.pagination.total_pages ||
      page === this.pagination.page
    ) {
      return;
    }
    this.pageChange.emit(page);
  }

  onPerPageSelect(size: number): void {
    this.perPageChange.emit(Number(size));
  }
}
